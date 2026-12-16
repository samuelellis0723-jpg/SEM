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

const { createPgSuperAdminRepository } = require('../models/superAdminModel');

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

    const customLogo =
      theme.logoStoragePath && !String(theme.logoStoragePath).includes('sem-icon.svg')
        ? theme.logoStoragePath
        : null;

    return {
      name: `${theme.name} — SEM`,
      short_name: theme.name.slice(0, 24),
      start_url: `/g/${theme.slug}/login`,
      scope: '/',
      display: 'standalone',
      orientation: 'portrait',
      background_color: backgroundColor,
      theme_color: themeColor,
      icons: customLogo
        ? [
            { src: customLogo, sizes: '192x192', type: 'image/png', purpose: 'any' },
            { src: customLogo, sizes: '512x512', type: 'image/png', purpose: 'any' },
          ]
        : [
            { src: '/icons/sem-icon-192.png?v=20261216-3', sizes: '192x192', type: 'image/png', purpose: 'any' },
            { src: '/icons/sem-icon-maskable-192.png?v=20261216-3', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
            { src: '/icons/sem-icon-512.png?v=20261216-3', sizes: '512x512', type: 'image/png', purpose: 'any' },
            { src: '/icons/sem-icon-maskable-512.png?v=20261216-3', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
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
      const inputTokens = Number(row.ai_input_tokens ?? row.aiUsage?.inputTokens ?? 0);
      const outputTokens = Number(row.ai_output_tokens ?? row.aiUsage?.outputTokens ?? 0);
      const totalTokens = inputTokens + outputTokens;
      const brandTokensJson = row.brand_tokens_json || row.brandTokens || null;
      const monthlyRequestLimit = Number(brandTokensJson?.aiDailyLimit ?? 100);
      const monthlyTokenLimit = Number(brandTokensJson?.aiMonthlyTokenLimit ?? 500000);
      const branchTokenLimits =
        brandTokensJson?.aiBranchTokenLimits && typeof brandTokensJson.aiBranchTokenLimits === 'object'
          ? brandTokensJson.aiBranchTokenLimits
          : {};
      const rawBranches = Array.isArray(row.branches_json)
        ? row.branches_json
        : Array.isArray(row.branches)
          ? row.branches
          : [];
      const estimatedCostUsd = Number(
        row.ai_estimated_cost_usd ?? row.aiUsage?.estimatedCostUsd ?? 0
      );
      const branches =
        rawBranches.length > 0
          ? rawBranches.map((b) => {
              const bIn = Number(b.inputTokens ?? 0);
              const bOut = Number(b.outputTokens ?? 0);
              const bLimit = Number(branchTokenLimits[b.id] ?? monthlyTokenLimit);
              return {
                id: b.id,
                name: b.name,
                code: b.code || 'MAIN',
                isPrimary: Boolean(b.isPrimary),
                isActive: b.isActive !== false,
                totalRequests: Number(b.totalRequests ?? 0),
                inputTokens: bIn,
                outputTokens: bOut,
                totalTokens: bIn + bOut,
                estimatedCostUsd: Number(b.estimatedCostUsd ?? 0),
                monthlyTokenLimit: bLimit,
                hasCustomLimit: branchTokenLimits[b.id] !== undefined,
              };
            })
          : [
              {
                id: row.id,
                name: 'Sede Principal',
                code: 'MAIN',
                isPrimary: true,
                isActive: row.status === 'active',
                totalRequests,
                inputTokens,
                outputTokens,
                totalTokens,
                estimatedCostUsd,
                monthlyTokenLimit,
                hasCustomLimit: false,
                isSyntheticPrimary: true,
              },
            ];
      const branchesCount = Number(
        row.branches_count ?? row.branchesCount ?? (rawBranches.length || row.branch_quota || 1)
      );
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
        branches,
        trainersCount,
        clientsCount,
        isFlagship,
        customBrandEnabled: !isFlagship && Boolean(brandTokensJson),
        brandTokens: brandTokensJson,
        wcagContrastRatio: Number(row.wcag_contrast_ratio ?? row.wcagContrastRatio ?? 4.5),
        brandThemeMode: row.brand_theme_mode || row.brandThemeMode || 'light',
        brandLocked: Boolean(row.brand_locked ?? true),
        aiQuota: {
          usedRequests: totalRequests,
          monthlyRequestLimit,
          usedTokens: totalTokens,
          monthlyTokenLimit,
          branchTokenLimits,
        },
        aiUsage: {
          totalRequests,
          inputTokens,
          outputTokens,
          totalTokens,
          estimatedCostUsd,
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
