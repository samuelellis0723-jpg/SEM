const { env } = require('../config/env');
const { defaultAuthService } = require('../services/authService');

const REFRESH_COOKIE_NAME = 'sem_refresh';
const ACCESS_COOKIE_NAME = 'sem_access';

function isProductionConfig(config = env) {
  return Boolean(config?.IS_PRODUCTION || config?.NODE_ENV === 'production');
}

function setAuthCookies(res, { accessToken, refreshToken, accessMaxAgeMs = 15 * 60 * 1000, config = env }) {
  const cookieBase = {
    httpOnly: true,
    secure: isProductionConfig(config),
    sameSite: 'lax',
    path: '/',
  };

  if (accessToken) {
    res.cookie(ACCESS_COOKIE_NAME, accessToken, {
      ...cookieBase,
      maxAge: accessMaxAgeMs,
    });
  }

  if (refreshToken) {
    res.cookie(REFRESH_COOKIE_NAME, refreshToken, {
      ...cookieBase,
      maxAge: 30 * 24 * 60 * 60 * 1000,
    });
  }
}

function clearAuthCookies(res, config = env) {
  const cookieBase = {
    httpOnly: true,
    secure: isProductionConfig(config),
    sameSite: 'lax',
    path: '/',
  };
  res.clearCookie(ACCESS_COOKIE_NAME, cookieBase);
  res.clearCookie(REFRESH_COOKIE_NAME, cookieBase);
}

function createAuthController(authService = defaultAuthService, config = env) {
  return {
    async login(req, res, next) {
      try {
        const result = await authService.login({
          email: req.body.email,
          identifier: req.body.identifier,
          password: req.body.password,
          ipAddress: req.ip,
          userAgent: req.get('user-agent'),
        });

        setAuthCookies(res, {
          accessToken: result.accessToken,
          refreshToken: result.refreshToken,
          config,
        });

        const { refreshToken: _omitRt, ...publicPayload } = result;
        res.status(200).json({ dato: publicPayload });
      } catch (err) {
        next(err);
      }
    },

    async refresh(req, res, next) {
      try {
        const incomingRefresh = req.cookies?.[REFRESH_COOKIE_NAME] || req.body?.refreshToken;
        const result = await authService.refresh({
          refreshToken: incomingRefresh,
          ipAddress: req.ip,
          userAgent: req.get('user-agent'),
        });

        setAuthCookies(res, {
          accessToken: result.accessToken,
          refreshToken: result.refreshToken,
          config,
        });

        res.status(200).json({
          dato: {
            accessToken: result.accessToken,
            expiresIn: result.expiresIn,
            familyId: result.familyId,
          },
        });
      } catch (err) {
        next(err);
      }
    },

    async logout(req, res, next) {
      try {
        const incomingRefresh = req.cookies?.[REFRESH_COOKIE_NAME] || req.body?.refreshToken;
        await authService.logout({
          refreshToken: incomingRefresh,
          auth: req.auth,
          allDevices: Boolean(req.body?.allDevices),
        });
        clearAuthCookies(res, config);
        res.status(204).send();
      } catch (err) {
        next(err);
      }
    },

    async me(req, res, next) {
      try {
        const result = await authService.getMe({ auth: req.auth });
        res.status(200).json({ dato: result });
      } catch (err) {
        next(err);
      }
    },

    async switchWorkspace(req, res, next) {
      try {
        const result = await authService.switchWorkspace({
          auth: req.auth,
          tenantId: req.body.tenantId,
          branchId: req.body.branchId,
        });

        setAuthCookies(res, { accessToken: result.accessToken, config });
        res.status(200).json({ dato: result });
      } catch (err) {
        next(err);
      }
    },

    async createInvite(req, res, next) {
      try {
        const result = await authService.createInvite({
          auth: req.auth,
          targetUserId: req.body.targetUserId,
          targetEmail: req.body.targetEmail,
          fullName: req.body.fullName,
          targetRole: req.body.targetRole,
          branchId: req.body.branchId,
        });
        res.status(201).json({ dato: result });
      } catch (err) {
        next(err);
      }
    },

    async getInvite(req, res, next) {
      try {
        const result = await authService.getInviteDetails({ token: req.params.token });
        res.status(200).json({ dato: result });
      } catch (err) {
        next(err);
      }
    },

    async activateInvite(req, res, next) {
      try {
        const result = await authService.activateInvite({
          token: req.params.token,
          password: req.body.password,
          fullName: req.body.fullName,
          acceptTerms: Boolean(req.body.acceptTerms),
          acceptPrivacy: Boolean(req.body.acceptPrivacy ?? req.body.acceptTerms),
          ipAddress: req.ip,
          userAgent: req.get('user-agent'),
        });

        setAuthCookies(res, {
          accessToken: result.accessToken,
          refreshToken: result.refreshToken,
          config,
        });

        const { refreshToken: _omitRt, ...publicPayload } = result;
        res.status(200).json({ dato: publicPayload });
      } catch (err) {
        next(err);
      }
    },

    async unlockKiosk(req, res, next) {
      try {
        const result = await authService.unlockKiosk({
          branchId: req.body.branchId,
          pin: req.body.pin,
          auth: req.auth || null,
          ipAddress: req.ip,
        });

        setAuthCookies(res, {
          accessToken: result.kioskToken,
          accessMaxAgeMs: (result.expiresIn || 8 * 60 * 60) * 1000,
          config,
        });

        res.status(200).json({ dato: result });
      } catch (err) {
        next(err);
      }
    },

    async lockKiosk(req, res, next) {
      try {
        const result = await authService.lockKiosk({ auth: req.auth });
        clearAuthCookies(res, config);
        res.status(200).json({ dato: result });
      } catch (err) {
        next(err);
      }
    },

    async forgotPassword(req, res, next) {
      try {
        const result = await authService.requestPasswordReset({
          email: req.body.email,
          ipAddress: req.ip,
          userAgent: req.get('user-agent'),
        });
        res.status(200).json({ dato: result });
      } catch (err) {
        next(err);
      }
    },

    async resetPassword(req, res, next) {
      try {
        const result = await authService.resetPassword({
          token: req.body.token,
          newPassword: req.body.newPassword,
        });
        res.status(200).json({ dato: result });
      } catch (err) {
        next(err);
      }
    },

    async deleteAccount(req, res, next) {
      try {
        const result = await authService.deleteAccount({
          auth: req.auth,
          password: req.body.password,
          reason: req.body.reason,
        });
        clearAuthCookies(res, config);
        res.status(200).json({ dato: result });
      } catch (err) {
        next(err);
      }
    },

    async updatePreferences(req, res, next) {
      try {
        const result = await authService.updatePreferences({
          auth: req.auth,
          preferredLocale: req.body.preferredLocale || req.body.locale,
        });
        res.status(200).json({ dato: result });
      } catch (err) {
        next(err);
      }
    },
  };
}

module.exports = {
  REFRESH_COOKIE_NAME,
  ACCESS_COOKIE_NAME,
  createAuthController,
};
