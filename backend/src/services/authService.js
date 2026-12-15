const crypto = require('crypto');
const bcrypt = require('bcryptjs');

const { env } = require('../config/env');
const { getPool, withTenantTransaction } = require('../db/pool');
const { ErrorAplicacion, ERROR_CODES } = require('../utils/errors');
const qrTokens = require('../utils/qrTokens');
const {
  signAccessToken,
  signKioskToken,
  revokeKioskJti,
  revokeAccessJti,
  ACCESS_TOKEN_TTL_SECONDS,
  KIOSK_TOKEN_TTL_SECONDS,
  KIOSK_SCOPE,
  KIOSK_ROLE,
  getTenantDbContext,
} = require('../middlewares/auth');
const { createFailedAttemptLimiter } = require('../middlewares/rateLimit');
const { defaultEmailService } = require('./emailService');

const REFRESH_TOKEN_BYTES = 32;
const REFRESH_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 días
const REFRESH_REUSE_GRACE_MS = 10 * 1000; // ventana de gracia para renovaciones concurrentes legítimas
const DEFAULT_BCRYPT_ROUNDS = 12;

function hashOpaqueToken(token) {
  return crypto.createHash('sha256').update(String(token), 'utf8').digest('hex');
}

function generateOpaqueRefreshToken() {
  const token = `sem_rt_${crypto.randomBytes(REFRESH_TOKEN_BYTES).toString('base64url')}`;
  return {
    token,
    tokenHash: hashOpaqueToken(token),
    expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS).toISOString(),
  };
}

function buildPublicUserDTO(user) {
  return {
    id: user.id,
    email: user.email,
    fullName: user.full_name || user.fullName,
    nationalId: user.national_id || user.nationalId || null,
    preferredLocale: user.preferred_locale || user.preferredLocale || 'es',
    isPlatformSuperAdmin: Boolean(user.is_platform_super_admin ?? user.isPlatformSuperAdmin),
    isVerifiedTrainer: Boolean(user.is_verified_trainer ?? user.isVerifiedTrainer),
  };
}

function buildWorkspaceDTO(row) {
  return {
    tenantId: row.tenant_id || row.tenantId,
    slug: row.slug,
    name: row.tenant_name || row.name,
    tenantType: row.tenant_type || row.tenantType,
    tenantStatus: row.tenant_status || row.status || 'active',
    role: row.role,
    branchId: row.active_branch_id || row.default_branch_id || row.branchId || null,
    currency: row.currency || 'CRC',
  };
}

function buildWhatsappShareText({ fullName, tenantName, activationUrl }) {
  const greeting = fullName ? `Hola ${fullName}, ` : 'Hola, ';
  return `${greeting}activa tu acceso a la PWA de ${tenantName} (powered by SEM) con este enlace personal válido por 48 horas: ${activationUrl}`;
}

const { createPgAuthRepository } = require('../models/authModel');

function createAuthService({
  repo = createPgAuthRepository(),
  emailService = defaultEmailService,
  kioskPinLimiter = createFailedAttemptLimiter({ maxFailures: 5, lockoutMs: 15 * 60 * 1000 }),
  config = env,
  bcryptRounds = DEFAULT_BCRYPT_ROUNDS,
} = {}) {
  async function issueSessionTokens({ user, activeWorkspace, ipAddress, userAgent, existingFamilyId = null }) {
    const isSuperAdmin = Boolean(user.is_platform_super_admin) && !activeWorkspace;
    const role = isSuperAdmin
      ? 'platform_super_admin'
      : activeWorkspace?.role || (user.is_platform_super_admin ? 'platform_super_admin' : null);

    const { token: accessToken, expiresIn } = signAccessToken(
      {
        sub: user.id,
        email: user.email,
        activeTenantId: activeWorkspace ? activeWorkspace.tenantId : null,
        activeBranchId: activeWorkspace ? activeWorkspace.branchId : null,
        role,
        workspaceType: activeWorkspace ? activeWorkspace.tenantType : isSuperAdmin ? 'platform' : null,
        scope: 'user',
        tokenVersion: Number(user.token_version ?? 1),
        isSuperAdmin: Boolean(user.is_platform_super_admin) && role === 'platform_super_admin',
      },
      { config }
    );

    const familyId = existingFamilyId || crypto.randomUUID();
    const refresh = generateOpaqueRefreshToken();
    const storedRefresh = await repo.insertRefreshToken({
      userId: user.id,
      activeTenantId: activeWorkspace ? activeWorkspace.tenantId : null,
      tokenHash: refresh.tokenHash,
      familyId,
      userAgent,
      ipAddress,
      expiresAt: refresh.expiresAt,
    });

    return {
      accessToken,
      expiresIn,
      refreshToken: refresh.token,
      refreshTokenId: storedRefresh.id,
      familyId,
    };
  }

  async function login({ email, identifier, password, ipAddress, userAgent }) {
    const loginEmail = String(email || identifier || '').trim().toLowerCase();
    const user = await repo.findUserByEmail(loginEmail);

    if (!user || !user.is_active) {
      throw new ErrorAplicacion({
        statusCode: 401,
        codigo: ERROR_CODES.NO_AUTENTICADO,
        mensaje: 'Credenciales inválidas.',
      });
    }

    const passwordMatches = await bcrypt.compare(password, user.password_hash);
    if (!passwordMatches) {
      throw new ErrorAplicacion({
        statusCode: 401,
        codigo: ERROR_CODES.NO_AUTENTICADO,
        mensaje: 'Credenciales inválidas.',
      });
    }

    const rawWorkspaces = await repo.listUserWorkspaces(user.id);
    const activeWorkspaces = rawWorkspaces
      .filter((w) => (w.tenant_status || w.status) === 'active')
      .map(buildWorkspaceDTO);

    const activeWorkspace = user.is_platform_super_admin
      ? null
      : activeWorkspaces[0] || null;

    if (!user.is_platform_super_admin && !activeWorkspace) {
      const hasSuspended = rawWorkspaces.some((w) => (w.tenant_status || w.status) === 'suspended');
      if (hasSuspended) {
        throw new ErrorAplicacion({
          statusCode: 403,
          codigo: ERROR_CODES.TENANT_SUSPENDIDO,
          mensaje: 'Tu espacio de trabajo se encuentra suspendido temporalmente.',
        });
      }
    }

    if (repo.updateLastLogin) {
      await repo.updateLastLogin(user.id);
    }

    const session = await issueSessionTokens({
      user,
      activeWorkspace,
      ipAddress,
      userAgent,
    });

    return {
      user: buildPublicUserDTO(user),
      workspaces: activeWorkspaces,
      activeWorkspace,
      requiresWorkspaceSelection: activeWorkspaces.length > 1,
      accessToken: session.accessToken,
      expiresIn: session.expiresIn,
      refreshToken: session.refreshToken,
    };
  }

  async function refresh({ refreshToken, ipAddress, userAgent }) {
    if (!refreshToken || typeof refreshToken !== 'string') {
      throw new ErrorAplicacion({
        statusCode: 401,
        codigo: ERROR_CODES.NO_AUTENTICADO,
        mensaje: 'Refresh token ausente.',
      });
    }

    const tokenHash = hashOpaqueToken(refreshToken);
    const stored = await repo.findRefreshTokenByHash(tokenHash);
    if (!stored) {
      throw new ErrorAplicacion({
        statusCode: 401,
        codigo: ERROR_CODES.NO_AUTENTICADO,
        mensaje: 'Refresh token inválido.',
      });
    }

    // Detección de reutilización: revoca toda la familia, salvo una carrera legítima
    // (p. ej. dos pestañas renovando a la vez) dentro de una ventana de gracia corta.
    if (stored.revoked_at || stored.replaced_by_token_id) {
      const revokedAtMs = stored.revoked_at ? new Date(stored.revoked_at).getTime() : 0;
      if (revokedAtMs && Date.now() - revokedAtMs <= REFRESH_REUSE_GRACE_MS) {
        throw new ErrorAplicacion({
          statusCode: 401,
          codigo: ERROR_CODES.NO_AUTENTICADO,
          mensaje: 'El refresh token ya fue rotado por una solicitud concurrente.',
        });
      }
      await repo.revokeRefreshFamily(stored.family_id);
      throw new ErrorAplicacion({
        statusCode: 401,
        codigo: ERROR_CODES.NO_AUTENTICADO,
        mensaje: 'Se detectó reutilización de sesión. Toda la familia de tokens fue revocada.',
      });
    }

    if (new Date(stored.expires_at).getTime() <= Date.now()) {
      throw new ErrorAplicacion({
        statusCode: 401,
        codigo: ERROR_CODES.TOKEN_EXPIRADO,
        mensaje: 'El refresh token ha expirado.',
      });
    }

    const user = await repo.findUserById(stored.user_id);
    if (!user || !user.is_active) {
      await repo.revokeRefreshFamily(stored.family_id);
      throw new ErrorAplicacion({
        statusCode: 401,
        codigo: ERROR_CODES.NO_AUTENTICADO,
        mensaje: 'Usuario inactivo o inexistente.',
      });
    }

    // Reclamo atómico: solo una solicitud concurrente puede rotar este token.
    const claimed = await repo.claimRefreshTokenForRotation(stored.id);
    if (!claimed) {
      throw new ErrorAplicacion({
        statusCode: 401,
        codigo: ERROR_CODES.NO_AUTENTICADO,
        mensaje: 'El refresh token ya fue rotado por una solicitud concurrente.',
      });
    }

    const rawWorkspaces = await repo.listUserWorkspaces(user.id);
    const activeWorkspaces = rawWorkspaces
      .filter((w) => (w.tenant_status || w.status) === 'active')
      .map(buildWorkspaceDTO);

    const activeWorkspace = stored.active_tenant_id
      ? activeWorkspaces.find((w) => w.tenantId === stored.active_tenant_id) || activeWorkspaces[0] || null
      : user.is_platform_super_admin
        ? null
        : activeWorkspaces[0] || null;

    const session = await issueSessionTokens({
      user,
      activeWorkspace,
      ipAddress,
      userAgent,
      existingFamilyId: stored.family_id,
    });

    await repo.rotateRefreshToken({
      oldTokenId: stored.id,
      newTokenId: session.refreshTokenId,
    });

    return {
      accessToken: session.accessToken,
      expiresIn: session.expiresIn,
      refreshToken: session.refreshToken,
      familyId: stored.family_id,
    };
  }

  async function logout({ refreshToken, auth, allDevices = false }) {
    if (allDevices && auth?.userId) {
      await repo.revokeAllUserRefreshTokens(auth.userId);
      if (typeof repo.bumpUserTokenVersion === 'function') {
        await repo.bumpUserTokenVersion(auth.userId);
      }
    }
    if (refreshToken) {
      const stored = await repo.findRefreshTokenByHash(hashOpaqueToken(refreshToken));
      if (stored) {
        await repo.revokeRefreshFamily(stored.family_id);
      }
    }
    if (auth?.jti) {
      if (auth.scope === KIOSK_SCOPE) {
        revokeKioskJti(auth.jti);
      } else {
        revokeAccessJti(auth.jti);
      }
      if (typeof repo.insertRevokedToken === 'function') {
        const ttlSec = auth.scope === KIOSK_SCOPE ? KIOSK_TOKEN_TTL_SECONDS : ACCESS_TOKEN_TTL_SECONDS;
        await repo.insertRevokedToken({
          jti: auth.jti,
          scope: auth.scope === KIOSK_SCOPE ? KIOSK_SCOPE : 'user',
          userId: auth.scope === KIOSK_SCOPE ? null : auth.userId || null,
          tenantId: auth.tenantId || null,
          expiresAt: new Date(Date.now() + ttlSec * 1000).toISOString(),
        });
      }
    }
    return { loggedOut: true };
  }

  async function getMe({ auth }) {
    if (auth.scope === KIOSK_SCOPE) {
      return {
        user: null,
        kiosk: {
          branchId: auth.branchId,
          tenantId: auth.tenantId,
          role: KIOSK_ROLE,
          scope: KIOSK_SCOPE,
        },
        workspaces: [],
        activeWorkspace: null,
      };
    }

    const user = await repo.findUserById(auth.userId);
    if (!user) {
      throw new ErrorAplicacion({
        statusCode: 401,
        codigo: ERROR_CODES.NO_AUTENTICADO,
        mensaje: 'Sesión inválida.',
      });
    }

    const rawWorkspaces = await repo.listUserWorkspaces(user.id);
    const workspaces = rawWorkspaces
      .filter((w) => (w.tenant_status || w.status) === 'active')
      .map(buildWorkspaceDTO);

    const activeWorkspace = workspaces.find((w) => w.tenantId === auth.tenantId) || null;

    return {
      user: buildPublicUserDTO(user),
      activeWorkspace,
      workspaces,
    };
  }

  async function switchWorkspace({ auth, tenantId, branchId }) {
    if (auth.scope === KIOSK_SCOPE) {
      throw new ErrorAplicacion({
        statusCode: 403,
        codigo: ERROR_CODES.SIN_PERMISO,
        mensaje: 'El Modo Recepción no puede cambiar de espacio de trabajo.',
      });
    }

    const user = await repo.findUserById(auth.userId);
    if (!user) {
      throw new ErrorAplicacion({
        statusCode: 401,
        codigo: ERROR_CODES.NO_AUTENTICADO,
        mensaje: 'Usuario no encontrado.',
      });
    }

    const rawWorkspaces = await repo.listUserWorkspaces(auth.userId);
    const target = rawWorkspaces.find((w) => (w.tenant_id || w.tenantId) === tenantId);

    if (!target) {
      throw new ErrorAplicacion({
        statusCode: 403,
        codigo: ERROR_CODES.SIN_PERMISO,
        mensaje: 'No tienes membresía activa en el espacio de trabajo solicitado.',
      });
    }

    if ((target.tenant_status || target.status) === 'suspended') {
      throw new ErrorAplicacion({
        statusCode: 403,
        codigo: ERROR_CODES.TENANT_SUSPENDIDO,
        mensaje: 'El espacio de trabajo destino está suspendido.',
      });
    }

    const resolvedBranchId = branchId || target.active_branch_id || target.default_branch_id || null;
    const activeWorkspace = {
      ...buildWorkspaceDTO(target),
      branchId: resolvedBranchId,
    };

    const { token: accessToken, expiresIn } = signAccessToken(
      {
        sub: user.id,
        email: user.email,
        activeTenantId: activeWorkspace.tenantId,
        activeBranchId: activeWorkspace.branchId,
        role: activeWorkspace.role,
        workspaceType: activeWorkspace.tenantType,
        scope: 'user',
        isSuperAdmin: false,
      },
      { config }
    );

    return {
      activeWorkspace,
      accessToken,
      expiresIn,
      theme: {
        brandTokens: target.brand_tokens_json || {},
        svgColorMatrix: target.svg_color_matrix || null,
        themeMode: target.brand_theme_mode || 'light',
        logoStoragePath: target.logo_storage_path || null,
      },
    };
  }

  async function createInvite({ auth, targetUserId, targetEmail, fullName, targetRole, branchId }) {
    const inviteToken = qrTokens.generatePwaInviteToken();
    const tenantId = auth.tenantId;

    const { invite, tenant } = await repo.createInviteToken(getTenantDbContext(auth), {
      tenantId,
      branchId: branchId || auth.branchId || null,
      targetUserId,
      createdByUserId: auth.userId,
      targetEmail: targetEmail || null,
      targetRole,
      tokenHash: inviteToken.tokenHash,
      expiresAt: inviteToken.expiresAt,
    });

    const baseFrontend = (config.FRONTEND_ORIGINS && config.FRONTEND_ORIGINS[0]) || 'http://localhost:5173';
    const activationUrl = `${baseFrontend.replace(/\/$/, '')}/activar/${inviteToken.token}`;
    const whatsappShareText = buildWhatsappShareText({
      fullName,
      tenantName: tenant.name,
      activationUrl,
    });

    const emailDispatch = await emailService.sendPwaInviteEmail({
      to: targetEmail,
      fullName,
      tenantName: tenant.name,
      activationUrl,
      expiresAt: inviteToken.expiresAt,
    });

    return {
      inviteId: invite.id,
      tokenType: inviteToken.tokenType,
      token: inviteToken.token,
      activationUrl,
      whatsappShareText,
      expiresAt: inviteToken.expiresAt,
      ttlHours: 48,
      emailDispatch,
    };
  }

  async function getInviteDetails({ token }) {
    const formatCheck = qrTokens.verifyPwaInviteTokenFormat(token);
    if (!formatCheck.valid) {
      throw new ErrorAplicacion({
        statusCode: 422,
        codigo:
          formatCheck.code === qrTokens.QR_ERROR_CODES.QR_TYPE_MISMATCH
            ? qrTokens.QR_ERROR_CODES.QR_TYPE_MISMATCH
            : ERROR_CODES.QR_EXPIRADO_O_INVALIDO,
        mensaje: formatCheck.reason,
      });
    }

    const invite = await repo.findInviteByHash(formatCheck.tokenHash);
    if (!invite) {
      throw new ErrorAplicacion({
        statusCode: 404,
        codigo: ERROR_CODES.NO_ENCONTRADO,
        mensaje: 'Invitación de acceso a la PWA no encontrada.',
      });
    }

    if (invite.consumed_at) {
      throw new ErrorAplicacion({
        statusCode: 409,
        codigo: ERROR_CODES.CONFLICTO_ESTADO,
        mensaje: 'Este enlace de activación ya fue utilizado.',
      });
    }

    if (new Date(invite.expires_at).getTime() <= Date.now()) {
      throw new ErrorAplicacion({
        statusCode: 422,
        codigo: ERROR_CODES.QR_EXPIRADO_O_INVALIDO,
        mensaje: 'El QR de Acceso a la PWA ha expirado (TTL 48 h).',
      });
    }

    return {
      tenantName: invite.tenant_name || 'SEM',
      tenantSlug: invite.tenant_slug || null,
      targetRole: invite.target_role,
      expiresAt: invite.expires_at,
      existingAccountMerge: false,
    };
  }

  async function activateInvite({
    token,
    password,
    fullName,
    acceptTerms = false,
    acceptPrivacy = false,
    ipAddress,
    userAgent,
  }) {
    const formatCheck = qrTokens.verifyPwaInviteTokenFormat(token);
    if (!formatCheck.valid) {
      throw new ErrorAplicacion({
        statusCode: 422,
        codigo:
          formatCheck.code === qrTokens.QR_ERROR_CODES.QR_TYPE_MISMATCH
            ? qrTokens.QR_ERROR_CODES.QR_TYPE_MISMATCH
            : ERROR_CODES.QR_EXPIRADO_O_INVALIDO,
        mensaje: formatCheck.reason,
      });
    }

    const invite = await repo.findInviteByHash(formatCheck.tokenHash);
    if (!invite) {
      throw new ErrorAplicacion({
        statusCode: 404,
        codigo: ERROR_CODES.NO_ENCONTRADO,
        mensaje: 'Invitación de acceso a la PWA no encontrada.',
      });
    }

    if (invite.consumed_at) {
      throw new ErrorAplicacion({
        statusCode: 409,
        codigo: ERROR_CODES.CONFLICTO_ESTADO,
        mensaje: 'Este enlace de activación ya fue utilizado.',
      });
    }

    if (new Date(invite.expires_at).getTime() <= Date.now()) {
      throw new ErrorAplicacion({
        statusCode: 422,
        codigo: ERROR_CODES.QR_EXPIRADO_O_INVALIDO,
        mensaje: 'El QR de Acceso a la PWA ha expirado (TTL 48 h).',
      });
    }

    const passwordHash = await bcrypt.hash(password, bcryptRounds);
    const activatedUser = await repo.consumeInviteAndActivateUser({
      inviteId: invite.id,
      userId: invite.target_user_id,
      tenantId: invite.tenant_id,
      targetRole: invite.target_role,
      branchId: invite.branch_id,
      passwordHash,
      fullName,
    });

    if (!activatedUser) {
      throw new ErrorAplicacion({
        statusCode: 409,
        codigo: ERROR_CODES.CONFLICTO_ESTADO,
        mensaje: 'El token de invitación ya fue consumido o expiró.',
      });
    }

    if (typeof repo.recordLegalAcceptance === 'function' && (acceptTerms || acceptPrivacy)) {
      if (acceptTerms) {
        await repo.recordLegalAcceptance({
          userId: activatedUser.id,
          tenantId: invite.tenant_id,
          documentType: 'terms_of_service',
          documentVersion: '1.0',
          ipAddress,
          userAgent,
        });
      }
      if (acceptPrivacy || acceptTerms) {
        await repo.recordLegalAcceptance({
          userId: activatedUser.id,
          tenantId: invite.tenant_id,
          documentType: 'privacy_policy',
          documentVersion: '1.0',
          ipAddress,
          userAgent,
        });
      }
    }

    const rawWorkspaces = await repo.listUserWorkspaces(activatedUser.id);
    const workspaces = rawWorkspaces
      .filter((w) => (w.tenant_status || w.status) === 'active')
      .map(buildWorkspaceDTO);
    const activeWorkspace =
      workspaces.find((w) => w.tenantId === invite.tenant_id) || workspaces[0] || null;

    const session = await issueSessionTokens({
      user: activatedUser,
      activeWorkspace,
      ipAddress,
      userAgent,
    });

    return {
      activated: true,
      user: buildPublicUserDTO(activatedUser),
      activeWorkspace,
      workspaces,
      accessToken: session.accessToken,
      expiresIn: session.expiresIn,
      refreshToken: session.refreshToken,
    };
  }

  async function unlockKiosk({ branchId, pin, auth = null, ipAddress }) {
    let resolvedBranchId = branchId || null;
    let branch = null;

    if (!resolvedBranchId) {
      const canResolveFromSession =
        auth &&
        auth.tenantId &&
        auth.scope !== KIOSK_SCOPE &&
        ['company_admin', 'branch_manager', 'trainer', 'receptionist'].includes(auth.role);

      if (!canResolveFromSession) {
        throw new ErrorAplicacion({
          statusCode: 400,
          codigo: 'VALIDACION_ERROR',
          mensaje: 'branchId es obligatorio cuando no hay una sesión activa.',
        });
      }

      if (typeof repo.findPrimaryBranchForKiosk === 'function') {
        branch = await repo.findPrimaryBranchForKiosk(auth.tenantId, auth.branchId || null);
      } else if (auth.branchId) {
        branch = await repo.findBranchForKiosk(auth.branchId);
      }

      if (!branch) {
        throw new ErrorAplicacion({
          statusCode: 404,
          codigo: ERROR_CODES.NO_ENCONTRADO,
          mensaje: 'No se encontró una sede activa para desbloquear el kiosco.',
        });
      }
      resolvedBranchId = branch.id;
    }

    const looksLikeUuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        String(resolvedBranchId || '')
      );

    if (resolvedBranchId && !looksLikeUuid) {
      if (typeof repo.findBranchForKioskByRef === 'function') {
        branch = await repo.findBranchForKioskByRef(resolvedBranchId);
      }
      if (!branch) {
        throw new ErrorAplicacion({
          statusCode: 404,
          codigo: ERROR_CODES.NO_ENCONTRADO,
          mensaje: `No se encontró ninguna sede con el código o slug "${resolvedBranchId}".`,
        });
      }
      resolvedBranchId = branch.id;
    }

    const limiterKey = `kiosk:${resolvedBranchId}:${ipAddress || 'unknown'}`;
    kioskPinLimiter.assertNotBlocked(limiterKey);

    if (!branch) {
      branch = await repo.findBranchForKiosk(resolvedBranchId);
    }

    if (!branch || !branch.is_active || !branch.kiosk_pin_hash) {
      kioskPinLimiter.recordFailure(limiterKey);
      throw new ErrorAplicacion({
        statusCode: 401,
        codigo: ERROR_CODES.PIN_INVALIDO,
        mensaje: 'PIN de recepción inválido.',
      });
    }

    if (auth?.tenantId && !auth.isSuperAdmin && branch.tenant_id !== auth.tenantId) {
      throw new ErrorAplicacion({
        statusCode: 403,
        codigo: ERROR_CODES.SIN_PERMISO,
        mensaje: 'La sede indicada no pertenece a tu espacio de trabajo activo.',
      });
    }

    if (branch.tenant_status === 'suspended') {
      throw new ErrorAplicacion({
        statusCode: 403,
        codigo: ERROR_CODES.TENANT_SUSPENDIDO,
        mensaje: 'El gimnasio está suspendido temporalmente.',
      });
    }

    const validPin = await bcrypt.compare(String(pin), branch.kiosk_pin_hash);
    if (!validPin) {
      kioskPinLimiter.recordFailure(limiterKey);
      throw new ErrorAplicacion({
        statusCode: 401,
        codigo: ERROR_CODES.PIN_INVALIDO,
        mensaje: 'PIN de recepción inválido.',
      });
    }

    kioskPinLimiter.resetKey(limiterKey);
    const kiosk = signKioskToken(
      {
        tenantId: branch.tenant_id,
        branchId: branch.id,
        branchName: branch.name,
      },
      { config }
    );

    return {
      kioskToken: kiosk.token,
      scope: KIOSK_SCOPE,
      role: KIOSK_ROLE,
      tenantId: branch.tenant_id,
      branchId: branch.id,
      branchName: branch.name,
      expiresIn: kiosk.expiresIn,
      kiosk: {
        branchId: branch.id,
        tenantId: branch.tenant_id,
        branchName: branch.name,
        role: KIOSK_ROLE,
        scope: KIOSK_SCOPE,
      },
    };
  }

  async function lockKiosk({ auth }) {
    revokeKioskJti(auth.jti);
    if (auth?.jti && typeof repo.insertRevokedToken === 'function') {
      await repo.insertRevokedToken({
        jti: auth.jti,
        scope: KIOSK_SCOPE,
        userId: null,
        tenantId: auth.tenantId || null,
        expiresAt: new Date(Date.now() + KIOSK_TOKEN_TTL_SECONDS * 1000).toISOString(),
      });
    }
    return {
      locked: true,
      branchId: auth.branchId,
    };
  }

  async function requestPasswordReset({ email, ipAddress, userAgent }) {
    const normalized = String(email || '').trim().toLowerCase();
    const user = await repo.findUserByEmail(normalized);

    // Respuesta neutra: jamás revelar si un correo existe en el sistema.
    if (!user || !user.is_active) {
      return {
        requested: true,
        mensaje: 'Si el correo está registrado, recibirás instrucciones para restablecer tu contraseña.',
      };
    }

    const rawToken = `sem_pr_${crypto.randomBytes(32).toString('base64url')}`;
    const tokenHash = hashOpaqueToken(rawToken);
    const expiresMinutes = 30;
    const expiresAt = new Date(Date.now() + expiresMinutes * 60 * 1000).toISOString();

    if (typeof repo.insertPasswordResetToken === 'function') {
      await repo.insertPasswordResetToken({
        userId: user.id,
        tokenHash,
        expiresAt,
        ipAddress,
        userAgent,
      });
    }

    const baseFrontend = (config.FRONTEND_ORIGINS && config.FRONTEND_ORIGINS[0]) || 'http://localhost:5173';
    const resetUrl = `${baseFrontend.replace(/\/$/, '')}/restablecer-contrasena/${rawToken}`;

    await emailService.sendPasswordResetEmail({
      to: user.email,
      fullName: user.full_name,
      resetUrl,
      expiresMinutes,
      locale: user.preferred_locale || 'es',
    });

    return {
      requested: true,
      mensaje: 'Si el correo está registrado, recibirás instrucciones para restablecer tu contraseña.',
    };
  }

  async function resetPassword({ token, newPassword }) {
    const tokenHash = hashOpaqueToken(token);
    const newPasswordHash = await bcrypt.hash(newPassword, bcryptRounds);

    if (typeof repo.consumePasswordResetToken !== 'function') {
      throw new ErrorAplicacion({
        statusCode: 500,
        codigo: ERROR_CODES.ERROR_INTERNO,
        mensaje: 'Repositorio de recuperación no disponible.',
      });
    }

    const consumed = await repo.consumePasswordResetToken({ tokenHash, newPasswordHash });
    if (!consumed) {
      throw new ErrorAplicacion({
        statusCode: 422,
        codigo: ERROR_CODES.TOKEN_EXPIRADO,
        mensaje: 'El enlace de recuperación es inválido o ha expirado.',
      });
    }

    return { reset: true };
  }

  async function deleteAccount({ auth, password, reason }) {
    if (!auth?.userId || auth.scope === KIOSK_SCOPE) {
      throw new ErrorAplicacion({
        statusCode: 403,
        codigo: ERROR_CODES.SIN_PERMISO,
        mensaje: 'Solo un usuario autenticado puede solicitar la baja de su cuenta.',
      });
    }

    const user = await repo.findUserById(auth.userId);
    if (!user || !user.is_active) {
      throw new ErrorAplicacion({
        statusCode: 404,
        codigo: ERROR_CODES.NO_ENCONTRADO,
        mensaje: 'Cuenta no encontrada o ya dada de baja.',
      });
    }

    const passwordMatches = await bcrypt.compare(String(password || ''), user.password_hash);
    if (!passwordMatches) {
      throw new ErrorAplicacion({
        statusCode: 401,
        codigo: ERROR_CODES.NO_AUTENTICADO,
        mensaje: 'Contraseña incorrecta. Confirma tu identidad para proceder con la baja.',
      });
    }

    const legalRetentionNote =
      'Se conservan únicamente los registros de pagos emitidos (memberships_payments) sin datos personales identificativos por obligación contable y tributaria vigente en Costa Rica (Ley N.° 8968 y Código de Normas y Procedimientos Tributarios).';

    const emailHash = hashOpaqueToken(user.email);
    const record =
      typeof repo.anonymizeAndDeleteAccount === 'function'
        ? await repo.anonymizeAndDeleteAccount({
            userId: user.id,
            tenantId: auth.tenantId || null,
            emailHash,
            reason: reason || null,
            legalRetentionNote,
          })
        : {
            id: crypto.randomUUID(),
            status: 'completed',
            legal_retention_note: legalRetentionNote,
            processed_at: new Date().toISOString(),
          };

    if (auth.jti) {
      revokeAccessJti(auth.jti);
      if (typeof repo.insertRevokedToken === 'function') {
        await repo.insertRevokedToken({
          jti: auth.jti,
          scope: 'user',
          userId: user.id,
          tenantId: auth.tenantId || null,
          expiresAt: new Date(Date.now() + ACCESS_TOKEN_TTL_SECONDS * 1000).toISOString(),
        });
      }
    }

    const emailDispatch = await emailService.sendAccountDeletionEmail({
      to: user.email,
      fullName: user.full_name,
      legalRetentionNote,
      locale: user.preferred_locale || 'es',
    });

    return {
      deleted: true,
      requestId: record.id,
      status: record.status || 'completed',
      legalRetentionNote,
      emailDispatch,
    };
  }

  async function updatePreferences({ auth, preferredLocale }) {
    if (!auth?.userId || auth.scope === KIOSK_SCOPE) {
      throw new ErrorAplicacion({
        statusCode: 403,
        codigo: ERROR_CODES.SIN_PERMISO,
        mensaje: 'No permitido para sesiones de kiosco.',
      });
    }
    if (typeof repo.updateUserPreferences !== 'function') {
      return { preferredLocale: preferredLocale || 'es' };
    }
    const updated = await repo.updateUserPreferences(auth.userId, { preferredLocale });
    return {
      preferredLocale: updated?.preferred_locale || preferredLocale || 'es',
    };
  }

  return {
    login,
    refresh,
    logout,
    getMe,
    switchWorkspace,
    createInvite,
    getInviteDetails,
    activateInvite,
    unlockKiosk,
    lockKiosk,
    requestPasswordReset,
    resetPassword,
    deleteAccount,
    updatePreferences,
    kioskPinLimiter,
  };
}

const defaultAuthService = createAuthService();

module.exports = {
  hashOpaqueToken,
  createPgAuthRepository,
  createAuthService,
  defaultAuthService,
};
