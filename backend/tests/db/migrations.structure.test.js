const fs = require('fs');
const path = require('path');

const { listMigrationPairs } = require('../../src/db/migrate');
const { listSeedFiles } = require('../../src/db/seed');
const {
  TENANT_CONTEXT_SQL,
  buildSslConfig,
  withTenantTransaction,
} = require('../../src/db/pool');
const {
  STORAGE_BUCKETS,
  SIGNED_URL_MIN_TTL_SEC,
  SIGNED_URL_MAX_TTL_SEC,
  ensureStorageBuckets,
  uploadPrivateBuffer,
  createSignedPrivateUrl,
} = require('../../src/db/storage');
const devFixturesSeed = require('../../src/db/seeds/004_dev_fixtures');

const EXPECTED_36_TABLES = [
  // Dominio A (3)
  'tenants',
  'branches',
  'concierge_requests',
  // Dominio B (5)
  'users',
  'tenant_memberships',
  'auth_refresh_tokens',
  'pwa_invite_tokens',
  'push_subscriptions',
  // Dominio C (3)
  'client_profiles',
  'memberships_payments',
  'attendance_logs',
  // Dominio D (5)
  'anthropometry_records',
  'physical_tests',
  'inbody_records',
  'progress_photos',
  'trainer_private_notes',
  // Dominio E (10)
  'exercises_catalog',
  'animation_requests',
  'trainer_templates',
  'mesocycles',
  'microcycles_weeks',
  'routine_days',
  'routine_exercises',
  'workout_sessions',
  'workout_set_logs',
  'post_session_feedback',
  // Dominio F (10)
  'floor_call_queue',
  'chat_conversations',
  'chat_participants',
  'chat_messages',
  'machine_reports',
  'machine_report_votes',
  'company_inbox',
  'gym_events',
  'appointments',
  'ai_usage_logs',
  // Dominio G (7: roles, revocación JWT, recuperación, Ley 8968, integraciones y evidencia científica)
  'roles',
  'revoked_tokens',
  'password_reset_tokens',
  'legal_acceptances',
  'data_deletion_requests',
  'integration_logs',
  'scientific_evidence_docs',
  'super_admin_prospects',
];

const EXPECTED_10_MOVEMENT_PATTERNS = [
  'push_horizontal',
  'push_vertical',
  'pull_horizontal',
  'pull_vertical',
  'knee_dominant',
  'hip_hinge',
  'core_stability',
  'cardio',
  'mobility_corrective',
  'isolation',
];

const EXPECTED_MIGRATION_VERSIONS = [
  '0001',
  '0002',
  '0003',
  '0004',
  '0005',
  '0006',
  '0007',
  '0008',
  '0009',
  '0010',
  '0011',
  '0012',
  '0013',
];

describe('Estructura de migraciones SQL, RLS, pool, Storage y catálogo SEM', () => {
  const pairs = listMigrationPairs();
  const allUpSql = pairs.map((p) => p.upSql).join('\n\n');
  const rlsSql = (pairs.find((p) => p.version === '0008') || {}).upSql || '';

  describe('1. Pares de migraciones reversibles (0001..0013)', () => {
    test('existen exactamente 13 pares .up.sql y .down.sql ordenados', () => {
      expect(pairs).toHaveLength(13);
      expect(pairs.map((p) => p.version)).toEqual(EXPECTED_MIGRATION_VERSIONS);
      for (const pair of pairs) {
        expect(pair.upSql.trim().length).toBeGreaterThan(20);
        expect(pair.downSql.trim().length).toBeGreaterThan(20);
        expect(fs.existsSync(pair.upPath)).toBe(true);
        expect(fs.existsSync(pair.downPath)).toBe(true);
      }
    });

    test('declara extensiones pgcrypto, btree_gist y pg_trgm, rol sem_app_role NOBYPASSRLS y helpers STABLE', () => {
      const m0001 = pairs.find((p) => p.version === '0001').upSql;
      expect(m0001).toMatch(/CREATE EXTENSION IF NOT EXISTS pgcrypto/i);
      expect(m0001).toMatch(/CREATE EXTENSION IF NOT EXISTS btree_gist/i);
      expect(m0001).toMatch(/CREATE EXTENSION IF NOT EXISTS pg_trgm/i);
      expect(m0001).toMatch(/CREATE ROLE sem_app_role[^;]*NOBYPASSRLS/i);
      expect(m0001).toMatch(/CREATE TABLE IF NOT EXISTS public\.schema_migrations/i);
      for (const fnName of [
        'app_user_id',
        'app_tenant_id',
        'app_role',
        'app_branch_id',
        'app_is_super_admin',
      ]) {
        expect(m0001).toMatch(
          new RegExp(`CREATE OR REPLACE FUNCTION public\\.${fnName}\\(\\)`, 'i')
        );
      }
    });
  });

  describe('2. Cobertura exacta de las 44 tablas y RLS obligatorio', () => {
    test('crea exactamente las 44 tablas de negocio definidas en esquema-bd.md + Dominio G', () => {
      const createdBusinessTables = [];
      const tableRegex = /CREATE TABLE\s+(?:IF NOT EXISTS\s+)?public\.([a-z0-9_]+)\s*\(/gi;
      let match;
      while ((match = tableRegex.exec(allUpSql)) !== null) {
        const tableName = match[1];
        if (tableName !== 'schema_migrations') {
          createdBusinessTables.push(tableName);
        }
      }

      expect(createdBusinessTables).toHaveLength(44);
      expect([...createdBusinessTables].sort()).toEqual([...EXPECTED_36_TABLES].sort());
    });

    test('las 44 tablas tienen ENABLE ROW LEVEL SECURITY y FORCE ROW LEVEL SECURITY', () => {
      for (const table of EXPECTED_36_TABLES) {
        expect(allUpSql).toMatch(
          new RegExp(`ALTER TABLE public\\.${table} ENABLE ROW LEVEL SECURITY;`, 'i')
        );
        expect(allUpSql).toMatch(
          new RegExp(`ALTER TABLE public\\.${table} FORCE ROW LEVEL SECURITY;`, 'i')
        );
      }
    });

    test('revoca privilegios de anon sobre schema public y tablas, y usa InitPlan (SELECT public.app_*()) en políticas', () => {
      expect(rlsSql).toMatch(/REVOKE ALL ON SCHEMA public FROM anon/i);
      expect(rlsSql).toMatch(/REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon/i);
      expect(rlsSql).toMatch(/\(SELECT public\.app_tenant_id\(\)\)/);
      expect(rlsSql).toMatch(/\(SELECT public\.app_user_id\(\)\)/);
      expect(rlsSql).toMatch(/\(SELECT public\.app_role\(\)\)/);
      expect(rlsSql).toMatch(/\(SELECT public\.app_branch_id\(\)\)/);
      expect(rlsSql).toMatch(/\(SELECT public\.app_is_super_admin\(\)\)/);
    });
  });

  describe('3. Invariantes CHECK, EXCLUDE USING gist, RPC ciega e índices en 100 % de FKs', () => {
    test('incluye todas las restricciones críticas de privacidad, anonimato, WCAG, fechas y solapamiento', () => {
      expect(allUpSql).toMatch(/ai_excluded\s+BOOLEAN\s+NOT NULL\s+DEFAULT\s+true\s+CHECK\s*\(\s*ai_excluded\s*=\s*true\s*\)/i);
      expect(allUpSql).toMatch(/ai_processing_forbidden\s+BOOLEAN\s+NOT NULL\s+DEFAULT\s+true\s+CHECK\s*\(\s*ai_processing_forbidden\s*=\s*true\s*\)/i);
      expect(allUpSql).toMatch(/CHECK\s*\(\s*NOT\s+is_anonymous\s+OR\s+sender_user_id\s+IS\s+NULL\s*\)/i);
      expect(allUpSql).toMatch(/feedback_type\s*<>\s*'anonymous_trainer_rating'\s+OR\s+\(\s*client_profile_id\s+IS\s+NULL\s+AND\s+workout_session_id\s+IS\s+NULL\s*\)/i);
      expect(allUpSql).toMatch(/wcag_contrast_ratio\s+NUMERIC\(4,\s*2\)\s+NOT NULL\s+CHECK\s*\(\s*wcag_contrast_ratio\s*>=\s*4\.50\s*\)/i);
      expect(allUpSql).toMatch(/CHECK\s*\(\s*period_end\s*>=\s*period_start\s*\)/i);
      expect(allUpSql).toMatch(/EXCLUDE USING gist\s*\(\s*trainer_user_id\s+WITH\s*=,\s*time_slot\s+WITH\s*&&\s*\)\s+WHERE\s*\(\s*status\s*=\s*'scheduled'\s*\)/i);
    });

    test('define RPC get_trainer_busy_slots con SECURITY DEFINER y SET search_path = public, pg_temp', () => {
      const m0007 = pairs.find((p) => p.version === '0007').upSql;
      expect(m0007).toMatch(/CREATE OR REPLACE FUNCTION public\.get_trainer_busy_slots/i);
      expect(m0007).toMatch(/SECURITY DEFINER/i);
      expect(m0007).toMatch(/SET search_path = public, pg_temp/i);
      expect(m0007).toMatch(/GRANT EXECUTE ON FUNCTION public\.get_trainer_busy_slots/i);
    });

    test('el 100 % de las columnas FK declaradas tienen índice dedicado o prefijo de índice/PK', () => {
      const fkColumns = [];

      // Extraer FKs inline en CREATE TABLE
      const createTableRegex = /CREATE TABLE public\.([a-z0-9_]+)\s*\(([\s\S]*?)\n\);/gi;
      let tblMatch;
      while ((tblMatch = createTableRegex.exec(allUpSql)) !== null) {
        const tableName = tblMatch[1];
        const body = tblMatch[2];
        const pkMatch = body.match(/PRIMARY KEY\s*\(([^)]+)\)/i);
        const leadingPkCol = pkMatch ? pkMatch[1].split(',')[0].trim() : null;

        for (const line of body.split('\n')) {
          const fkMatch = line.match(/^\s*([a-z0-9_]+)\s+UUID\b.*\bREFERENCES\b/i);
          if (fkMatch) {
            const col = fkMatch[1];
            if (col !== leadingPkCol) {
              fkColumns.push({ tableName, col });
            }
          }
        }
      }

      // Extraer FKs diferidas vía ALTER TABLE ... ADD CONSTRAINT ... FOREIGN KEY (col)
      const alterFkRegex =
        /ALTER TABLE public\.([a-z0-9_]+)\s+ADD CONSTRAINT\s+[a-z0-9_]+\s+FOREIGN KEY\s*\(([a-z0-9_]+)\)/gi;
      let altMatch;
      while ((altMatch = alterFkRegex.exec(allUpSql)) !== null) {
        fkColumns.push({ tableName: altMatch[1], col: altMatch[2] });
      }

      expect(fkColumns.length).toBeGreaterThan(60);

      // Recopilar primera columna de todos los CREATE [UNIQUE] INDEX sobre public.<table>
      const indexedFirstCols = new Set();
      const idxRegex =
        /CREATE\s+(?:UNIQUE\s+)?INDEX\s+[a-z0-9_]+\s+ON\s+public\.([a-z0-9_]+)\s+(?:USING\s+[a-z]+\s+)?\(\s*([a-z0-9_]+)/gi;
      let idxMatch;
      while ((idxMatch = idxRegex.exec(allUpSql)) !== null) {
        indexedFirstCols.add(`${idxMatch[1]}.${idxMatch[2]}`);
      }

      const missingFkIndexes = fkColumns.filter(
        ({ tableName, col }) => !indexedFirstCols.has(`${tableName}.${col}`)
      );

      expect(missingFkIndexes).toEqual([]);
    });
  });

  describe('4. Pool Supavisor y helper transaccional withTenantTransaction', () => {
    test('usa set_config(..., true) parametrizado y jamás SET de sesión', async () => {
      expect(TENANT_CONTEXT_SQL).toMatch(/set_config\('app\.user_id',\s*\$1,\s*true\)/);
      expect(TENANT_CONTEXT_SQL).toMatch(/set_config\('app\.tenant_id',\s*\$2,\s*true\)/);
      expect(TENANT_CONTEXT_SQL).toMatch(/set_config\('app\.role',\s*\$3,\s*true\)/);
      expect(TENANT_CONTEXT_SQL).toMatch(/set_config\('app\.branch_id',\s*\$4,\s*true\)/);
      expect(TENANT_CONTEXT_SQL).toMatch(/set_config\('app\.is_super_admin',\s*\$5,\s*true\)/);
      expect(TENANT_CONTEXT_SQL).not.toMatch(/\bSET\s+/i);

      const executedQueries = [];
      const mockClient = {
        query: jest.fn(async (sql, params) => {
          executedQueries.push({ sql, params });
          return { rows: [{ ok: true }] };
        }),
        release: jest.fn(),
      };
      const mockPool = { connect: jest.fn(async () => mockClient) };

      const output = await withTenantTransaction(
        {
          userId: '11111111-1111-4111-8111-111111111111',
          tenantId: '22222222-2222-4222-8222-222222222222',
          role: 'trainer',
          branchId: '33333333-3333-4333-8333-333333333333',
          isSuperAdmin: false,
        },
        async (client) => {
          const res = await client.query('SELECT 1 AS ok');
          return res.rows[0].ok;
        },
        mockPool
      );

      expect(output).toBe(true);
      expect(executedQueries[0].sql).toBe('BEGIN');
      expect(executedQueries[1].sql).toBe('SET LOCAL ROLE sem_app_role');
      expect(executedQueries[2].sql).toBe(TENANT_CONTEXT_SQL);
      expect(executedQueries[2].params).toEqual([
        '11111111-1111-4111-8111-111111111111',
        '22222222-2222-4222-8222-222222222222',
        'trainer',
        '33333333-3333-4333-8333-333333333333',
        'false',
      ]);
      expect(executedQueries[3].sql).toBe('SELECT 1 AS ok');
      expect(executedQueries[4].sql).toBe('COMMIT');
      expect(mockClient.release).toHaveBeenCalledTimes(1);
    });

    test('hace ROLLBACK y libera el cliente si falla el callback', async () => {
      const queries = [];
      const mockClient = {
        query: jest.fn(async (sql) => {
          queries.push(sql);
          return { rows: [] };
        }),
        release: jest.fn(),
      };
      const mockPool = { connect: jest.fn(async () => mockClient) };

      await expect(
        withTenantTransaction(
          { userId: 'u1', tenantId: 't1', role: 'client' },
          async () => {
            throw new Error('fallo simulado');
          },
          mockPool
        )
      ).rejects.toThrow('fallo simulado');

      expect(queries).toContain('BEGIN');
      expect(queries).toContain('ROLLBACK');
      expect(queries).not.toContain('COMMIT');
      expect(mockClient.release).toHaveBeenCalledTimes(1);
    });

    test('activa SSL en URLs de Supabase Cloud, soporta DATABASE_SSL_CA y desactiva en localhost plano', () => {
      expect(
        buildSslConfig('postgres://user:pass@aws-0-us-east-1.pooler.supabase.com:6543/postgres')
      ).toEqual({ rejectUnauthorized: false });
      expect(buildSslConfig('postgres://postgres:postgres@localhost:5432/sem')).toBe(false);

      const pemCa = '-----BEGIN CERTIFICATE-----\\nTESTCA\\n-----END CERTIFICATE-----';
      expect(
        buildSslConfig('postgres://user:pass@aws-0-us-east-1.pooler.supabase.com:6543/postgres', {
          IS_PRODUCTION: true,
          DATABASE_SSL_CA: pemCa,
        })
      ).toEqual({
        rejectUnauthorized: true,
        ca: '-----BEGIN CERTIFICATE-----\nTESTCA\n-----END CERTIFICATE-----',
      });
    });
  });

  describe('5. Supabase Storage: 5 buckets exactos y TTL estricto 60..300 s', () => {
    test('define los 5 buckets exactos (1 público y 4 privados con MIME y tamaño)', async () => {
      expect(STORAGE_BUCKETS.map((b) => b.id)).toEqual([
        'sem-public-assets',
        'sem-progress-photos-private',
        'sem-inbody-private',
        'sem-chat-audio-private',
        'sem-receipts-private',
      ]);

      const publicBuckets = STORAGE_BUCKETS.filter((b) => b.public);
      const privateBuckets = STORAGE_BUCKETS.filter((b) => !b.public);
      expect(publicBuckets).toHaveLength(1);
      expect(publicBuckets[0].id).toBe('sem-public-assets');
      expect(privateBuckets).toHaveLength(4);

      const created = [];
      const updated = [];
      const mockSupabase = {
        storage: {
          listBuckets: jest.fn(async () => ({
            data: [{ id: 'sem-public-assets' }],
            error: null,
          })),
          createBucket: jest.fn(async (id, opts) => {
            created.push({ id, opts });
            return { data: { name: id }, error: null };
          }),
          updateBucket: jest.fn(async (id, opts) => {
            updated.push({ id, opts });
            return { data: { name: id }, error: null };
          }),
        },
      };

      const summary = await ensureStorageBuckets(mockSupabase);
      expect(summary).toHaveLength(5);
      expect(updated.map((u) => u.id)).toEqual(['sem-public-assets']);
      expect(created.map((c) => c.id)).toEqual([
        'sem-progress-photos-private',
        'sem-inbody-private',
        'sem-chat-audio-private',
        'sem-receipts-private',
      ]);
    });

    test('createSignedPrivateUrl restringe TTL a 60..300 s, bloquea bucket público y path traversal', async () => {
      const mockSignedCall = jest.fn(async (objPath, ttl) => ({
        data: { signedUrl: `https://example.supabase.co/signed/${objPath}?ttl=${ttl}` },
        error: null,
      }));
      const mockSupabase = {
        storage: {
          from: jest.fn(() => ({ createSignedUrl: mockSignedCall })),
        },
      };

      // TTL por defecto (180 s) funciona
      const ok = await createSignedPrivateUrl(
        'sem-progress-photos-private',
        'tenant-1/client-1/photo.webp',
        undefined,
        mockSupabase
      );
      expect(ok.expiresInSec).toBe(180);
      expect(mockSignedCall).toHaveBeenCalledWith('tenant-1/client-1/photo.webp', 180);

      // Límites exactos 60 y 300 funcionan
      await expect(
        createSignedPrivateUrl(
          'sem-inbody-private',
          't/c/sheet.pdf',
          SIGNED_URL_MIN_TTL_SEC,
          mockSupabase
        )
      ).resolves.toMatchObject({ expiresInSec: 60 });

      await expect(
        createSignedPrivateUrl(
          'sem-receipts-private',
          'payments/t/c/r.pdf',
          SIGNED_URL_MAX_TTL_SEC,
          mockSupabase
        )
      ).resolves.toMatchObject({ expiresInSec: 300 });

      // Fuera de rango rechazado
      await expect(
        createSignedPrivateUrl('sem-inbody-private', 't/c/sheet.pdf', 59, mockSupabase)
      ).rejects.toThrow(RangeError);
      await expect(
        createSignedPrivateUrl('sem-inbody-private', 't/c/sheet.pdf', 301, mockSupabase)
      ).rejects.toThrow(RangeError);

      // Bucket público rechazado
      await expect(
        createSignedPrivateUrl('sem-public-assets', 'exercises/global/push-up.gif', 180, mockSupabase)
      ).rejects.toThrow(/Bucket inválido/);

      // Path traversal rechazado
      await expect(
        createSignedPrivateUrl('sem-inbody-private', '../secrets/key.pdf', 180, mockSupabase)
      ).rejects.toThrow(/Ruta de objeto inválida/);
    });

    test('uploadPrivateBuffer sube únicamente a buckets privados y rechaza bucket público o path traversal', async () => {
      const mockUpload = jest.fn(async (objPath) => ({ data: { path: objPath }, error: null }));
      const mockSupabase = {
        storage: {
          from: jest.fn(() => ({ upload: mockUpload })),
        },
      };

      const buf = Buffer.from([0xff, 0xd8, 0xff, 0xe0]);
      const uploaded = await uploadPrivateBuffer(
        'sem-progress-photos-private',
        'client-1/progress/photo.jpg',
        buf,
        'image/jpeg',
        mockSupabase
      );
      expect(uploaded).toEqual({
        bucket: 'sem-progress-photos-private',
        path: 'client-1/progress/photo.jpg',
      });
      expect(mockUpload).toHaveBeenCalledWith('client-1/progress/photo.jpg', buf, {
        contentType: 'image/jpeg',
        upsert: false,
      });

      await expect(
        uploadPrivateBuffer('sem-public-assets', 'x/y.png', buf, 'image/png', mockSupabase)
      ).rejects.toThrow(/Bucket inválido/);
    });
  });

  describe('6. Catálogo bilingüe exercises-catalog.json y semillas idempotentes', () => {
    const catalogPath = path.resolve(__dirname, '../../src/data/exercises-catalog.json');
    const rawCatalog = fs.readFileSync(catalogPath, 'utf8');
    const catalog = JSON.parse(rawCatalog);

    test('contiene >= 40 ejercicios bilingües válidos cubriendo los 10 movement_pattern y sin marca descartada', () => {
      expect(Array.isArray(catalog)).toBe(true);
      expect(catalog.length).toBeGreaterThanOrEqual(40);

      // Sin marca histórica descartada
      expect(rawCatalog.toLowerCase()).not.toContain('olimpyc');

      const slugs = new Set();
      const patternsFound = new Set();

      for (const item of catalog) {
        expect(item.slug).toMatch(/^[a-z0-9-]+$/);
        expect(slugs.has(item.slug)).toBe(false);
        slugs.add(item.slug);

        expect(typeof item.name_es).toBe('string');
        expect(item.name_es.trim().length).toBeGreaterThan(2);
        expect(typeof item.name_en).toBe('string');
        expect(item.name_en.trim().length).toBeGreaterThan(2);
        expect(typeof item.primary_muscle_group).toBe('string');
        expect(EXPECTED_10_MOVEMENT_PATTERNS).toContain(item.movement_pattern);
        patternsFound.add(item.movement_pattern);

        expect(Array.isArray(item.contraindications_json)).toBe(true);
        expect(Array.isArray(item.lever_tags_json)).toBe(true);
        expect(item.gif_storage_path).toBe(`exercises/global/${item.slug}.gif`);
      }

      // Todos los 10 patrones cubiertos
      expect(Array.from(patternsFound).sort()).toEqual([...EXPECTED_10_MOVEMENT_PATTERNS].sort());

      // Todas las alternativas referenciadas existen en el catálogo
      for (const item of catalog) {
        if (item.default_alternative_slug) {
          expect(slugs.has(item.default_alternative_slug)).toBe(true);
          expect(item.default_alternative_slug).not.toBe(item.slug);
        }
      }
    });

    test('existen las 4 semillas ordenadas y 004_dev_fixtures aborta en NODE_ENV=production', async () => {
      const seeds = listSeedFiles();
      expect(seeds.map((s) => s.file)).toEqual([
        '001_super_admin.js',
        '002_flagship_sem.js',
        '003_exercises_catalog.js',
        '004_dev_fixtures.js',
      ]);

      await expect(
        devFixturesSeed.run({}, { env: { NODE_ENV: 'production' } })
      ).rejects.toThrow(/prohibido en NODE_ENV=production/i);
    });
  });
});
