const { getPool } = require('../db/pool');

function createPgCronRepository() {
  return {
    async closeExpiredPresenceSessions(nowIso) {
      const pool = getPool();
      const { rows } = await pool.query(
        `UPDATE public.attendance_logs
            SET checked_out_at = $1,
                checkout_reason = 'ttl_expired'
          WHERE checked_out_at IS NULL
            AND expires_at <= $1
          RETURNING id, tenant_id, branch_id, user_id`,
        [nowIso]
      );
      return rows;
    },

    async findGracePeriodMembers() {
      const pool = getPool();
      const { rows } = await pool.query(
        `SELECT DISTINCT ON (mp.client_profile_id)
                mp.client_profile_id, mp.tenant_id, mp.period_end, u.email, u.full_name, u.preferred_locale
           FROM public.memberships_payments mp
           JOIN public.client_profiles cp ON cp.id = mp.client_profile_id
           JOIN public.users u ON u.id = cp.user_id
          WHERE mp.status = 'paid'
            AND mp.period_end < CURRENT_DATE
            AND mp.period_end >= CURRENT_DATE - INTERVAL '3 days'
          ORDER BY mp.client_profile_id, mp.period_end DESC
          LIMIT 100`
      );
      return rows;
    },

    async purgeExpiredRevokedTokens(nowIso) {
      const pool = getPool();
      const { rowCount } = await pool.query(
        `DELETE FROM public.revoked_tokens WHERE expires_at <= $1`,
        [nowIso]
      );
      return { purged: rowCount || 0 };
    },

    async findClientsAbsent21Days(cutoffIso) {
      const pool = getPool();
      const { rows } = await pool.query(
        `UPDATE public.client_profiles
            SET absence_alert_sent_at = now()
          WHERE deleted_at IS NULL
            AND onboarding_state = 'active'
            AND last_attendance_at IS NOT NULL
            AND last_attendance_at <= $1
            AND (absence_alert_sent_at IS NULL OR absence_alert_sent_at < last_attendance_at)
          RETURNING id, tenant_id, assigned_trainer_id, last_attendance_at`,
        [cutoffIso]
      );
      return rows;
    },

    async findGracePeriodMembers() {
      const pool = getPool();
      const { rows } = await pool.query(
        `SELECT DISTINCT ON (mp.client_profile_id)
                mp.client_profile_id, mp.tenant_id, mp.period_end, u.email, u.full_name, u.preferred_locale
           FROM public.memberships_payments mp
           JOIN public.client_profiles cp ON cp.id = mp.client_profile_id
           JOIN public.users u ON u.id = cp.user_id
          WHERE mp.status = 'paid'
            AND mp.period_end < CURRENT_DATE
            AND mp.period_end >= CURRENT_DATE - INTERVAL '3 days'
          ORDER BY mp.client_profile_id, mp.period_end DESC
          LIMIT 100`
      );
      return rows;
    },

    async findEndingMesocycles(horizonDateStr) {
      const pool = getPool();
      const { rows } = await pool.query(
        `UPDATE public.mesocycles
            SET cycle_alert_shown_at = now()
          WHERE deleted_at IS NULL
            AND approval_status = 'approved_by_trainer'
            AND end_date IS NOT NULL
            AND end_date <= $1
            AND cycle_alert_shown_at IS NULL
          RETURNING id, tenant_id, client_profile_id, trainer_user_id, end_date`,
        [horizonDateStr]
      );
      return rows;
    },

    async findGracePeriodMembers() {
      const pool = getPool();
      const { rows } = await pool.query(
        `SELECT DISTINCT ON (mp.client_profile_id)
                mp.client_profile_id, mp.tenant_id, mp.period_end, u.email, u.full_name, u.preferred_locale
           FROM public.memberships_payments mp
           JOIN public.client_profiles cp ON cp.id = mp.client_profile_id
           JOIN public.users u ON u.id = cp.user_id
          WHERE mp.status = 'paid'
            AND mp.period_end < CURRENT_DATE
            AND mp.period_end >= CURRENT_DATE - INTERVAL '3 days'
          ORDER BY mp.client_profile_id, mp.period_end DESC
          LIMIT 100`
      );
      return rows;
    },

    async findCardioReviewsDue(todayDateStr) {
      const pool = getPool();
      const { rows } = await pool.query(
        `SELECT id, tenant_id, client_profile_id, trainer_user_id, cardio_review_due_at
           FROM public.mesocycles
          WHERE deleted_at IS NULL
            AND approval_status = 'approved_by_trainer'
            AND cardio_review_due_at IS NOT NULL
            AND cardio_review_due_at <= $1`,
        [todayDateStr]
      );
      return rows;
    },

    async findGracePeriodMembers() {
      const pool = getPool();
      const { rows } = await pool.query(
        `SELECT DISTINCT ON (mp.client_profile_id)
                mp.client_profile_id, mp.tenant_id, mp.period_end, u.email, u.full_name, u.preferred_locale
           FROM public.memberships_payments mp
           JOIN public.client_profiles cp ON cp.id = mp.client_profile_id
           JOIN public.users u ON u.id = cp.user_id
          WHERE mp.status = 'paid'
            AND mp.period_end < CURRENT_DATE
            AND mp.period_end >= CURRENT_DATE - INTERVAL '3 days'
          ORDER BY mp.client_profile_id, mp.period_end DESC
          LIMIT 100`
      );
      return rows;
    },

    async aggregateWeeklyAnonymousRatings(sinceIso) {
      const pool = getPool();
      const { rows } = await pool.query(
        `SELECT tenant_id, rating_target_trainer_id, COUNT(*)::int AS total_responses,
                jsonb_agg(rating_reasons_json) FILTER (WHERE rating_reasons_json IS NOT NULL) AS reasons
           FROM public.post_session_feedback
          WHERE feedback_type = 'anonymous_trainer_rating'
            AND client_profile_id IS NULL
            AND workout_session_id IS NULL
            AND weekly_digest_sent_at IS NULL
            AND created_at >= $1
          GROUP BY tenant_id, rating_target_trainer_id`,
        [sinceIso]
      );
      await pool.query(
        `UPDATE public.post_session_feedback
            SET weekly_digest_sent_at = now()
          WHERE feedback_type = 'anonymous_trainer_rating'
            AND weekly_digest_sent_at IS NULL
            AND created_at >= $1`,
        [sinceIso]
      );
      return rows;
    },

    async findGracePeriodMembers() {
      const pool = getPool();
      const { rows } = await pool.query(
        `SELECT DISTINCT ON (mp.client_profile_id)
                mp.client_profile_id, mp.tenant_id, mp.period_end, u.email, u.full_name, u.preferred_locale
           FROM public.memberships_payments mp
           JOIN public.client_profiles cp ON cp.id = mp.client_profile_id
           JOIN public.users u ON u.id = cp.user_id
          WHERE mp.status = 'paid'
            AND mp.period_end < CURRENT_DATE
            AND mp.period_end >= CURRENT_DATE - INTERVAL '3 days'
          ORDER BY mp.client_profile_id, mp.period_end DESC
          LIMIT 100`
      );
      return rows;
    },
  };
}

module.exports = {
  createPgCronRepository,
};
