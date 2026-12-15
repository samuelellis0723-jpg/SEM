const { withTenantTransaction } = require('../db/pool');

function createPgReceptionRepository() {
  return {
    async findTenantSettings(ctx) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows } = await client.query(
          `SELECT id, grace_days, currency, status FROM public.tenants WHERE id = $1 LIMIT 1`,
          [ctx.tenantId]
        );
        return rows[0] || null;
      });
    },

    async findClientByUserId(ctx, userId) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows } = await client.query(
          `SELECT cp.id AS client_profile_id, cp.user_id, cp.national_id, cp.home_branch_id,
                  cp.assigned_trainer_id, cp.onboarding_state,
                  u.full_name, u.avatar_storage_path
             FROM public.client_profiles cp
             JOIN public.users u ON u.id = cp.user_id
            WHERE cp.tenant_id = $1 AND cp.user_id = $2 AND cp.deleted_at IS NULL
            LIMIT 1`,
          [ctx.tenantId, userId]
        );
        return rows[0] || null;
      });
    },

    async findClientByProfileId(ctx, clientProfileId) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows } = await client.query(
          `SELECT cp.id AS client_profile_id, cp.user_id, cp.national_id, cp.home_branch_id,
                  cp.assigned_trainer_id, cp.onboarding_state,
                  u.full_name, u.avatar_storage_path
             FROM public.client_profiles cp
             JOIN public.users u ON u.id = cp.user_id
            WHERE cp.tenant_id = $1 AND cp.id = $2 AND cp.deleted_at IS NULL
            LIMIT 1`,
          [ctx.tenantId, clientProfileId]
        );
        return rows[0] || null;
      });
    },

    async findClientByNationalId(ctx, nationalId) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows } = await client.query(
          `SELECT cp.id AS client_profile_id, cp.user_id, cp.national_id, cp.home_branch_id,
                  cp.assigned_trainer_id, cp.onboarding_state,
                  u.full_name, u.avatar_storage_path
             FROM public.client_profiles cp
             JOIN public.users u ON u.id = cp.user_id
            WHERE cp.tenant_id = $1 AND cp.national_id = $2 AND cp.deleted_at IS NULL
            LIMIT 1`,
          [ctx.tenantId, nationalId]
        );
        return rows[0] || null;
      });
    },

    async findClientByBiometricRef(ctx, biometricRef) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows } = await client.query(
          `SELECT cp.id AS client_profile_id, cp.user_id, cp.national_id, cp.home_branch_id,
                  cp.assigned_trainer_id, cp.onboarding_state,
                  u.full_name, u.avatar_storage_path
             FROM public.client_profiles cp
             JOIN public.users u ON u.id = cp.user_id
            WHERE cp.tenant_id = $1 AND cp.biometric_template_ref = $2 AND cp.deleted_at IS NULL
            LIMIT 1`,
          [ctx.tenantId, biometricRef]
        );
        return rows[0] || null;
      });
    },

    async findLatestPayment(ctx, clientProfileId) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows } = await client.query(
          `SELECT id, record_type, amount, currency, period_start, period_end,
                  grace_days_override, status, paid_at
             FROM public.memberships_payments
            WHERE tenant_id = $1 AND client_profile_id = $2 AND status <> 'voided'
            ORDER BY period_end DESC, created_at DESC
            LIMIT 1`,
          [ctx.tenantId, clientProfileId]
        );
        return rows[0] || null;
      });
    },

    async insertAttendanceLog(ctx, data) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows } = await client.query(
          `INSERT INTO public.attendance_logs
             (tenant_id, branch_id, user_id, client_profile_id, scanned_by_user_id,
              user_role, check_in_method, payment_semaphore, checked_in_at, expires_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
           RETURNING id, tenant_id, branch_id, user_id, client_profile_id, check_in_method,
                     payment_semaphore, checked_in_at, expires_at`,
          [
            ctx.tenantId,
            data.branchId,
            data.userId,
            data.clientProfileId || null,
            ctx.userId || null,
            data.userRole || 'client',
            data.checkInMethod,
            data.paymentSemaphore,
            data.checkedInAt,
            data.expiresAt,
          ]
        );

        if (data.clientProfileId) {
          await client.query(
            `UPDATE public.client_profiles
                SET last_attendance_at = $2
              WHERE id = $1`,
            [data.clientProfileId, data.checkedInAt]
          );
        }

        return rows[0];
      });
    },

    async insertManualPayment(ctx, data) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows } = await client.query(
          `INSERT INTO public.memberships_payments
             (tenant_id, branch_id, client_profile_id, recorded_by_user_id, record_type,
              amount, currency, payment_method, reference_code, period_start, period_end,
              grace_days_override, status, notes, paid_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, now())
           RETURNING id, tenant_id, branch_id, client_profile_id, record_type, amount, currency,
                     payment_method, reference_code, period_start, period_end, grace_days_override,
                     status, notes, paid_at`,
          [
            ctx.tenantId,
            data.branchId || ctx.branchId || null,
            data.clientProfileId,
            data.recordedByUserId,
            data.recordType,
            data.amount,
            data.currency,
            data.paymentMethod,
            data.referenceCode || null,
            data.periodStart,
            data.periodEnd,
            data.graceDaysOverride ?? null,
            data.status,
            data.notes || null,
          ]
        );
        return rows[0];
      });
    },
  };
}

module.exports = {
  createPgReceptionRepository,
};
