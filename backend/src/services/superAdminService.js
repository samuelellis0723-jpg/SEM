const crypto = require('crypto');

const { env } = require('../config/env');
const { getPool, withTenantTransaction } = require('../db/pool');
const { ErrorAplicacion, ERROR_CODES } = require('../utils/errors');
const brandMath = require('../utils/brandMath');
const qrTokens = require('../utils/qrTokens');
const { defaultEmailService } = require('./emailService');

const CONCIERGE_ALLOWED_TRANSITIONS = Object.freeze({
  pending: new Set(['contacting', 'brand_configuring', 'approved', 'rejected']),
  contacting: new Set(['brand_configuring', 'approved', 'rejected']),
  brand_configuring: new Set(['approved', 'rejected']),
  approved: new Set([]),
  rejected: new Set(['pending', 'contacting']),
});

function computeMinWcagRatio(wcagReport) {
  const ratios = [
    wcagReport.inkOnPaper,
    wcagReport.accentOnPaper,
    wcagReport.accentOnSurface,
  ].filter((v) => typeof v === 'number' && Number.isFinite(v));
  return ratios.length > 0 ? Math.min(...ratios) : 1;
}

function createPgSuperAdminRepository() {
  return {
    // --- Públicos (Concierge + Theme + Manifest) ---
    async insertConciergeRequest(data) {
      const pool = getPool();
      const { rows } = await pool.query(
        `INSERT INTO public.concierge_requests
           (request_type, contact_name, contact_email, contact_phone, organization_name,
            estimated_branches, estimated_clients, status, notes)
         VALUES ($1, $2, $3, $4, $5, $6, $7, 'pending', $8)
         RETURNING id, request_type, contact_name, contact_email, contact_phone,
                   organization_name, estimated_branches, estimated_clients, status, notes, created_at`,
        [
          data.requestType,
          data.contactName,
          data.contactEmail,
          data.contactPhone || null,
          data.organizationName || null,
          data.estimatedBranches ?? 1,
          data.estimatedClients ?? null,
          data.notes || null,
        ]
      );
      return rows[0];
    },

    async findTenantBySlug(slug) {
      const pool = getPool();
      const { rows } = await pool.query(
        `SELECT id, slug, name, tenant_type, status, currency, logo_storage_path,
                brand_tokens_json, svg_color_matrix, wcag_contrast_ratio, brand_theme_mode, brand_locked
           FROM public.tenants
          WHERE slug = $1 AND deleted_at IS NULL
          LIMIT 1`,
        [slug]
      );
      return rows[0] || null;
    },

    // --- Super-Admin ---
    async listConciergeRequests(ctx, { status, requestType, limit = 50 } = {}) {
      return withTenantTransaction(ctx, async (client) => {
        const conditions = [];
        const params = [];
        if (status) {
          params.push(status);
          conditions.push(`status = $${params.length}`);
        }
        if (requestType) {
          params.push(requestType);
          conditions.push(`request_type = $${params.length}`);
        }
        params.push(Math.min(100, Math.max(1, limit)));
        const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
        const { rows } = await client.query(
          `SELECT id, assigned_admin_id, created_tenant_id, request_type, contact_name,
                  contact_email, contact_phone, organization_name, estimated_branches,
                  estimated_clients, status, notes, created_at, updated_at
             FROM public.concierge_requests
             ${where}
            ORDER BY created_at DESC
            LIMIT $${params.length}`,
          params
        );
        return rows;
      });
    },

    async findConciergeById(ctx, id) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows } = await client.query(
          `SELECT id, assigned_admin_id, created_tenant_id, request_type, contact_name,
                  contact_email, contact_phone, organization_name, estimated_branches,
                  estimated_clients, status, notes, created_at, updated_at
             FROM public.concierge_requests
            WHERE id = $1
            LIMIT 1`,
          [id]
        );
        return rows[0] || null;
      });
    },

    async findUserByEmail(ctx, email) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows } = await client.query(
          `SELECT id, email, full_name, is_verified_trainer
             FROM public.users
            WHERE email_normalized = lower(trim($1)) AND deleted_at IS NULL
            LIMIT 1`,
          [email]
        );
        return rows[0] || null;
      });
    },

    async updateConciergeStatus(ctx, { id, status, notes, adminUserId }) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows } = await client.query(
          `UPDATE public.concierge_requests
              SET status = $2,
                  notes = COALESCE($3, notes),
                  assigned_admin_id = COALESCE($4, assigned_admin_id)
            WHERE id = $1
            RETURNING id, assigned_admin_id, created_tenant_id, request_type, contact_name,
                      contact_email, contact_phone, organization_name, estimated_branches,
                      estimated_clients, status, notes, updated_at`,
          [id, status, notes ?? null, adminUserId || null]
        );
        return rows[0] || null;
      });
    },

    async findTenantById(ctx, tenantId) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows } = await client.query(
          `SELECT id, owner_user_id, slug, name, tenant_type, status, currency, grace_days,
                  client_quota, branch_quota, logo_storage_path, brand_tokens_json,
                  svg_color_matrix, wcag_contrast_ratio, brand_theme_mode, brand_locked, created_at
             FROM public.tenants
            WHERE id = $1 AND deleted_at IS NULL
            LIMIT 1`,
          [tenantId]
        );
        return rows[0] || null;
      });
    },

    async updateTenantBrand(ctx, { tenantId, brandTokensJson, svgColorMatrix, wcagContrastRatio, brandThemeMode, logoStoragePath }) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows } = await client.query(
          `UPDATE public.tenants
              SET brand_tokens_json = $2::jsonb,
                  svg_color_matrix = $3,
                  wcag_contrast_ratio = $4,
                  brand_theme_mode = $5,
                  brand_locked = true,
                  logo_storage_path = COALESCE($6, logo_storage_path)
            WHERE id = $1 AND deleted_at IS NULL
            RETURNING id, slug, name, brand_tokens_json, svg_color_matrix,
                      wcag_contrast_ratio, brand_theme_mode, brand_locked, logo_storage_path`,
          [
            tenantId,
            JSON.stringify(brandTokensJson),
            svgColorMatrix,
            wcagContrastRatio,
            brandThemeMode,
            logoStoragePath || null,
          ]
        );
        return rows[0] || null;
      });
    },

    async approveTenantAndCreateInvite(ctx, { tenantId, adminUserId, tokenHash, expiresAt }) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows: tenantRows } = await client.query(
          `UPDATE public.tenants
              SET status = 'active'
            WHERE id = $1 AND deleted_at IS NULL
            RETURNING id, owner_user_id, slug, name, tenant_type, status`,
          [tenantId]
        );
        const tenant = tenantRows[0];
        if (!tenant) return null;

        let ownerUser = null;
        let existingWorkspacesCount = 0;

        if (tenant.owner_user_id) {
          const { rows: uRows } = await client.query(
            `SELECT id, email, full_name FROM public.users WHERE id = $1 LIMIT 1`,
            [tenant.owner_user_id]
          );
          ownerUser = uRows[0] || null;

          const { rows: mCountRows } = await client.query(
            `SELECT COUNT(*)::int AS cnt
               FROM public.tenant_memberships
              WHERE user_id = $1 AND tenant_id <> $2 AND status = 'active'`,
            [tenant.owner_user_id, tenant.id]
          );
          existingWorkspacesCount = mCountRows[0]?.cnt || 0;

          const ownerRole = tenant.tenant_type === 'independent' ? 'trainer' : 'company_admin';
          await client.query(
            `INSERT INTO public.tenant_memberships (tenant_id, user_id, role, status)
             VALUES ($1, $2, $3, 'active')
             ON CONFLICT (tenant_id, user_id)
             DO UPDATE SET status = 'active', role = EXCLUDED.role`,
            [tenant.id, tenant.owner_user_id, ownerRole]
          );

          await client.query(
            `INSERT INTO public.pwa_invite_tokens
               (tenant_id, target_user_id, created_by_user_id, target_email, target_role, token_hash, expires_at)
             VALUES ($1, $2, $3, $4, $5, $6, $7)`,
            [
              tenant.id,
              tenant.owner_user_id,
              adminUserId,
              ownerUser?.email || null,
              ownerRole,
              tokenHash,
              expiresAt,
            ]
          );
        }

        return {
          tenant,
          ownerUser,
          mergedIntoExistingAccount: existingWorkspacesCount > 0,
        };
      });
    },

    async updateTenantStatus(ctx, { tenantId, status }) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows } = await client.query(
          `UPDATE public.tenants
              SET status = $2
            WHERE id = $1 AND deleted_at IS NULL
            RETURNING id, owner_user_id, slug, name, tenant_type, status`,
          [tenantId, status]
        );
        return rows[0] || null;
      });
    },

    async listTenantsWithAiUsage(ctx, { status, tenantType } = {}) {
      return withTenantTransaction(ctx, async (client) => {
        const conditions = ['t.deleted_at IS NULL'];
        const params = [];
        if (status) {
          params.push(status);
          conditions.push(`t.status = $${params.length}`);
        }
        if (tenantType) {
          params.push(tenantType);
          conditions.push(`t.tenant_type = $${params.length}`);
        }
        const { rows } = await client.query(
          `SELECT t.id, t.slug, t.name, t.tenant_type, t.status, t.currency, t.grace_days,
                  t.client_quota, t.branch_quota, t.brand_tokens_json, t.wcag_contrast_ratio,
                  t.brand_theme_mode, t.brand_locked, t.created_at,
                  COALESCE(br.cnt, 0)::int AS branches_count,
                  COALESCE(tr.cnt, 0)::int AS trainers_count,
                  COALESCE(cl.cnt, 0)::int AS clients_count,
                  COALESCE(ai.total_requests, 0)::int AS ai_total_requests,
                  COALESCE(ai.total_input_tokens, 0)::bigint AS ai_input_tokens,
                  COALESCE(ai.total_output_tokens, 0)::bigint AS ai_output_tokens,
                  COALESCE(ai.total_cost_usd, 0)::numeric(10,6) AS ai_estimated_cost_usd
             FROM public.tenants t
             LEFT JOIN (
               SELECT tenant_id, COUNT(*) AS cnt
                 FROM public.branches
                WHERE deleted_at IS NULL
                GROUP BY tenant_id
             ) br ON br.tenant_id = t.id
             LEFT JOIN (
               SELECT tenant_id, COUNT(*) AS cnt
                 FROM public.tenant_memberships
                WHERE role = 'trainer' AND status = 'active'
                GROUP BY tenant_id
             ) tr ON tr.tenant_id = t.id
             LEFT JOIN (
               SELECT tenant_id, COUNT(*) AS cnt
                 FROM public.tenant_memberships
                WHERE role = 'client' AND status = 'active'
                GROUP BY tenant_id
             ) cl ON cl.tenant_id = t.id
             LEFT JOIN (
               SELECT tenant_id,
                      COUNT(*) AS total_requests,
                      SUM(input_tokens) AS total_input_tokens,
                      SUM(output_tokens) AS total_output_tokens,
                      SUM(estimated_cost_usd) AS total_cost_usd
                 FROM public.ai_usage_logs
                GROUP BY tenant_id
             ) ai ON ai.tenant_id = t.id
            WHERE ${conditions.join(' AND ')}
            ORDER BY t.created_at DESC`,
          params
        );
        return rows;
      });
    },

    async listAnimationRequests(ctx, { status } = {}) {
      return withTenantTransaction(ctx, async (client) => {
        const params = [];
        let where = '';
        if (status) {
          params.push(status);
          where = `WHERE ar.status = $1`;
        }
        const { rows } = await client.query(
          `SELECT ar.id, ar.tenant_id, ar.private_exercise_id, ar.requested_by_user_id,
                  ar.published_global_exercise_id, ar.reviewed_by_admin_id, ar.requested_by_role,
                  ar.technical_notes, ar.status, ar.reviewed_at, ar.created_at,
                  ec.name_es AS private_name_es, ec.name_en AS private_name_en,
                  ec.primary_muscle_group, ec.movement_pattern, ec.equipment_type
             FROM public.animation_requests ar
             JOIN public.exercises_catalog ec ON ec.id = ar.private_exercise_id
             ${where}
            ORDER BY ar.created_at DESC`,
          params
        );
        return rows;
      });
    },

    async publishAnimationRequest(ctx, { id, adminUserId, payload }) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows: reqRows } = await client.query(
          `SELECT ar.id, ar.status, ar.private_exercise_id,
                  ec.name_es, ec.name_en, ec.primary_muscle_group, ec.movement_pattern,
                  ec.equipment_type, ec.secondary_muscles, ec.contraindications_json
             FROM public.animation_requests ar
             JOIN public.exercises_catalog ec ON ec.id = ar.private_exercise_id
            WHERE ar.id = $1
            LIMIT 1`,
          [id]
        );
        const animReq = reqRows[0];
        if (!animReq) return null;

        const slugBase = (payload.slug || payload.nameEs || animReq.name_es || 'exercise')
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '');
        const uniqueSlug = `${slugBase}-${crypto.randomBytes(3).toString('hex')}`;

        const { rows: exRows } = await client.query(
          `INSERT INTO public.exercises_catalog
             (scope, slug, name_es, name_en, primary_muscle_group, secondary_muscles,
              movement_pattern, equipment_type, contraindications_json, gif_storage_path, is_active)
           VALUES ('global', $1, $2, $3, $4, $5::jsonb, $6, $7, $8::jsonb, $9, true)
           RETURNING id, scope, slug, name_es, name_en, primary_muscle_group, movement_pattern, equipment_type, gif_storage_path`,
          [
            uniqueSlug,
            payload.nameEs || animReq.name_es,
            payload.nameEn || animReq.name_en || payload.nameEs || animReq.name_es,
            payload.primaryMuscleGroup || animReq.primary_muscle_group,
            JSON.stringify(payload.secondaryMuscles || animReq.secondary_muscles || []),
            payload.movementPattern || animReq.movement_pattern,
            payload.equipmentType || animReq.equipment_type,
            JSON.stringify(payload.contraindications || animReq.contraindications_json || []),
            payload.gifStoragePath || null,
          ]
        );
        const globalExercise = exRows[0];

        const { rows: updatedReq } = await client.query(
          `UPDATE public.animation_requests
              SET status = 'published',
                  published_global_exercise_id = $2,
                  reviewed_by_admin_id = $3,
                  reviewed_at = now()
            WHERE id = $1
            RETURNING id, status, published_global_exercise_id, reviewed_by_admin_id, reviewed_at`,
          [id, globalExercise.id, adminUserId]
        );

        return { request: updatedReq[0], globalExercise };
      });
    },

    async rejectAnimationRequest(ctx, { id, adminUserId, reason }) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows } = await client.query(
          `UPDATE public.animation_requests
              SET status = 'rejected',
                  technical_notes = COALESCE($3, technical_notes),
                  reviewed_by_admin_id = $2,
                  reviewed_at = now()
            WHERE id = $1
            RETURNING id, status, technical_notes, reviewed_by_admin_id, reviewed_at`,
          [id, adminUserId, reason || null]
        );
        return rows[0] || null;
      });
    },
  };
}

function createSuperAdminService({
  repo = createPgSuperAdminRepository(),
  emailService = defaultEmailService,
  config = env,
} = {}) {
  function superAdminCtx(auth) {
    return {
      userId: auth.userId,
      tenantId: '',
      role: 'platform_super_admin',
      branchId: '',
      isSuperAdmin: true,
    };
  }

  // --- Públicos ---
  async function createConciergeRequest(input) {
    const requestType =
      input.requestType === 'independent_trainer' ? 'independent_trainer' : 'gym_b2b';
    const created = await repo.insertConciergeRequest({
      requestType,
      contactName: input.contactName,
      contactEmail: input.contactEmail,
      contactPhone: input.contactPhone,
      organizationName: input.organizationName,
      estimatedBranches: input.estimatedBranches,
      estimatedClients: input.estimatedClients,
      notes: input.notes,
    });
    return created;
  }

  async function getTenantPublicTheme(slug) {
    const tenant = await repo.findTenantBySlug(slug);
    if (!tenant) {
      throw new ErrorAplicacion({
        statusCode: 404,
        codigo: ERROR_CODES.NO_ENCONTRADO,
        mensaje: `Gimnasio no encontrado para el slug "${slug}".`,
      });
    }
    if (tenant.status === 'suspended') {
      throw new ErrorAplicacion({
        statusCode: 403,
        codigo: ERROR_CODES.TENANT_SUSPENDIDO,
        mensaje: 'Este gimnasio se encuentra temporalmente suspendido.',
      });
    }

    const tokens = tenant.brand_tokens_json || {};
    return {
      tenantId: tenant.id,
      name: tenant.name,
      slug: tenant.slug,
      logoStoragePath: tenant.logo_storage_path || null,
      brand_tokens_json: tokens,
      svg_color_matrix: tenant.svg_color_matrix,
      brand_theme_mode: tenant.brand_theme_mode || 'light',
      currency: tenant.currency || 'CRC',
      poweredBy: 'SEM',
      brandLocked: Boolean(tenant.brand_locked ?? true),
    };
  }

  async function getTenantManifest(slug) {
    const theme = await getTenantPublicTheme(slug);
    const tokens = theme.brand_tokens_json || {};
    const backgroundColor =
      tokens.bgPaper ||
      tokens['--bg-paper'] ||
      (theme.brand_theme_mode === 'dark' ? '#161614' : '#F5F3ED');
    const themeColor =
      tokens.accentBrand ||
      tokens['--accent-brand'] ||
      (theme.brand_theme_mode === 'dark' ? '#F2F0EA' : '#252520');

    return {
      name: `${theme.name} — SEM`,
      short_name: theme.name.slice(0, 24),
      start_url: `/g/${theme.slug}`,
      scope: `/g/${theme.slug}`,
      display: 'standalone',
      orientation: 'portrait',
      background_color: backgroundColor,
      theme_color: themeColor,
      icons: theme.logoStoragePath
        ? [
            { src: theme.logoStoragePath, sizes: '192x192', type: 'image/png' },
            { src: theme.logoStoragePath, sizes: '512x512', type: 'image/png' },
          ]
        : [
            { src: '/icons/sem-icon-192.png', sizes: '192x192', type: 'image/png' },
            { src: '/icons/sem-icon-512.png', sizes: '512x512', type: 'image/png' },
            { src: '/icons/sem-icon.svg', sizes: 'any', type: 'image/svg+xml' },
          ],
    };
  }

  // --- Super-Admin ---
  const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  async function findTenantByIdOrSlug(ctx, tenantIdOrSlug) {
    if (UUID_RE.test(String(tenantIdOrSlug || ''))) {
      return repo.findTenantById(ctx, tenantIdOrSlug);
    }
    if (typeof repo.findTenantBySlug === 'function') {
      return repo.findTenantBySlug(String(tenantIdOrSlug || '').trim().toLowerCase());
    }
    return repo.findTenantById(ctx, tenantIdOrSlug);
  }

  async function listConciergeRequests({ auth, status, requestType, limit }) {
    const rows = await repo.listConciergeRequests(superAdminCtx(auth), { status, requestType, limit });
    return rows.map((row) => ({
      ...row,
      businessName: row.organization_name || row.businessName || row.contact_name || 'Solicitud SEM',
      contactName: row.contact_name || row.contactName || '',
      email: row.contact_email || row.email || '',
      phoneWhatsapp: row.contact_phone || row.phoneWhatsapp || '',
      branchesCount: row.estimated_branches ?? row.branchesCount ?? 1,
      estimatedClients: row.estimated_clients ?? row.estimatedClients ?? null,
      tenantId: row.created_tenant_id || row.tenantId || null,
      applicantType: row.request_type === 'independent_trainer' ? 'independent' : 'gym',
    }));
  }

  async function updateConciergeStatus({ auth, id, status, notes }) {
    const ctx = superAdminCtx(auth);
    const current = await repo.findConciergeById(ctx, id);
    if (!current) {
      throw new ErrorAplicacion({
        statusCode: 404,
        codigo: ERROR_CODES.NO_ENCONTRADO,
        mensaje: 'Solicitud concierge no encontrada.',
      });
    }

    const allowed = CONCIERGE_ALLOWED_TRANSITIONS[current.status];
    if (current.status !== status && (!allowed || !allowed.has(status))) {
      throw new ErrorAplicacion({
        statusCode: 409,
        codigo: ERROR_CODES.CONFLICTO_ESTADO,
        mensaje: `Transición de estado inválida de "${current.status}" a "${status}".`,
      });
    }

    const existingUser = await repo.findUserByEmail(ctx, current.contact_email);
    const updated = await repo.updateConciergeStatus(ctx, {
      id,
      status,
      notes,
      adminUserId: auth.userId,
    });

    return {
      request: updated,
      existingAccountDetected: Boolean(existingUser),
      mixedTrainerMergeCandidate:
        Boolean(existingUser) && current.request_type === 'independent_trainer',
      existingUserId: existingUser ? existingUser.id : null,
    };
  }

  async function previewTenantBrand({ auth, tenantId, primaryHex, themeMode = 'light', autoAdjust = true }) {
    const ctx = superAdminCtx(auth);
    const tenant = await findTenantByIdOrSlug(ctx, tenantId);
    if (!tenant) {
      throw new ErrorAplicacion({
        statusCode: 404,
        codigo: ERROR_CODES.NO_ENCONTRADO,
        mensaje: 'Tenant no encontrado.',
      });
    }

    const computed = brandMath.normalizeTenantBrand({
      primaryHex,
      themeMode,
      autoAdjust,
    });
    const minRatio = computeMinWcagRatio(computed.wcagReport);

    if (!autoAdjust && (!computed.wcagReport.passesAA || minRatio < brandMath.WCAG_AA_MIN_CONTRAST)) {
      throw new ErrorAplicacion({
        statusCode: 422,
        codigo: ERROR_CODES.CONTRASTE_WCAG_INSUFICIENTE,
        mensaje: `El contraste WCAG (${minRatio}:1) es inferior al mínimo requerido 4.5:1.`,
        detalles: computed.wcagReport.pairs
          .filter((p) => !p.passesAA)
          .map((p) => ({
            campo: p.id,
            mensaje: `Contraste ${p.ratio}:1 insuficiente frente a 4.5:1.`,
          })),
      });
    }

    return {
      tenantId: tenant.id,
      slug: tenant.slug,
      wcagContrastRatio: minRatio,
      brandLocked: true,
      ...computed,
    };
  }

  async function updateTenantBrand({
    auth,
    tenantId,
    primaryHex,
    themeMode = 'light',
    autoAdjust = false,
    logoStoragePath,
  }) {
    const preview = await previewTenantBrand({
      auth,
      tenantId,
      primaryHex,
      themeMode,
      autoAdjust,
    });

    // Garantía redundante: jamás persistir si WCAG < 4.5:1
    if (!preview.wcagReport.passesAA || preview.wcagContrastRatio < brandMath.WCAG_AA_MIN_CONTRAST) {
      throw new ErrorAplicacion({
        statusCode: 422,
        codigo: ERROR_CODES.CONTRASTE_WCAG_INSUFICIENTE,
        mensaje: 'No se puede guardar una marca con contraste WCAG inferior a 4.5:1.',
      });
    }

    const updated = await repo.updateTenantBrand(superAdminCtx(auth), {
      tenantId: preview.tenantId,
      brandTokensJson: {
        ...preview.tokens,
        ...brandMath.SEMANTIC_COLORS,
      },
      svgColorMatrix: preview.svgColorMatrixString,
      wcagContrastRatio: preview.wcagContrastRatio,
      brandThemeMode: preview.themeMode,
      logoStoragePath,
    });

    return {
      tenant: updated,
      brandLocked: true,
      semanticTokensLocked: { ...brandMath.SEMANTIC_COLORS },
      wcagReport: preview.wcagReport,
      svgColorMatrix: preview.svgColorMatrix,
    };
  }

  async function approveTenant({ auth, tenantId }) {
    const inviteToken = qrTokens.generatePwaInviteToken();
    const result = await repo.approveTenantAndCreateInvite(superAdminCtx(auth), {
      tenantId,
      adminUserId: auth.userId,
      tokenHash: inviteToken.tokenHash,
      expiresAt: inviteToken.expiresAt,
    });

    if (!result) {
      throw new ErrorAplicacion({
        statusCode: 404,
        codigo: ERROR_CODES.NO_ENCONTRADO,
        mensaje: 'Tenant no encontrado.',
      });
    }

    const baseFrontend = (config.FRONTEND_ORIGINS && config.FRONTEND_ORIGINS[0]) || 'http://localhost:5173';
    const activationUrl = `${baseFrontend.replace(/\/$/, '')}/activate/${inviteToken.token}`;
    const whatsappShareText = `Tu espacio ${result.tenant.name} en SEM fue aprobado. Activa tu acceso PWA aquí (válido 48 h): ${activationUrl}`;

    const emailDispatch = await emailService.sendPwaInviteEmail({
      to: result.ownerUser?.email || null,
      fullName: result.ownerUser?.full_name || '',
      tenantName: result.tenant.name,
      activationUrl,
      expiresAt: inviteToken.expiresAt,
    });

    return {
      tenant: result.tenant,
      activationUrl,
      whatsappShareText,
      expiresAt: inviteToken.expiresAt,
      mergedIntoExistingAccount: Boolean(result.mergedIntoExistingAccount),
      emailDispatch,
    };
  }

  async function updateTenantStatus({ auth, tenantId, status, reason }) {
    const updated = await repo.updateTenantStatus(superAdminCtx(auth), {
      tenantId,
      status,
    });
    if (!updated) {
      throw new ErrorAplicacion({
        statusCode: 404,
        codigo: ERROR_CODES.NO_ENCONTRADO,
        mensaje: 'Tenant no encontrado.',
      });
    }

    return {
      tenant: updated,
      status: updated.status,
      reason: reason || null,
      dataPreserved: true,
    };
  }

  async function listTenants({ auth, status, tenantType }) {
    const rows = await repo.listTenantsWithAiUsage(superAdminCtx(auth), { status, tenantType });
    return rows.map((row) => {
      const totalRequests = Number(row.ai_total_requests ?? row.aiUsage?.totalRequests ?? 0);
      const branchesCount = Number(row.branches_count ?? row.branchesCount ?? row.branch_quota ?? 1);
      const trainersCount = Number(row.trainers_count ?? row.trainersCount ?? 0);
      const clientsCount = Number(row.clients_count ?? row.clientsCount ?? 0);
      const isFlagship = Boolean(row.slug === 'sem-flagship' || row.isFlagship);
      return {
        id: row.id,
        slug: row.slug,
        name: row.name,
        tenantType: row.tenant_type || row.tenantType,
        status: row.status,
        currency: row.currency,
        graceDays: row.grace_days ?? row.graceDays,
        clientQuota: row.client_quota ?? row.clientQuota ?? null,
        branchQuota: row.branch_quota ?? row.branchQuota ?? 1,
        branchesCount,
        trainersCount,
        clientsCount,
        isFlagship,
        customBrandEnabled: !isFlagship && Boolean(row.brand_tokens_json),
        brandTokens: row.brand_tokens_json || row.brandTokens || null,
        wcagContrastRatio: Number(row.wcag_contrast_ratio ?? row.wcagContrastRatio ?? 4.5),
        brandThemeMode: row.brand_theme_mode || row.brandThemeMode || 'light',
        brandLocked: Boolean(row.brand_locked ?? true),
        aiQuota: {
          usedRequests: totalRequests,
          monthlyRequestLimit: 100,
        },
        aiUsage: {
          totalRequests,
          inputTokens: Number(row.ai_input_tokens ?? row.aiUsage?.inputTokens ?? 0),
          outputTokens: Number(row.ai_output_tokens ?? row.aiUsage?.outputTokens ?? 0),
          estimatedCostUsd: Number(row.ai_estimated_cost_usd ?? row.aiUsage?.estimatedCostUsd ?? 0),
          paymentsAiCostUsd: 0,
        },
        paymentsAiCostUsd: 0,
      };
    });
  }

  async function listAnimationRequests({ auth, status }) {
    return repo.listAnimationRequests(superAdminCtx(auth), { status });
  }

  async function publishAnimationRequest({ auth, id, payload }) {
    const result = await repo.publishAnimationRequest(superAdminCtx(auth), {
      id,
      adminUserId: auth.userId,
      payload,
    });
    if (!result) {
      throw new ErrorAplicacion({
        statusCode: 404,
        codigo: ERROR_CODES.NO_ENCONTRADO,
        mensaje: 'Solicitud de animación no encontrada.',
      });
    }
    return result;
  }

  async function rejectAnimationRequest({ auth, id, reason }) {
    const result = await repo.rejectAnimationRequest(superAdminCtx(auth), {
      id,
      adminUserId: auth.userId,
      reason,
    });
    if (!result) {
      throw new ErrorAplicacion({
        statusCode: 404,
        codigo: ERROR_CODES.NO_ENCONTRADO,
        mensaje: 'Solicitud de animación no encontrada.',
      });
    }
    return result;
  }

  return {
    createConciergeRequest,
    getTenantPublicTheme,
    getTenantManifest,
    listConciergeRequests,
    updateConciergeStatus,
    previewTenantBrand,
    updateTenantBrand,
    approveTenant,
    updateTenantStatus,
    listTenants,
    listAnimationRequests,
    publishAnimationRequest,
    rejectAnimationRequest,
  };
}

const defaultSuperAdminService = createSuperAdminService();

module.exports = {
  createPgSuperAdminRepository,
  createSuperAdminService,
  defaultSuperAdminService,
};
