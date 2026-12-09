const bcrypt = require('bcryptjs');
const crypto = require('crypto');

const { withTenantTransaction, getPool } = require('../db/pool');
const { getTenantDbContext } = require('../middlewares/auth');
const { ErrorAplicacion, ERROR_CODES } = require('../utils/errors');

function createExtendedOpsService() {
  async function updateBranch({ auth, branchId, name, address, timezone, isActive }) {
    const ctx = getTenantDbContext(auth);
    return withTenantTransaction(ctx, async (client) => {
      const { rows } = await client.query(
        `UPDATE public.branches
            SET name = COALESCE($3, name),
                address = COALESCE($4, address),
                timezone = COALESCE($5, timezone),
                is_active = COALESCE($6, is_active)
          WHERE id = $1 AND tenant_id = $2 AND deleted_at IS NULL
          RETURNING id, tenant_id, name, code, address, timezone, is_primary, is_active`,
        [branchId, ctx.tenantId, name || null, address ?? null, timezone || null, isActive ?? null]
      );
      if (!rows[0]) {
        throw new ErrorAplicacion({ statusCode: 404, codigo: ERROR_CODES.NO_ENCONTRADO, mensaje: 'Sede no encontrada.' });
      }
      return rows[0];
    });
  }

  async function setReceptionPin({ auth, branchId, pin }) {
    const ctx = getTenantDbContext(auth);
    const pinHash = await bcrypt.hash(String(pin), 10);
    return withTenantTransaction(ctx, async (client) => {
      const { rows } = await client.query(
        `UPDATE public.branches
            SET kiosk_pin_hash = $3
          WHERE id = $1 AND tenant_id = $2 AND deleted_at IS NULL
          RETURNING id, tenant_id, name`,
        [branchId, ctx.tenantId, pinHash]
      );
      if (!rows[0]) {
        throw new ErrorAplicacion({ statusCode: 404, codigo: ERROR_CODES.NO_ENCONTRADO, mensaje: 'Sede no encontrada.' });
      }
      return { branchId: rows[0].id, updated: true };
    });
  }

  async function createStaffMember({ auth, fullName, email, role, branchId, temporaryPassword }) {
    const ctx = getTenantDbContext(auth);
    const passwordHash = await bcrypt.hash(temporaryPassword || crypto.randomBytes(12).toString('base64url'), 12);
    return withTenantTransaction(ctx, async (client) => {
      const { rows: userRows } = await client.query(
        `INSERT INTO public.users (email, password_hash, full_name, preferred_locale, is_verified_trainer, is_active)
         VALUES ($1, $2, $3, 'es', $4, true)
         ON CONFLICT (email_normalized) WHERE deleted_at IS NULL
         DO UPDATE SET full_name = EXCLUDED.full_name
         RETURNING id, email, full_name`,
        [email, passwordHash, fullName, role === 'trainer']
      );
      const user = userRows[0];
      await client.query(
        `INSERT INTO public.tenant_memberships (tenant_id, user_id, default_branch_id, active_branch_id, role, status)
         VALUES ($1, $2, $3, $3, $4, 'active')
         ON CONFLICT (tenant_id, user_id)
         DO UPDATE SET role = EXCLUDED.role, status = 'active', active_branch_id = COALESCE(EXCLUDED.active_branch_id, public.tenant_memberships.active_branch_id)`,
        [ctx.tenantId, user.id, branchId || ctx.branchId || null, role]
      );
      return { id: user.id, email: user.email, fullName: user.full_name, role };
    });
  }

  async function updateGraceDays({ auth, graceDays }) {
    const ctx = getTenantDbContext(auth);
    return withTenantTransaction(ctx, async (client) => {
      const { rows } = await client.query(
        `UPDATE public.tenants
            SET grace_days = $2
          WHERE id = $1 AND deleted_at IS NULL
          RETURNING id, grace_days`,
        [ctx.tenantId, graceDays]
      );
      if (!rows[0]) {
        throw new ErrorAplicacion({ statusCode: 404, codigo: ERROR_CODES.NO_ENCONTRADO, mensaje: 'Tenant no encontrado.' });
      }
      return rows[0];
    });
  }

  async function getSaturationAnalytics({ auth, branchId }) {
    const ctx = getTenantDbContext(auth);
    return withTenantTransaction(ctx, async (client) => {
      const { rows } = await client.query(
        `SELECT EXTRACT(HOUR FROM checked_in_at)::int AS hour_of_day,
                COUNT(*)::int AS check_ins
           FROM public.attendance_logs
          WHERE tenant_id = $1
            AND ($2::uuid IS NULL OR branch_id = $2)
            AND checked_in_at >= now() - INTERVAL '30 days'
          GROUP BY 1
          ORDER BY 1 ASC`,
        [ctx.tenantId, branchId || null]
      );
      return { items: rows };
    });
  }

  async function getRetentionAnalytics({ auth }) {
    const ctx = getTenantDbContext(auth);
    return withTenantTransaction(ctx, async (client) => {
      const { rows } = await client.query(
        `SELECT
            COUNT(*)::int AS total_clients,
            COUNT(*) FILTER (WHERE last_attendance_at >= now() - INTERVAL '7 days')::int AS active_7d,
            COUNT(*) FILTER (WHERE last_attendance_at < now() - INTERVAL '21 days')::int AS absent_21d_plus,
            COUNT(*) FILTER (WHERE onboarding_state = 'day_zero')::int AS day_zero_clients
           FROM public.client_profiles
          WHERE tenant_id = $1 AND deleted_at IS NULL`,
        [ctx.tenantId]
      );
      const stats = rows[0] || { total_clients: 0, active_7d: 0, absent_21d_plus: 0, day_zero_clients: 0 };
      const retentionPct =
        stats.total_clients > 0
          ? Math.round(((stats.total_clients - stats.absent_21d_plus) / stats.total_clients) * 100)
          : 100;
      return { ...stats, retentionPct };
    });
  }

  async function listMachines({ auth, branchId }) {
    const ctx = getTenantDbContext(auth);
    return withTenantTransaction(ctx, async (client) => {
      const { rows } = await client.query(
        `SELECT DISTINCT ON (machine_key)
                id, branch_id, machine_key, machine_name, status, vote_count, updated_at
           FROM public.machine_reports
          WHERE tenant_id = $1
            AND ($2::uuid IS NULL OR branch_id = $2)
          ORDER BY machine_key, updated_at DESC`,
        [ctx.tenantId, branchId || null]
      );
      return rows;
    });
  }

  async function updateFeedbackStatus({ auth, feedbackId, status }) {
    const ctx = getTenantDbContext(auth);
    return withTenantTransaction(ctx, async (client) => {
      const { rows } = await client.query(
        `UPDATE public.company_inbox
            SET status = $3
          WHERE id = $1 AND tenant_id = $2
          RETURNING id, status, category, created_at`,
        [feedbackId, ctx.tenantId, status]
      );
      if (!rows[0]) {
        throw new ErrorAplicacion({ statusCode: 404, codigo: ERROR_CODES.NO_ENCONTRADO, mensaje: 'Mensaje no encontrado.' });
      }
      return rows[0];
    });
  }

  async function deleteEvent({ auth, eventId }) {
    const ctx = getTenantDbContext(auth);
    return withTenantTransaction(ctx, async (client) => {
      const { rows } = await client.query(
        `UPDATE public.gym_events
            SET deleted_at = now()
          WHERE id = $1 AND tenant_id = $2 AND deleted_at IS NULL
          RETURNING id`,
        [eventId, ctx.tenantId]
      );
      if (!rows[0]) {
        throw new ErrorAplicacion({ statusCode: 404, codigo: ERROR_CODES.NO_ENCONTRADO, mensaje: 'Evento no encontrado.' });
      }
      return { deleted: true, id: rows[0].id };
    });
  }

  async function receptionCheckOut({ auth, presenceSessionId }) {
    const ctx = getTenantDbContext(auth);
    return withTenantTransaction(ctx, async (client) => {
      const { rows } = await client.query(
        `UPDATE public.attendance_logs
            SET checked_out_at = now(),
                checkout_reason = 'manual_reception'
          WHERE id = $1 AND tenant_id = $2 AND checked_out_at IS NULL
          RETURNING id, checked_out_at, checkout_reason`,
        [presenceSessionId, ctx.tenantId]
      );
      if (!rows[0]) {
        throw new ErrorAplicacion({ statusCode: 404, codigo: ERROR_CODES.NO_ENCONTRADO, mensaje: 'Sesión de presencia activa no encontrada.' });
      }
      return rows[0];
    });
  }

  async function createIndependentTrainerPayment({ auth, clientProfileId, amount, currency, paymentMethod, periodStart, periodEnd, referenceCode, notes }) {
    const ctx = getTenantDbContext(auth);
    return withTenantTransaction(ctx, async (client) => {
      const { rows } = await client.query(
        `INSERT INTO public.memberships_payments
           (tenant_id, branch_id, client_profile_id, recorded_by_user_id, amount, currency,
            payment_method, period_start, period_end, status, record_type, reference_code, notes)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'paid', 'membership', $10, $11)
         RETURNING id, client_profile_id, amount, currency, payment_method, period_start, period_end, status`,
        [
          ctx.tenantId,
          ctx.branchId || null,
          clientProfileId,
          ctx.userId,
          amount,
          currency || 'CRC',
          paymentMethod || 'sinpe',
          periodStart,
          periodEnd,
          referenceCode || null,
          notes || null,
        ]
      );
      return rows[0];
    });
  }

  async function getSuperAdminDashboard() {
    const pool = getPool();
    const [{ rows: tenants }, { rows: concierge }, { rows: ai }, { rows: anim }] = await Promise.all([
      pool.query(`SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE status = 'active')::int AS active FROM public.tenants WHERE deleted_at IS NULL`),
      pool.query(`SELECT COUNT(*)::int AS pending FROM public.concierge_requests WHERE status = 'pending'`),
      pool.query(`SELECT COUNT(*)::int AS calls_today FROM public.ai_usage_logs WHERE created_at >= date_trunc('day', now())`),
      pool.query(`SELECT COUNT(*)::int AS pending FROM public.animation_requests WHERE status = 'pending'`),
    ]);
    return {
      tenantsTotal: tenants[0]?.total || 0,
      tenantsActive: tenants[0]?.active || 0,
      pendingConcierge: concierge[0]?.pending || 0,
      aiCallsToday: ai[0]?.calls_today || 0,
      pendingAnimations: anim[0]?.pending || 0,
      paymentsAiCostUsd: 0,
    };
  }

  async function getSuperAdminTenantById(idOrSlug) {
    const pool = getPool();
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(idOrSlug));
    const { rows } = await pool.query(
      `SELECT id, slug, name, tenant_type, status, currency, grace_days, branch_quota,
              brand_tokens_json, svg_color_matrix, wcag_contrast_ratio, brand_theme_mode,
              brand_locked, logo_storage_path, created_at
         FROM public.tenants
        WHERE deleted_at IS NULL AND ${isUuid ? 'id = $1' : 'slug = $1'}
        LIMIT 1`,
      [idOrSlug]
    );
    if (!rows[0]) {
      throw new ErrorAplicacion({ statusCode: 404, codigo: ERROR_CODES.NO_ENCONTRADO, mensaje: 'Tenant no encontrado.' });
    }
    return rows[0];
  }

  async function updateSuperAdminTenantAiQuota({ idOrSlug, dailyLimit }) {
    const tenant = await getSuperAdminTenantById(idOrSlug);
    const pool = getPool();
    const { rows } = await pool.query(
      `UPDATE public.tenants
          SET brand_tokens_json = jsonb_set(COALESCE(brand_tokens_json, '{}'::jsonb), '{aiDailyLimit}', to_jsonb($2::int), true)
        WHERE id = $1
        RETURNING id, slug, brand_tokens_json`,
      [tenant.id, dailyLimit]
    );
    return { tenantId: rows[0].id, aiDailyLimit: dailyLimit };
  }

  return {
    updateBranch,
    setReceptionPin,
    createStaffMember,
    updateGraceDays,
    getSaturationAnalytics,
    getRetentionAnalytics,
    listMachines,
    updateFeedbackStatus,
    deleteEvent,
    receptionCheckOut,
    createIndependentTrainerPayment,
    getSuperAdminDashboard,
    getSuperAdminTenantById,
    updateSuperAdminTenantAiQuota,
  };
}

const defaultExtendedOpsService = createExtendedOpsService();

module.exports = {
  createExtendedOpsService,
  defaultExtendedOpsService,
};
