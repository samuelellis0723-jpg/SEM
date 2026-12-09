const { Router } = require('express');
const { z } = require('zod');

const { env } = require('../config/env');
const { getPool } = require('../db/pool');
const { validate } = require('../middlewares/validate');
const { createRequireN8nServiceKey, signWebhookPayload } = require('../middlewares/serviceAuth');
const { defaultScientificResearchAgent } = require('../services/agents/scientificResearchAgent');

const researchSyncBodySchema = z.object({
  topic: z.string().trim().min(2).max(300).optional().default('exercise science'),
  documents: z
    .array(
      z.object({
        externalRef: z.string().trim().min(2).max(200),
        sourceApi: z
          .enum(['pubmed', 'europe_pmc', 'semantic_scholar', 'openalex', 'bjsm_rss', 'sem_internal'])
          .default('pubmed'),
        title: z.string().trim().min(2).max(500),
        journal: z.string().trim().max(250).optional().nullable(),
        publishedAt: z.string().optional().nullable(),
        pathologyTags: z.array(z.string().trim()).optional().default([]),
        muscleGroups: z.array(z.string().trim()).optional().default([]),
        keyFindings: z.array(z.string().trim()).optional().default([]),
        prescriptionNotes: z.string().trim().max(3000).optional(),
        citationUrl: z.string().trim().max(1000).optional().nullable(),
        driveFileId: z.string().trim().max(250).optional().nullable(),
      })
    )
    .min(1),
});

async function dispatchConciergeWebhook(lead, config = env) {
  const url = String(config?.N8N_CONCIERGE_WEBHOOK_URL || '').trim();
  const secret = String(config?.N8N_WEBHOOK_SECRET || '').trim();
  if (!url || !secret || config?.IS_TEST) {
    return { dispatched: false, reason: 'webhook_not_configured' };
  }

  const body = JSON.stringify({
    event: 'concierge.lead.created',
    timestamp: new Date().toISOString(),
    lead,
  });
  const signature = signWebhookPayload(body, secret);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);

  try {
    const resp = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-SEM-Signature': signature,
      },
      body,
      signal: controller.signal,
    });
    return { dispatched: resp.ok, status: resp.status };
  } catch (err) {
    return { dispatched: false, error: err?.message || 'webhook_error' };
  } finally {
    clearTimeout(timer);
  }
}

function createIntegrationRouter({ config = env, scientificResearchAgent = defaultScientificResearchAgent } = {}) {
  const router = Router();
  const requireN8nKey = createRequireN8nServiceKey(config);

  router.use('/n8n', requireN8nKey);

  // Workflow 01: Sincronización de evidencia científica estandarizada (Markdown/JSON) desde n8n/Drive
  router.post(
    '/n8n/research-sync',
    validate({ body: researchSyncBodySchema }),
    async (req, res, next) => {
      const startedAt = Date.now();
      try {
        const result = await scientificResearchAgent.ingestResearch({
          topic: req.body.topic,
          documents: req.body.documents,
          persist: true,
        });

        if (!config.IS_TEST && config.DATABASE_URL) {
          const pool = getPool();
          await pool.query(
            `INSERT INTO public.integration_logs (integration_name, direction, status, http_status, latency_ms, metadata_json)
             VALUES ('n8n_research_sync', 'inbound', 'success', 200, $1, $2::jsonb)`,
            [Date.now() - startedAt, JSON.stringify({ count: result.documents.length })]
          );
        }

        res.status(200).json({
          dato: {
            synced: result.documents.length,
            documents: result.documents,
          },
        });
      } catch (err) {
        next(err);
      }
    }
  );

  // Workflow 03: Consulta diaria de alertas (ausencias >= 21 días, fin de ciclo y miembros en gracia)
  router.get('/n8n/daily-ops', async (_req, res, next) => {
    const startedAt = Date.now();
    try {
      let absentClients = [];
      let endingCycles = [];
      let graceMembers = [];

      if (!config.IS_TEST && config.DATABASE_URL) {
        const pool = getPool();
        const [absRes, cycRes, grcRes] = await Promise.all([
          pool.query(
            `SELECT cp.id AS client_profile_id, cp.tenant_id, cp.assigned_trainer_id, cp.last_attendance_at, u.full_name
               FROM public.client_profiles cp
               JOIN public.users u ON u.id = cp.user_id
              WHERE cp.deleted_at IS NULL
                AND cp.onboarding_state = 'active'
                AND cp.last_attendance_at <= now() - INTERVAL '21 days'
              LIMIT 100`
          ),
          pool.query(
            `SELECT m.id AS mesocycle_id, m.tenant_id, m.trainer_user_id, m.client_profile_id, m.end_date
               FROM public.mesocycles m
              WHERE m.deleted_at IS NULL
                AND m.approval_status = 'approved_by_trainer'
                AND m.end_date BETWEEN CURRENT_DATE AND CURRENT_DATE + INTERVAL '5 days'
              LIMIT 100`
          ),
          pool.query(
            `SELECT DISTINCT ON (mp.client_profile_id)
                    mp.client_profile_id, mp.tenant_id, mp.period_end, u.email, u.full_name
               FROM public.memberships_payments mp
               JOIN public.client_profiles cp ON cp.id = mp.client_profile_id
               JOIN public.users u ON u.id = cp.user_id
              WHERE mp.status = 'paid'
                AND mp.period_end < CURRENT_DATE
                AND mp.period_end >= CURRENT_DATE - INTERVAL '3 days'
              ORDER BY mp.client_profile_id, mp.period_end DESC
              LIMIT 100`
          ),
        ]);
        absentClients = absRes.rows;
        endingCycles = cycRes.rows;
        graceMembers = grcRes.rows;

        await pool.query(
          `INSERT INTO public.integration_logs (integration_name, direction, status, http_status, latency_ms, metadata_json)
           VALUES ('n8n_daily_ops', 'inbound', 'success', 200, $1, $2::jsonb)`,
          [
            Date.now() - startedAt,
            JSON.stringify({
              absentCount: absentClients.length,
              endingCyclesCount: endingCycles.length,
              graceMembersCount: graceMembers.length,
            }),
          ]
        );
      }

      res.status(200).json({
        dato: {
          generatedAt: new Date().toISOString(),
          absentClients,
          endingCycles,
          graceMembers,
        },
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

module.exports = {
  dispatchConciergeWebhook,
  createIntegrationRouter,
};
