const Anthropic = require('@anthropic-ai/sdk');

const { env } = require('../../config/env');
const { withTenantTransaction } = require('../../db/pool');
const { stripEmojis, wrapUntrustedData } = require('../../ai/aiProvider');

function parseJsonSafe(rawText) {
  const trimmed = String(rawText || '').trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  try {
    return JSON.parse(candidate);
  } catch {
    const first = candidate.indexOf('{');
    const last = candidate.lastIndexOf('}');
    if (first !== -1 && last > first) {
      return JSON.parse(candidate.slice(first, last + 1));
    }
    return {};
  }
}

function buildFallbackProspects({ prospectType = 'all', city = 'San José', country = 'Costa Rica', count = 3 } = {}) {
  const templates = [
    {
      name: `Estudio Fuerza ${city}`,
      prospectType: 'gym_b2b',
      city,
      country,
      estimatedClients: 185,
      estimatedTrainers: 6,
      matchScore: 94,
      contactEmail: `contacto@estudiofuerza-${city.toLowerCase().replace(/[^a-z0-9]/g, '')}.cr`,
      contactWhatsapp: '+506 8824-1102',
      instagramHandle: `@estudiofuerza.${city.toLowerCase().replace(/[^a-z0-9]/g, '')}`,
      websiteUrl: 'https://estudiofuerza.cr',
      aiReasons: [
        'Opera con entrenadores en piso y ofrece evaluaciones físicas sin plataforma biomecánica unificada.',
        'Alto encaje para el modelo B2B marca blanca de SEM con control de acceso QR y seguimiento InBody.',
      ],
      aiDraftMessage: `Hola equipo de Estudio Fuerza ${city}, soy Samuel de SEM. Vi que trabajan entrenamiento de fuerza personalizado y queremos mostrarles cómo nuestra plataforma biomecánica con IA y marca blanca ayuda a gimnasios como el suyo a elevar la retención y agilizar la prescripción. ¿Agendamos una demo de 15 min esta semana?`,
    },
    {
      name: `Coach Andrea Solís · Entrenamiento Funcional`,
      prospectType: 'independent_coach',
      city,
      country,
      estimatedClients: 42,
      estimatedTrainers: 1,
      matchScore: 91,
      contactEmail: 'andrea.solis.coach@gmail.com',
      contactWhatsapp: '+506 8711-4490',
      instagramHandle: '@andreasolis.biomecanica',
      websiteUrl: null,
      aiReasons: [
        'Gestiona cartera propia de clientes presenciales e híbridos usando hojas de cálculo y WhatsApp.',
        'Perfil ideal para el espacio independiente SEM con Copiloto IA, ficha clínica y PWA para sus clientes.',
      ],
      aiDraftMessage: `Hola Andrea, soy Samuel de SEM. Me gustó mucho tu enfoque técnico en entrenamiento y salud articular. Creamos SEM para que coaches independientes como tú puedan prescribir rutinas biomecánicas en minutos y entregar a sus clientes una app limpia sin perder criterio clínico. ¿Te muestro cómo funciona en 10 min?`,
    },
    {
      name: `Centro Atlético ${city} Lab`,
      prospectType: 'gym_b2b',
      city,
      country,
      estimatedClients: 310,
      estimatedTrainers: 9,
      matchScore: 89,
      contactEmail: `direccion@atleticolab-${city.toLowerCase().replace(/[^a-z0-9]/g, '')}.cr`,
      contactWhatsapp: '+506 8940-3318',
      instagramHandle: '@atleticolab.cr',
      websiteUrl: 'https://atleticolab.cr',
      aiReasons: [
        'Cuenta con múltiples entrenadores y foco en readaptación deportiva, donde el RAG científico de SEM aporta diferenciación inmediata.',
        'Potencial para plan multi-sede con recepción kiosco y analítica de retención.',
      ],
      aiDraftMessage: `Hola equipo de Centro Atlético ${city} Lab, soy Samuel, founder de SEM. Desarrollamos una plataforma de prescripción biomecánica con marca blanca propia para centros deportivos que combinan fuerza y readaptación. Me encantaría enseñarles una demo rápida enfocada en su operación. ¿Qué día les queda mejor?`,
    },
    {
      name: `Coach Diego Mora · Fuerza e Hipertrofia`,
      prospectType: 'independent_coach',
      city,
      country,
      estimatedClients: 35,
      estimatedTrainers: 1,
      matchScore: 87,
      contactEmail: 'diegomora.training@gmail.com',
      contactWhatsapp: '+506 8652-9014',
      instagramHandle: '@diegomora.strength',
      websiteUrl: null,
      aiReasons: [
        'Publica contenido educativo sobre técnica y progresión de cargas; valora respaldo científico verificable.',
        'Puede migrar sus rutinas desde Excel en minutos usando el importador IA de SEM.',
      ],
      aiDraftMessage: `Hola Diego, soy Samuel de SEM. Vi tu trabajo en fuerza e hipertrofia y creo que SEM te puede ahorrar horas cada semana: incluye importación desde Excel, Copiloto IA con InBody/mediciones y respaldo científico en vivo. ¿Te paso un acceso de prueba?`,
    },
  ];

  const filtered =
    prospectType === 'all'
      ? templates
      : templates.filter((item) => item.prospectType === prospectType);

  return filtered.slice(0, Math.max(1, Math.min(count, filtered.length)));
}

function createProspectingAgent({ config = env, anthropicClient = null, usageLogger = null } = {}) {
  async function recordAiUsage({
    auth = null,
    provider = 'mock',
    model = 'mock',
    inputTokens = 0,
    outputTokens = 0,
    latencyMs = 1,
    status = 'success',
  }) {
    const normalizedProvider = provider === 'anthropic' ? 'anthropic' : 'mock';
    const normalizedStatus = status === 'error' ? 'error' : 'success';
    const estimatedCostUsd =
      normalizedProvider === 'anthropic'
        ? Number(((inputTokens * 0.0000008 + outputTokens * 0.000004)).toFixed(6))
        : 0;

    const entry = {
      feature: 'prospecting_agent',
      provider: normalizedProvider,
      model: model || config.ANTHROPIC_MODEL_HAIKU || 'claude-haiku-4-5',
      inputTokens: Math.max(0, Math.round(Number(inputTokens) || 0)),
      outputTokens: Math.max(0, Math.round(Number(outputTokens) || 0)),
      estimatedCostUsd,
      latencyMs: Math.max(1, Math.round(Number(latencyMs) || 1)),
      status: normalizedStatus,
    };

    if (typeof usageLogger === 'function') {
      try {
        await usageLogger({ auth, ...entry });
      } catch {
        // Telemetría no bloqueante
      }
      return;
    }

    if (config.IS_TEST || !config.DATABASE_URL) {
      return;
    }

    const dbCtx = {
      userId: auth?.userId || null,
      tenantId: auth?.tenantId || null,
      role: auth?.role || 'platform_super_admin',
      branchId: auth?.branchId || null,
      isSuperAdmin: Boolean(auth?.isSuperAdmin || auth?.role === 'platform_super_admin' || !auth?.tenantId),
    };

    try {
      await withTenantTransaction(dbCtx, async (client) => {
        let resolvedTenantId = dbCtx.tenantId;
        if (!resolvedTenantId) {
          const { rows } = await client.query(
            `SELECT id FROM public.tenants ORDER BY created_at ASC LIMIT 1`
          );
          resolvedTenantId = rows[0]?.id || null;
        }
        if (!resolvedTenantId) return;

        await client.query(
          `INSERT INTO public.ai_usage_logs
             (tenant_id, user_id, feature, provider, model, input_tokens, output_tokens,
              estimated_cost_usd, latency_ms, status)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
          [
            resolvedTenantId,
            dbCtx.userId,
            entry.feature,
            entry.provider,
            entry.model,
            entry.inputTokens,
            entry.outputTokens,
            entry.estimatedCostUsd,
            entry.latencyMs,
            entry.status,
          ]
        );
      });
    } catch {
      // Telemetría no bloqueante (nunca interrumpe el flujo de prospección ni viola RLS)
    }
  }

  async function discoverProspects({
    auth = null,
    prospectType = 'all',
    city = 'San José',
    country = 'Costa Rica',
    niche = 'entrenamiento de fuerza, biomecánica y salud',
    count = 3,
  } = {}) {
    const startedAt = Date.now();
    const safeCount = Math.max(1, Math.min(Number(count) || 3, 6));
    const model = config.ANTHROPIC_MODEL_HAIKU || 'claude-haiku-4-5';
    const isMock = config.MOCK_AI_MODE || config.IS_TEST || (!anthropicClient && !config.ANTHROPIC_API_KEY);

    if (isMock) {
      const items = buildFallbackProspects({ prospectType, city, country, count: safeCount });
      const latencyMs = Math.max(1, Date.now() - startedAt);
      await recordAiUsage({
        auth,
        provider: 'mock',
        model,
        inputTokens: 210,
        outputTokens: 320,
        latencyMs,
        status: 'success',
      });
      return {
        agent: 'prospecting_agent',
        provider: 'mock',
        items,
        telemetry: { provider: 'mock', model, latencyMs },
      };
    }

    try {
      const client = anthropicClient || new Anthropic({ apiKey: config.ANTHROPIC_API_KEY });
      const response = await client.messages.create({
        model,
        max_tokens: 1800,
        system: [
          'Eres el Agente de Prospección Comercial B2B/B2C de SEM (plataforma SaaS de prescripción biomecánica y marca blanca para gimnasios y entrenadores independientes, fundada por Samuel).',
          'Responde SIEMPRE en JSON válido con la estructura exacta:',
          '{ "prospects": [{ "name": string, "prospectType": "gym_b2b" | "independent_coach", "city": string, "country": string, "estimatedClients": number, "estimatedTrainers": number, "matchScore": number (70-98), "contactEmail": string | null, "contactWhatsapp": string | null, "instagramHandle": string | null, "websiteUrl": string | null, "aiReasons": [string, string], "aiDraftMessage": string }] }',
          'Genera perfiles realistas y accionables para el mercado solicitado, con borradores de mensaje comercial en español cercano, profesional y conciso (firmado por Samuel de SEM). Prohibido usar emojis.',
        ].join('\n'),
        messages: [
          {
            role: 'user',
            content: wrapUntrustedData(
              'prospecting_criteria',
              JSON.stringify({ prospectType, city, country, niche, count: safeCount })
            ),
          },
        ],
      });

      const textBlock = (response.content || []).find((b) => b.type === 'text');
      const parsed = parseJsonSafe(textBlock?.text || '{}');
      const rawList = Array.isArray(parsed.prospects) ? parsed.prospects : [];
      if (rawList.length === 0) {
        throw new Error('Claude no devolvió prospectos válidos.');
      }

      const items = rawList.slice(0, safeCount).map((p) => ({
        name: String(p.name || 'Prospecto SEM').trim().slice(0, 160),
        prospectType: p.prospectType === 'independent_coach' ? 'independent_coach' : 'gym_b2b',
        city: String(p.city || city).trim().slice(0, 80),
        country: String(p.country || country).trim().slice(0, 80),
        estimatedClients: Math.max(5, Math.min(5000, Number(p.estimatedClients) || 60)),
        estimatedTrainers: Math.max(1, Math.min(100, Number(p.estimatedTrainers) || 2)),
        matchScore: Math.max(60, Math.min(99, Math.round(Number(p.matchScore) || 88))),
        contactEmail: p.contactEmail ? String(p.contactEmail).trim().slice(0, 160) : null,
        contactWhatsapp: p.contactWhatsapp ? String(p.contactWhatsapp).trim().slice(0, 40) : null,
        instagramHandle: p.instagramHandle ? String(p.instagramHandle).trim().slice(0, 80) : null,
        websiteUrl: p.websiteUrl ? String(p.websiteUrl).trim().slice(0, 200) : null,
        aiReasons: Array.isArray(p.aiReasons) ? p.aiReasons.map((r) => stripEmojis(r)).slice(0, 4) : [],
        aiDraftMessage: stripEmojis(p.aiDraftMessage || '').slice(0, 1500),
      }));

      const latencyMs = Math.max(1, Date.now() - startedAt);
      const inputTokens = response.usage?.input_tokens ?? 280;
      const outputTokens = response.usage?.output_tokens ?? 450;
      await recordAiUsage({
        auth,
        provider: 'anthropic',
        model,
        inputTokens,
        outputTokens,
        latencyMs,
        status: 'success',
      });

      return {
        agent: 'prospecting_agent',
        provider: 'anthropic',
        items,
        telemetry: { provider: 'anthropic', model, inputTokens, outputTokens, latencyMs },
      };
    } catch (err) {
      console.warn('[prospectingAgent] Fallback activado:', err?.message || err);
      const items = buildFallbackProspects({ prospectType, city, country, count: safeCount });
      const latencyMs = Math.max(1, Date.now() - startedAt);
      await recordAiUsage({
        auth,
        provider: 'mock',
        model,
        inputTokens: 0,
        outputTokens: 0,
        latencyMs,
        status: 'error',
      });
      return {
        agent: 'prospecting_agent',
        provider: 'fallback',
        items,
        telemetry: { provider: 'fallback', model, latencyMs },
      };
    }
  }

  return { discoverProspects };
}

const defaultProspectingAgent = createProspectingAgent();

module.exports = {
  createProspectingAgent,
  defaultProspectingAgent,
  buildFallbackProspects,
};
