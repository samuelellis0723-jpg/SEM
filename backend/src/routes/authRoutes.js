const { Router } = require('express');
const { z } = require('zod');

const { validate } = require('../middlewares/validate');
const {
  authenticate,
  optionalAuthenticate,
  requireRoles,
  requireKioskScope,
} = require('../middlewares/auth');
const { createRateLimiter } = require('../middlewares/rateLimit');
const { createAuthController } = require('../controllers/authController');

const uuidLike = z
  .string()
  .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, 'UUID inválido');

const loginBodySchema = z
  .object({
    email: z.string().trim().email('Correo electrónico inválido').optional(),
    identifier: z.string().trim().min(3, 'Identificador requerido').optional(),
    password: z.string().min(6, 'La contraseña debe tener al menos 6 caracteres'),
  })
  .refine((data) => Boolean(data.email || data.identifier), {
    message: 'Debe proporcionar email o identifier.',
    path: ['email'],
  });

const refreshBodySchema = z.object({
  refreshToken: z.string().min(10).optional(),
});

const logoutBodySchema = z.object({
  refreshToken: z.string().min(10).optional(),
  allDevices: z.boolean().optional(),
});

const switchWorkspaceSchema = z.object({
  tenantId: uuidLike,
  branchId: uuidLike.optional(),
});

const createInviteSchema = z.object({
  targetUserId: uuidLike,
  targetEmail: z.string().trim().email().optional(),
  fullName: z.string().trim().min(1).max(150).optional(),
  targetRole: z.enum(['company_admin', 'branch_manager', 'receptionist', 'trainer', 'client']),
  branchId: uuidLike.optional(),
});

const activateInviteBodySchema = z.object({
  password: z.string().min(8, 'La contraseña personal debe tener al menos 8 caracteres'),
  fullName: z.string().trim().min(2).max(150).optional(),
  acceptTerms: z.boolean().optional(),
  acceptPrivacy: z.boolean().optional(),
});

const forgotPasswordBodySchema = z.object({
  email: z.string().trim().email('Correo electrónico inválido'),
});

const resetPasswordBodySchema = z.object({
  token: z.string().trim().min(10, 'Token de recuperación inválido'),
  newPassword: z.string().min(8, 'La nueva contraseña debe tener al menos 8 caracteres'),
});

const deleteAccountBodySchema = z.object({
  password: z.string().min(6, 'Debes confirmar tu contraseña actual para dar de baja la cuenta.'),
  reason: z.string().trim().max(500).optional(),
});

const updatePreferencesBodySchema = z.object({
  preferredLocale: z.enum(['es', 'en']).optional(),
  locale: z.enum(['es', 'en']).optional(),
});

const kioskUnlockBodySchema = z.object({
  // Acepta UUID de sede, código de sede (DEMO-NORTE) o slug del gimnasio (sem-flagship).
  branchId: z.string().trim().min(2, 'Indica la sede o el slug del gimnasio.').max(100).optional(),
  pin: z.string().regex(/^\d{4}$/, 'El PIN de recepción debe ser exactamente de 4 dígitos.'),
});

function createAuthRouter({ authService, config, rateLimiters = {} } = {}) {
  const router = Router();
  const controller = createAuthController(authService, config);

  const loginRateLimiter =
    rateLimiters.login ||
    createRateLimiter({
      windowMs: 15 * 60 * 1000,
      maxAttempts: 15,
      keyGenerator: (req) => `login:${req.ip || 'unknown'}`,
    });

  const refreshRateLimiter =
    rateLimiters.refresh ||
    createRateLimiter({
      windowMs: 15 * 60 * 1000,
      maxAttempts: 30,
      keyGenerator: (req) => `refresh:${req.ip || 'unknown'}`,
    });

  const activateRateLimiter =
    rateLimiters.activate ||
    createRateLimiter({
      windowMs: 15 * 60 * 1000,
      maxAttempts: 10,
      keyGenerator: (req) => `activate:${req.ip || 'unknown'}`,
    });

  router.post('/login', loginRateLimiter, validate({ body: loginBodySchema }), controller.login);
  router.post('/refresh', refreshRateLimiter, validate({ body: refreshBodySchema }), controller.refresh);
  router.post('/logout', authenticate, validate({ body: logoutBodySchema }), controller.logout);
  router.get('/me', authenticate, controller.me);
  router.patch(
    '/me/preferences',
    authenticate,
    validate({ body: updatePreferencesBodySchema }),
    controller.updatePreferences
  );
  router.post(
    '/forgot-password',
    activateRateLimiter,
    validate({ body: forgotPasswordBodySchema }),
    controller.forgotPassword
  );
  router.post(
    '/reset-password',
    activateRateLimiter,
    validate({ body: resetPasswordBodySchema }),
    controller.resetPassword
  );
  router.post(
    '/account/delete',
    authenticate,
    validate({ body: deleteAccountBodySchema }),
    controller.deleteAccount
  );
  router.get('/invitations/:token', controller.getInvite);
  router.post(
    '/invitations/:token/activate',
    activateRateLimiter,
    validate({ body: activateInviteBodySchema }),
    controller.activateInvite
  );
  router.post(
    '/switch-workspace',
    authenticate,
    validate({ body: switchWorkspaceSchema }),
    controller.switchWorkspace
  );
  router.post(
    '/invites',
    authenticate,
    requireRoles('company_admin', 'branch_manager', 'trainer', 'platform_super_admin'),
    validate({ body: createInviteSchema }),
    controller.createInvite
  );
  router.post(
    '/activate/:token',
    activateRateLimiter,
    validate({ body: activateInviteBodySchema }),
    controller.activateInvite
  );
  router.post(
    '/kiosk/unlock',
    optionalAuthenticate,
    validate({ body: kioskUnlockBodySchema }),
    controller.unlockKiosk
  );
  router.post('/kiosk/lock', authenticate, requireKioskScope, controller.lockKiosk);

  return router;
}

module.exports = {
  createAuthRouter,
};
