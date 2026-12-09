const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { getDirectClient } = require('./pool');
const { env } = require('../config/env');

const MIGRATIONS_DIR = path.join(__dirname, 'migrations');
const LOCK_TIMEOUT = '2s';

function computeChecksum(content) {
  return crypto.createHash('sha256').update(content, 'utf8').digest('hex');
}

/**
 * Descubre y valida pares ordenados NNNN_<nombre>.up.sql / .down.sql.
 */
function listMigrationPairs(migrationsDir = MIGRATIONS_DIR) {
  if (!fs.existsSync(migrationsDir)) {
    return [];
  }

  const files = fs.readdirSync(migrationsDir);
  const upFiles = files.filter((file) => /^\d{4}_.+\.up\.sql$/.test(file)).sort();

  return upFiles.map((upFile) => {
    const baseName = upFile.replace(/\.up\.sql$/, '');
    const downFile = `${baseName}.down.sql`;
    const downPath = path.join(migrationsDir, downFile);
    const upPath = path.join(migrationsDir, upFile);
    const version = baseName.slice(0, 4);
    const name = baseName.slice(5);

    if (!fs.existsSync(downPath)) {
      throw new Error(`Falta archivo reversible .down.sql para la migración ${upFile}`);
    }

    const upSql = fs.readFileSync(upPath, 'utf8');
    const downSql = fs.readFileSync(downPath, 'utf8');

    return {
      version,
      name,
      baseName,
      upFile,
      downFile,
      upPath,
      downPath,
      checksum: computeChecksum(upSql),
      upSql,
      downSql,
    };
  });
}

function assertDirectConnectionUrl(overrideUrl) {
  const url = overrideUrl || env.DATABASE_DIRECT_URL;
  if (!url) {
    throw new Error(
      [
        'Falta DATABASE_DIRECT_URL en codigo/backend/.env para ejecutar migraciones.',
        'Configura la URL directa (puerto 5432 / Session Pooler) de tu proyecto Supabase sem-dev',
        'y vuelve a ejecutar: node src/db/migrate.js up',
      ].join(' ')
    );
  }
  return url;
}

async function ensureMigrationsTable(client) {
  await client.query(`
    CREATE TABLE IF NOT EXISTS public.schema_migrations (
      version TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      checksum TEXT NOT NULL,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `);
}

async function fetchAppliedMap(client) {
  const result = await client.query(
    'SELECT version, name, checksum, applied_at FROM public.schema_migrations ORDER BY version ASC'
  );
  return new Map(result.rows.map((row) => [row.version, row]));
}

async function migrateUp({ migrationsDir = MIGRATIONS_DIR, connectionString } = {}) {
  const pairs = listMigrationPairs(migrationsDir);
  if (pairs.length === 0) {
    console.info('No hay migraciones SQL registradas en src/db/migrations/.');
    return { applied: [], skipped: [] };
  }

  const directUrl = assertDirectConnectionUrl(connectionString);
  const client = getDirectClient(directUrl);
  await client.connect();

  const appliedNow = [];
  const skipped = [];

  try {
    await ensureMigrationsTable(client);
    const appliedMap = await fetchAppliedMap(client);

    for (const migration of pairs) {
      const existing = appliedMap.get(migration.version);
      if (existing) {
        if (existing.checksum !== migration.checksum) {
          throw new Error(
            `Checksum modificado en migración ya aplicada ${migration.upFile}. Crea una nueva migración en lugar de alterar una existente.`
          );
        }
        skipped.push(migration.upFile);
        continue;
      }

      await client.query('BEGIN');
      try {
        await client.query(`SET LOCAL lock_timeout = '${LOCK_TIMEOUT}'`);
        await client.query(migration.upSql);
        await client.query(
          'INSERT INTO public.schema_migrations (version, name, checksum) VALUES ($1, $2, $3)',
          [migration.version, migration.name, migration.checksum]
        );
        await client.query('COMMIT');
        appliedNow.push(migration.upFile);
        console.info(`[UP] Aplicada: ${migration.upFile}`);
      } catch (err) {
        await client.query('ROLLBACK');
        throw new Error(`Error aplicando ${migration.upFile}: ${err.message}`);
      }
    }
  } finally {
    await client.end();
  }

  return { applied: appliedNow, skipped };
}

async function migrateDown({
  migrationsDir = MIGRATIONS_DIR,
  connectionString,
  steps = 1,
  all = false,
} = {}) {
  const pairs = listMigrationPairs(migrationsDir);
  const directUrl = assertDirectConnectionUrl(connectionString);
  const client = getDirectClient(directUrl);
  await client.connect();

  const reverted = [];

  try {
    await ensureMigrationsTable(client);
    const appliedMap = await fetchAppliedMap(client);

    const appliedPairsDesc = pairs
      .filter((migration) => appliedMap.has(migration.version))
      .reverse();

    if (appliedPairsDesc.length === 0) {
      console.info('No hay migraciones aplicadas para revertir.');
      return { reverted };
    }

    const targets = all ? appliedPairsDesc : appliedPairsDesc.slice(0, Math.max(1, steps));

    for (const migration of targets) {
      await client.query('BEGIN');
      try {
        await client.query(`SET LOCAL lock_timeout = '${LOCK_TIMEOUT}'`);
        await client.query(migration.downSql);
        await client.query('DELETE FROM public.schema_migrations WHERE version = $1', [
          migration.version,
        ]);
        await client.query('COMMIT');
        reverted.push(migration.downFile);
        console.info(`[DOWN] Revertida: ${migration.downFile}`);
      } catch (err) {
        await client.query('ROLLBACK');
        throw new Error(`Error revirtiendo ${migration.downFile}: ${err.message}`);
      }
    }
  } finally {
    await client.end();
  }

  return { reverted };
}

async function getMigrationStatus({ migrationsDir = MIGRATIONS_DIR, connectionString } = {}) {
  const pairs = listMigrationPairs(migrationsDir);
  const directUrl = assertDirectConnectionUrl(connectionString);
  const client = getDirectClient(directUrl);
  await client.connect();

  try {
    await ensureMigrationsTable(client);
    const appliedMap = await fetchAppliedMap(client);

    const rows = pairs.map((migration) => {
      const record = appliedMap.get(migration.version);
      return {
        version: migration.version,
        name: migration.name,
        status: record ? 'applied' : 'pending',
        appliedAt: record ? record.applied_at : null,
        checksumMatch: record ? record.checksum === migration.checksum : null,
      };
    });

    for (const row of rows) {
      const badge = row.status === 'applied' ? 'APPLIED' : 'PENDING';
      const ts = row.appliedAt ? new Date(row.appliedAt).toISOString() : '-';
      console.info(`[${badge}] ${row.version}_${row.name} (${ts})`);
    }

    return rows;
  } finally {
    await client.end();
  }
}

async function runCli(argv = process.argv.slice(2)) {
  const command = (argv[0] || 'up').toLowerCase();
  const flags = argv.slice(1);

  if (command === 'up') {
    return migrateUp();
  }

  if (command === 'down') {
    const all = flags.includes('--all');
    const stepsArg = flags.find((flag) => flag.startsWith('--steps='));
    const steps = stepsArg ? Number.parseInt(stepsArg.split('=')[1], 10) : 1;
    return migrateDown({ all, steps: Number.isNaN(steps) ? 1 : steps });
  }

  if (command === 'status') {
    return getMigrationStatus();
  }

  throw new Error(
    `Comando de migración desconocido: "${command}". Uso: node src/db/migrate.js [up | down [--all | --steps=N] | status]`
  );
}

if (require.main === module) {
  runCli().catch((err) => {
    console.error('Error en runner de migraciones SEM:', err.message);
    process.exit(1);
  });
}

module.exports = {
  MIGRATIONS_DIR,
  LOCK_TIMEOUT,
  computeChecksum,
  listMigrationPairs,
  migrateUp,
  migrateDown,
  getMigrationStatus,
  runMigrations: migrateUp,
  runCli,
};
