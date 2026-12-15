const Anthropic = require('@anthropic-ai/sdk');

const { env } = require('../../config/env');
const { getPool } = require('../../db/pool');
const { sanitizePromptContext, stripEmojis } = require('../../ai/aiProvider');

function createRetentionAnalystAgent({ config = env, anthropicClient = null } = {}) {
  async function generateRetentionBrief({ metrics = {}, auth = null } = {}) {
    const startedAt = Date.now();
    // Solo agregados numéricos anónimos: cero PII.
    const clean = sanitizePromptContext({
      totalClients: Number(metrics.totalClients ?? metrics.total_clients ?? 0),
      active7d: Number(metrics.active7d ?? metrics.active_7d ?? 0),
      absent21dPlus: Number(metrics.absent21dPlus ?? metrics.absent_21d_plus ?? 0),
      graceMembers: Number(metrics.graceMembers ?? 0),
      openMachineReports: Number(metrics.openMachineReports ?? 0),
    });

    const isMock = Boolean(config.MOCK_AI_MODE);
    let recommendations = [];
    let summary = '';

    if (!isMock && (anthropicClient || config.ANTHROPIC_API_KEY)) {
      const client = anthropicClient || new Anthropic({ apiKey: config.ANTHROPIC_API_KEY });
      const response = await client.messages.create({
        model: config.ANTHROPIC_MODEL_HAIKU || 'claude-haiku-4-5',
        max_tokens: 700,
        system:
          'Eres el Agente Analista de Retención de SEM. Recibes métricas agregadas anónimas (sin PII) y devuelves JSON: { "summary": "...", "recommendations": ["...", "...", "..."] }. Prohibido usar emojis.',
        messages: [{ role: 'user', content: JSON.stringify(clean) }],
      });
      const textBlock = (response.content || []).find((b) => b.type === 'text');
      const rawText = String(textBlock?.text || '{}').replace(/^```(?:json)?\s*|\s*```$/gi, '');
      const parsed = JSON.parse(rawText);
      summary = stripEmojis(parsed.summary || 'Resumen operativo generado.');
      recommendations = Array.isArray(parsed.recommendations)
        ? parsed.recommendations.slice(0, 3).map((r) => stripEmojis(r))
        : [];
    } else {
      const retentionPct =
        clean.totalClients > 0
          ? Math.round(((clean.totalClients - clean.absent21dPlus) / clean.totalClients) * 100)
          : 100;
      summary = `Retención estimada en ${retentionPct}% (${clean.active7d} activos últimos 7 días, ${clean.absent21dPlus} con ≥ 21 días ausentes).`;
      recommendations = [
        `Priorizar seguimiento de entrenadores sobre los ${clean.absent21dPlus} clientes con ≥ 21 días sin asistencia usando propuestas de readaptación.`,
        `Dar recordatorio manual preventivo a los ${clean.graceMembers} miembros en período de gracia antes del bloqueo de QR.`,
        `Resolver los ${clean.openMachineReports} reportes abiertos de máquinas para evitar cuellos de botella en horas pico.`,
      ];
    }

    if (!config.IS_TEST && config.DATABASE_URL && auth?.tenantId && auth?.userId) {
      try {
        const pool = getPool();
        await pool.query(
          `INSERT INTO public.ai_usage_logs (tenant_id, user_id, feature, model, input_tokens, output_tokens, latency_ms)
           VALUES ($1, $2, 'retention_analyst', $3, 180, 210, $4)`,
          [auth.tenantId, auth.userId, config.ANTHROPIC_MODEL_HAIKU || 'claude-haiku-4-5', Date.now() - startedAt]
        );
      } catch {
        // non-blocking
      }
    }

    return {
      agent: 'retention_analyst_agent',
      summary,
      recommendations,
      metricsAnalyzed: clean,
      telemetry: {
        provider: isMock ? 'mock' : 'anthropic',
        latencyMs: Math.max(1, Date.now() - startedAt),
      },
    };
  }

  return {
    generateRetentionBrief,
  };
}

const defaultRetentionAnalystAgent = createRetentionAnalystAgent();

module.exports = {
  createRetentionAnalystAgent,
  defaultRetentionAnalystAgent,
};
