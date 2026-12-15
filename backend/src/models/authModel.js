const { getPool, withTenantTransaction } = require('../db/pool');

function createPgAuthRepository() {
  return {
    async findUserByEmail(email) {
      const pool = getPool();
      const { rows } = await pool.query(
        `SELECT id, email, password_hash, full_name, national_id, preferred_locale,
                is_platform_super_admin, is_verified_trainer, is_active,
                COALESCE(token_version, 1) AS token_version
           FROM public.users
          WHERE email_normalized = lower(trim($1)) AND deleted_at IS NULL
          LIMIT 1`,
        [email]
      );
      return rows[0] || null;
    },

    async findUserById(userId) {
      const pool = getPool();
      const { rows } = await pool.query(
        `SELECT id, email, password_hash, full_name, national_id, preferred_locale,
                is_platform_super_admin, is_verified_trainer, is_active,
                COALESCE(token_version, 1) AS token_version
           FROM public.users
          WHERE id = $1 AND deleted_at IS NULL
          LIMIT 1`,
        [userId]
      );
      return rows[0] || null;
    },

    async listUserWorkspaces(userId) {
      const pool = getPool();
      const { rows } = await pool.query(
        `SELECT m.tenant_id, m.role, m.default_branch_id, m.active_branch_id, m.status AS membership_status,
                t.slug, t.name AS tenant_name, t.tenant_type, t.status AS tenant_status, t.currency,
                t.brand_tokens_json, t.svg_color_matrix, t.brand_theme_mode, t.logo_storage_path
           FROM public.tenant_memberships m
           JOIN public.tenants t ON t.id = m.tenant_id
          WHERE m.user_id = $1
            AND m.status = 'active'
            AND t.deleted_at IS NULL
          ORDER BY m.created_at ASC`,
        [userId]
      );
      return rows;
    },

    async updateLastLogin(userId) {
      const pool = getPool();
      await pool.query(`UPDATE public.users SET last_login_at = now() WHERE id = $1`, [userId]);
    },

    async insertRefreshToken({ userId, activeTenantId, tokenHash, familyId, userAgent, ipAddress, expiresAt }) {
      const pool = getPool();
      const { rows } = await pool.query(
        `INSERT INTO public.auth_refresh_tokens
           (user_id, active_tenant_id, token_hash, family_id, user_agent, ip_address, expires_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING id, user_id, active_tenant_id, family_id, expires_at, revoked_at, replaced_by_token_id`,
        [userId, activeTenantId || null, tokenHash, familyId, userAgent || null, ipAddress || null, expiresAt]
      );
      return rows[0];
    },

    async findRefreshTokenByHash(tokenHash) {
      const pool = getPool();
      const { rows } = await pool.query(
        `SELECT id, user_id, active_tenant_id, family_id, expires_at, revoked_at, replaced_by_token_id
           FROM public.auth_refresh_tokens
          WHERE token_hash = $1
          LIMIT 1`,
        [tokenHash]
      );
      return rows[0] || null;
    },

    /**
     * Reclama de forma atómica un refresh token para rotarlo. Solo un llamador concurrente
     * obtiene `true`; el resto recibe `false` sin que se emita ningún token adicional.
     */
    async claimRefreshTokenForRotation(tokenId) {
      const pool = getPool();
      const { rowCount } = await pool.query(
        `UPDATE public.auth_refresh_tokens
            SET revoked_at = now()
          WHERE id = $1 AND revoked_at IS NULL AND replaced_by_token_id IS NULL`,
        [tokenId]
      );
      return rowCount === 1;
    },

    async rotateRefreshToken({ oldTokenId, newTokenId }) {
      const pool = getPool();
      await pool.query(
        `UPDATE public.auth_refresh_tokens
            SET revoked_at = now(), replaced_by_token_id = $2
          WHERE id = $1`,
        [oldTokenId, newTokenId]
      );
    },

    async revokeRefreshFamily(familyId) {
      const pool = getPool();
      await pool.query(
        `UPDATE public.auth_refresh_tokens
            SET revoked_at = COALESCE(revoked_at, now())
          WHERE family_id = $1`,
        [familyId]
      );
    },

    async revokeAllUserRefreshTokens(userId) {
      const pool = getPool();
      await pool.query(
        `UPDATE public.auth_refresh_tokens
            SET revoked_at = COALESCE(revoked_at, now())
          WHERE user_id = $1`,
        [userId]
      );
    },

    async insertRevokedToken({ jti, scope, userId = null, tenantId = null, expiresAt }) {
      const pool = getPool();
      await pool.query(
        `INSERT INTO public.revoked_tokens (jti, scope, user_id, tenant_id, expires_at)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (jti) DO NOTHING`,
        [jti, scope, userId, tenantId, expiresAt]
      );
    },

    async bumpUserTokenVersion(userId) {
      const pool = getPool();
      await pool.query(
        `UPDATE public.users SET token_version = COALESCE(token_version, 1) + 1 WHERE id = $1`,
        [userId]
      );
    },

    async insertPasswordResetToken({ userId, tokenHash, expiresAt, ipAddress, userAgent }) {
      const pool = getPool();
      const { rows } = await pool.query(
        `INSERT INTO public.password_reset_tokens
           (user_id, token_hash, expires_at, ip_address, user_agent)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id, user_id, expires_at`,
        [userId, tokenHash, expiresAt, ipAddress || null, userAgent || null]
      );
      return rows[0];
    },

    async consumePasswordResetToken({ tokenHash, newPasswordHash }) {
      const pool = getPool();
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const { rows: tokens } = await client.query(
          `UPDATE public.password_reset_tokens
              SET consumed_at = now()
            WHERE token_hash = $1 AND consumed_at IS NULL AND expires_at > now()
            RETURNING id, user_id`,
          [tokenHash]
        );
        if (tokens.length === 0) {
          await client.query('ROLLBACK');
          return null;
        }
        const userId = tokens[0].user_id;
        await client.query(
          `UPDATE public.users
              SET password_hash = $2,
                  token_version = COALESCE(token_version, 1) + 1
            WHERE id = $1 AND deleted_at IS NULL`,
          [userId, newPasswordHash]
        );
        await client.query(
          `UPDATE public.auth_refresh_tokens
              SET revoked_at = COALESCE(revoked_at, now())
            WHERE user_id = $1`,
          [userId]
        );
        await client.query('COMMIT');
        return { userId };
      } catch (err) {
        try {
          await client.query('ROLLBACK');
        } catch {
          // ignore
        }
        throw err;
      } finally {
        client.release();
      }
    },

    async recordLegalAcceptance({ userId, tenantId, documentType, documentVersion = '1.0', ipAddress, userAgent }) {
      const pool = getPool();
      await pool.query(
        `INSERT INTO public.legal_acceptances
           (user_id, tenant_id, document_type, document_version, ip_address, user_agent)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [userId, tenantId || null, documentType, documentVersion, ipAddress || null, userAgent || null]
      );
    },

    async anonymizeAndDeleteAccount({ userId, tenantId, emailHash, reason, legalRetentionNote }) {
      const pool = getPool();
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const anonEmail = `anon_${userId.slice(0, 8)}_${Date.now()}@deleted.sem.local`;
        await client.query(
          `UPDATE public.users
              SET email = $2,
                  full_name = 'Usuario Anonimizado',
                  national_id = NULL,
                  phone = NULL,
                  avatar_storage_path = NULL,
                  is_active = false,
                  token_version = COALESCE(token_version, 1) + 1,
                  deleted_at = now()
            WHERE id = $1`,
          [userId, anonEmail]
        );
        await client.query(
          `UPDATE public.tenant_memberships SET status = 'removed' WHERE user_id = $1`,
          [userId]
        );
        await client.query(
          `UPDATE public.client_profiles
              SET national_id = NULL,
                  biometric_template_ref = NULL,
                  primary_goal = NULL,
                  deleted_at = now()
            WHERE user_id = $1`,
          [userId]
        );
        await client.query(
          `UPDATE public.auth_refresh_tokens
              SET revoked_at = COALESCE(revoked_at, now())
            WHERE user_id = $1`,
          [userId]
        );
        const { rows } = await client.query(
          `INSERT INTO public.data_deletion_requests
             (user_id, tenant_id, email_hash, status, reason, legal_retention_note, notification_sent, processed_at)
           VALUES ($1, $2, $3, 'completed', $4, $5, true, now())
           RETURNING id, status, legal_retention_note, requested_at, processed_at`,
          [userId, tenantId || null, emailHash, reason || null, legalRetentionNote]
        );
        await client.query('COMMIT');
        return rows[0];
      } catch (err) {
        try {
          await client.query('ROLLBACK');
        } catch {
          // ignore
        }
        throw err;
      } finally {
        client.release();
      }
    },

    async updateUserPreferences(userId, { preferredLocale }) {
      const pool = getPool();
      const { rows } = await pool.query(
        `UPDATE public.users
            SET preferred_locale = COALESCE($2, preferred_locale)
          WHERE id = $1 AND deleted_at IS NULL
          RETURNING id, preferred_locale`,
        [userId, preferredLocale || null]
      );
      return rows[0] || null;
    },

    async createInviteToken(ctx, { tenantId, branchId, targetUserId, createdByUserId, targetEmail, targetRole, tokenHash, expiresAt }) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows: tenantRows } = await client.query(
          `SELECT id, name, slug FROM public.tenants WHERE id = $1 AND deleted_at IS NULL LIMIT 1`,
          [tenantId]
        );
        const tenant = tenantRows[0] || { id: tenantId, name: 'SEM', slug: 'sem' };

        const { rows } = await client.query(
          `INSERT INTO public.pwa_invite_tokens
             (tenant_id, branch_id, target_user_id, created_by_user_id, target_email, target_role, token_hash, expires_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
           RETURNING id, tenant_id, branch_id, target_user_id, target_email, target_role, expires_at`,
          [tenantId, branchId || null, targetUserId, createdByUserId, targetEmail || null, targetRole, tokenHash, expiresAt]
        );
        return { invite: rows[0], tenant };
      });
    },

    async findInviteByHash(tokenHash) {
      const pool = getPool();
      const { rows } = await pool.query(
        `SELECT i.id, i.tenant_id, i.branch_id, i.target_user_id, i.target_email, i.target_role,
                i.expires_at, i.consumed_at, t.name AS tenant_name, t.slug AS tenant_slug
           FROM public.pwa_invite_tokens i
           JOIN public.tenants t ON t.id = i.tenant_id
          WHERE i.token_hash = $1
          LIMIT 1`,
        [tokenHash]
      );
      return rows[0] || null;
    },

    async consumeInviteAndActivateUser({ inviteId, userId, tenantId, targetRole, branchId, passwordHash, fullName }) {
      const pool = getPool();
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const { rows: consumed } = await client.query(
          `UPDATE public.pwa_invite_tokens
              SET consumed_at = now()
            WHERE id = $1 AND consumed_at IS NULL AND expires_at > now()
            RETURNING id`,
          [inviteId]
        );
        if (consumed.length === 0) {
          await client.query('ROLLBACK');
          return null;
        }

        const { rows: userRows } = await client.query(
          `UPDATE public.users
              SET password_hash = $2,
                  full_name = COALESCE(NULLIF($3, ''), full_name),
                  is_active = true
            WHERE id = $1
            RETURNING id, email, full_name, national_id, preferred_locale,
                      is_platform_super_admin, is_verified_trainer`,
          [userId, passwordHash, fullName || '']
        );

        await client.query(
          `INSERT INTO public.tenant_memberships (tenant_id, user_id, default_branch_id, active_branch_id, role, status)
           VALUES ($1, $2, $3, $3, $4, 'active')
           ON CONFLICT (tenant_id, user_id)
           DO UPDATE SET status = 'active', role = EXCLUDED.role`,
          [tenantId, userId, branchId || null, targetRole]
        );

        await client.query('COMMIT');
        return userRows[0];
      } catch (err) {
        try {
          await client.query('ROLLBACK');
        } catch {
          // ignore rollback error
        }
        throw err;
      } finally {
        client.release();
      }
    },

    async findBranchForKiosk(branchId) {
      const pool = getPool();
      const { rows } = await pool.query(
        `SELECT b.id, b.tenant_id, b.name, b.kiosk_pin_hash, b.is_active,
                t.status AS tenant_status, t.slug AS tenant_slug
           FROM public.branches b
           JOIN public.tenants t ON t.id = b.tenant_id
          WHERE b.id = $1 AND b.deleted_at IS NULL AND t.deleted_at IS NULL
          LIMIT 1`,
        [branchId]
      );
      return rows[0] || null;
    },

    async findBranchForKioskByRef(branchRef) {
      const pool = getPool();
      const { rows } = await pool.query(
        `SELECT b.id, b.tenant_id, b.name, b.kiosk_pin_hash, b.is_active,
                t.status AS tenant_status, t.slug AS tenant_slug
           FROM public.branches b
           JOIN public.tenants t ON t.id = b.tenant_id
          WHERE b.deleted_at IS NULL
            AND t.deleted_at IS NULL
            AND (
              b.id::text = $1
              OR upper(b.code) = upper($1)
              OR t.slug = lower($1)
              OR t.slug = $1
            )
          ORDER BY b.is_primary DESC, b.created_at ASC
          LIMIT 1`,
        [branchRef]
      );
      return rows[0] || null;
    },

    async findPrimaryBranchForKiosk(tenantId, fallbackBranchId = null) {
      const pool = getPool();
      const { rows } = await pool.query(
        `SELECT b.id, b.tenant_id, b.name, b.kiosk_pin_hash, b.is_active,
                t.status AS tenant_status, t.slug AS tenant_slug
           FROM public.branches b
           JOIN public.tenants t ON t.id = b.tenant_id
          WHERE b.tenant_id = $1
            AND b.deleted_at IS NULL
            AND t.deleted_at IS NULL
            AND b.is_active = true
          ORDER BY b.is_primary DESC, (b.id = $2) DESC, b.created_at ASC
          LIMIT 1`,
        [tenantId, fallbackBranchId || null]
      );
      return rows[0] || null;
    },
  };
}

module.exports = {
  createPgAuthRepository,
};
