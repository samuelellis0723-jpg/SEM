const { getPool } = require('../db/pool');
const { defaultEmailService } = require('../services/emailService');
const { defaultScientificResearchAgent } = require('../services/agents/scientificResearchAgent');

const MS_PER_DAY = 24 * 60 * 60 * 1000;

const { createPgCronRepository } = require('../models/cronModel');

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
