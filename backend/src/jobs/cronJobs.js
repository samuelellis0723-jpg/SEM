const { getPool } = require('../db/pool');
const { defaultEmailService } = require('../services/emailService');
const { defaultScientificResearchAgent } = require('../services/agents/scientificResearchAgent');

const MS_PER_DAY = 24 * 60 * 60 * 1000;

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

/**
 * 1. Cierre TTL de presencia en sala (2.5–3 h) — 100 % determinista ($0).
 */
async function runPresenceTtlCleanupJob({ repo = createPgCronRepository(), now = new Date() } = {}) {
  const closed = await repo.closeExpiredPresenceSessions(now.toISOString());
  return {
    job: 'presence_ttl_cleanup',
    aiInvoked: false,
    costUsd: 0,
    closedCount: closed.length,
    closedSessions: closed,
  };
}

/**
 * 2. Alerta silenciosa Nivel 2 por ausencia >= 21 días — 100 % código ($0, NUNCA llama a Claude).
 */
async function runAbsenceDay21AlertJob({ repo = createPgCronRepository(), now = new Date() } = {}) {
  const cutoffIso = new Date(now.getTime() - 21 * MS_PER_DAY).toISOString();
  const flagged = await repo.findClientsAbsent21Days(cutoffIso);
  return {
    job: 'absence_day_21_alert',
    aiInvoked: false,
    costUsd: 0,
    alertLevel: 'level_2_trainer_inbox',
    requiresTrainerClickForAiReadaptation: true,
    flaggedCount: flagged.length,
    flaggedClients: flagged,
  };
}

/**
 * 3. Alerta de fin de ciclo (mesociclos de 4–6 semanas, ventana <= 3 días) — $0.
 */
async function runCycleEndingAlertJob({ repo = createPgCronRepository(), now = new Date() } = {}) {
  const horizonDateStr = new Date(now.getTime() + 3 * MS_PER_DAY).toISOString().slice(0, 10);
  const ending = await repo.findEndingMesocycles(horizonDateStr);
  return {
    job: 'cycle_ending_alert',
    aiInvoked: false,
    costUsd: 0,
    endingCount: ending.length,
    mesocycles: ending,
  };
}

/**
 * 4. Revisión de cardio cada 15 días — $0.
 */
async function runCardioReview15dJob({ repo = createPgCronRepository(), now = new Date() } = {}) {
  const todayDateStr = now.toISOString().slice(0, 10);
  const due = await repo.findCardioReviewsDue(todayDateStr);
  return {
    job: 'cardio_review_15d',
    aiInvoked: false,
    costUsd: 0,
    dueCount: due.length,
    mesocycles: due,
  };
}

/**
 * 5. Resumen semanal anónimo Nivel 3 (sin IDs de cliente ni sesión) — $0.
 */
async function runWeeklyAnonymousDigestJob({ repo = createPgCronRepository(), now = new Date() } = {}) {
  const sinceIso = new Date(now.getTime() - 7 * MS_PER_DAY).toISOString();
  const summaries = await repo.aggregateWeeklyAnonymousRatings(sinceIso);

  // Garantía de anonimato estricto: jamás exponer client_profile_id ni workout_session_id.
  const cleanSummaries = summaries.map((s) => ({
    tenantId: s.tenant_id || s.tenantId,
    trainerUserId: s.rating_target_trainer_id || s.trainerUserId,
    totalResponses: Number(s.total_responses ?? s.totalResponses ?? 0),
    reasons: s.reasons || [],
    recurringPatternAlert: Number(s.total_responses ?? s.totalResponses ?? 0) >= 3,
    anonymous: true,
  }));

  return {
    job: 'weekly_anonymous_digest',
    aiInvoked: false,
    costUsd: 0,
    summariesCount: cleanSummaries.length,
    summaries: cleanSummaries,
  };
}

/**
 * 6. Recordatorio nativo de membresías en período de gracia (100 % determinista, sin n8n).
 */
async function runGraceMembershipReminderJob({
  repo = createPgCronRepository(),
  emailService = defaultEmailService,
} = {}) {
  const members = await repo.findGracePeriodMembers();
  let sentCount = 0;

  for (const member of members) {
    if (!member.email) continue;
    const isEn = member.preferred_locale === 'en';
    await emailService.sendEmail({
      to: member.email,
      subject: isEn
        ? 'Friendly membership renewal reminder — SEM'
        : 'Recordatorio amable de renovación de membresía — SEM',
      text: isEn
        ? `Hello ${member.full_name || ''}, your membership is in grace period. Please visit reception to register your manual payment and keep your QR access active.`
        : `Hola ${member.full_name || ''}, tu membresía se encuentra en período de gracia. Acércate a recepción para registrar tu pago manual y mantener tu acceso QR activo.`,
      metadata: { type: 'grace_reminder', clientProfileId: member.client_profile_id },
    });
    sentCount += 1;
  }

  return {
    job: 'grace_membership_reminder',
    aiInvoked: false,
    costUsd: 0,
    graceMembersCount: members.length,
    emailsSent: sentCount,
  };
}

/**
 * 7. Sincronización nativa de evidencia científica (Agente 7 -> PostgreSQL -> Agente RAG 8).
 */
async function runScientificEvidenceSyncJob({
  topic = 'resistance training biomechanics shoulder rehabilitation',
  researchAgent = defaultScientificResearchAgent,
} = {}) {
  const result = await researchAgent.ingestResearch({
    topic,
    persist: true,
  });
  return {
    job: 'scientific_evidence_sync',
    syncedCount: result.documents.length,
    sourcesConfigured: result.sourcesConfigured,
    telemetry: result.telemetry,
  };
}

module.exports = {
  createPgCronRepository,
  runPresenceTtlCleanupJob,
  runAbsenceDay21AlertJob,
  runCycleEndingAlertJob,
  runCardioReview15dJob,
  runWeeklyAnonymousDigestJob,
  runGraceMembershipReminderJob,
  runScientificEvidenceSyncJob,
};
