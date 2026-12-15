const { withTenantTransaction } = require('../db/pool');

function createPgPushAndAppointmentsRepository() {
  return {
    async upsertSubscription(ctx, { endpoint, p256dh, authKey, deviceLabel }) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows } = await client.query(
          `INSERT INTO public.push_subscriptions
             (user_id, tenant_id, endpoint, p256dh_key, auth_key, device_label, is_active)
           VALUES ($1, $2, $3, $4, $5, $6, true)
           ON CONFLICT (user_id, endpoint)
           DO UPDATE SET p256dh_key = EXCLUDED.p256dh_key,
                         auth_key = EXCLUDED.auth_key,
                         device_label = EXCLUDED.device_label,
                         is_active = true
           RETURNING id, user_id, tenant_id, endpoint, device_label, is_active`,
          [ctx.userId, ctx.tenantId, endpoint, p256dh, authKey, deviceLabel || null]
        );
        return rows[0];
      });
    },

    async listActiveSubscriptions(ctx, { userId }) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows } = await client.query(
          `SELECT id, endpoint, p256dh_key, auth_key
             FROM public.push_subscriptions
            WHERE user_id = $1 AND tenant_id = $2 AND is_active = true`,
          [userId, ctx.tenantId]
        );
        return rows;
      });
    },

    async deleteSubscriptionById(ctx, subscriptionId) {
      return withTenantTransaction(ctx, async (client) => {
        await client.query(`DELETE FROM public.push_subscriptions WHERE id = $1`, [subscriptionId]);
      });
    },

    async insertAppointment(ctx, data) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows } = await client.query(
          `INSERT INTO public.appointments
             (tenant_id, branch_id, trainer_user_id, client_profile_id, appointment_type,
              starts_at, ends_at, status, notes)
           VALUES ($1, $2, $3, $4, $5, $6, $7, 'scheduled', $8)
           RETURNING id, tenant_id, branch_id, trainer_user_id, client_profile_id,
                     appointment_type, starts_at, ends_at, status, notes`,
          [
            ctx.tenantId,
            data.branchId || ctx.branchId || null,
            data.trainerUserId,
            data.clientProfileId,
            data.appointmentType,
            data.startsAt,
            data.endsAt,
            data.notes || null,
          ]
        );
        return rows[0];
      });
    },

    async getTrainerBusySlots(ctx, { trainerUserId, from, to }) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows } = await client.query(
          `SELECT starts_at, ends_at FROM public.get_trainer_busy_slots($1, $2, $3)`,
          [trainerUserId, from, to]
        );
        return rows;
      });
    },
  };
}

module.exports = {
  createPgPushAndAppointmentsRepository,
};
