const fs = require('fs');
const path = require('path');
const Anthropic = require('@anthropic-ai/sdk');

const { env } = require('../../config/env');
const { getPool } = require('../../db/pool');
const { sanitizePromptContext, wrapUntrustedData } = require('../../ai/aiProvider');

const BIOMECHANICS_DOCS_DIR = path.resolve(__dirname, '../../../../cerebro/02-Biomecanica-y-Evaluacion');
const EXERCISES_CATALOG_PATH = path.resolve(__dirname, '../../data/exercises-catalog.json');

function tokenize(text) {
  return String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 3);
}

function loadLocalKnowledgeCorpus() {
  const docs = [];

  if (fs.existsSync(BIOMECHANICS_DOCS_DIR)) {
    for (const file of fs.readdirSync(BIOMECHANICS_DOCS_DIR)) {
      if (!file.endsWith('.md') || file === 'README.md') continue;
      const fullPath = path.join(BIOMECHANICS_DOCS_DIR, file);
      const raw = fs.readFileSync(fullPath, 'utf8');
      const titleMatch = raw.match(/^#\s+(.+)$/m);
      docs.push({
        id: `sem-doc:${file}`,
        source: 'sem_biomechanics_vault',
        title: titleMatch ? titleMatch[1].trim() : file.replace(/\.md$/, ''),
        reference: `cerebro/02-Biomecanica-y-Evaluacion/${file}`,
        url: null,
        content: raw.slice(0, 2800),
      });
    }
  }

  if (fs.existsSync(EXERCISES_CATALOG_PATH)) {
    try {
      const catalog = JSON.parse(fs.readFileSync(EXERCISES_CATALOG_PATH, 'utf8'));
      for (const ex of catalog) {
        docs.push({
          id: `exercise:${ex.slug}`,
          source: 'sem_exercises_catalog',
          title: `${ex.name_es} (${ex.name_en})`,
          reference: `exercises_catalog/${ex.slug}`,
          url: null,
          content: `Patrón: ${ex.movement_pattern}. Grupo muscular: ${ex.primary_muscle_group}. Equipo: ${ex.equipment_type}. Contraindicaciones: ${(ex.contraindications_json || []).join(', ')}. Palancas: ${(ex.lever_tags_json || []).join(', ')}.`,
        });
      }
    } catch {
      // ignore parse error
    }
  }

  return docs;
}

function rankDocuments(query, corpus, topK = 4) {
  const qTokens = new Set(tokenize(query));
  const scored = corpus.map((doc) => {
    const textTokens = tokenize(`${doc.title} ${doc.content}`);
    let score = 0;
    for (const t of textTokens) {
      if (qTokens.has(t)) score += 1;
    }
    return { doc, score };
  });
  scored.sort((a, b) => b.score - a.score);
  const top = scored.filter((s) => s.score > 0).slice(0, topK);
  return (top.length > 0 ? top : scored.slice(0, Math.min(2, scored.length))).map((s) => s.doc);
}

function createBiomechanicalRagAgent({ config = env, anthropicClient = null } = {}) {
  const localCorpus = loadLocalKnowledgeCorpus();

  async function loadScientificEvidenceFromDb() {
    if (config.IS_TEST || !config.DATABASE_URL) return [];
    try {
      const pool = getPool();
      const { rows } = await pool.query(
        `SELECT external_ref, source_api, title, journal, summary_markdown, citation_url
           FROM public.scientific_evidence_docs
          WHERE review_status = 'published'
          ORDER BY updated_at DESC
          LIMIT 50`
      );
      return rows.map((r) => ({
        id: r.external_ref,
        source: r.source_api,
        title: r.title,
        reference: r.journal ? `${r.journal} (${r.external_ref})` : r.external_ref,
        url: r.citation_url || null,
        content: r.summary_markdown,
      }));
    } catch {
      return [];
    }
  }

  async function answerQuestion({ question, clientContext = {}, auth = null } = {}) {
    const startedAt = Date.now();
    const clean = sanitizePromptContext({ question, clientContext });
    const dbEvidence = await loadScientificEvidenceFromDb();
    const corpus = [...dbEvidence, ...localCorpus];
    const retrieved = rankDocuments(clean.question, corpus, 4);

    const sources = retrieved.map((d) => ({
      id: d.id,
      source: d.source,
      title: d.title,
      reference: d.reference,
      url: d.url,
      excerpt: d.content.replace(/\s+/g, ' ').trim().slice(0, 220),
    }));

    const isMock = Boolean(config.MOCK_AI_MODE);
    let answer = '';

    if (!isMock && (anthropicClient || config.ANTHROPIC_API_KEY)) {
      const client = anthropicClient || new Anthropic({ apiKey: config.ANTHROPIC_API_KEY });
      const response = await client.messages.create({
        model: config.ANTHROPIC_MODEL_SONNET || 'claude-sonnet-4-5',
        max_tokens: 900,
        system:
          'Eres el Agente RAG Biomecánico y Científico de SEM. Responde basándote en las fuentes entregadas, explica el porqué biomecánico con claridad y cita explícitamente las fuentes. Nota: tu rol es informativo de apoyo, jamás restringes decisiones del entrenador.',
        messages: [
          {
            role: 'user',
            content: [
              wrapUntrustedData('rag_question', clean.question),
              JSON.stringify({ clientContext: clean.clientContext, sources }),
            ].join('\n'),
          },
        ],
      });
      const textBlock = (response.content || []).find((b) => b.type === 'text');
      answer = textBlock?.text || '';
    } else {
      const refsText = sources.map((s) => `${s.title} [${s.reference}]`).join('; ');
      answer = `Con base en el conocimiento biomecánico y evidencia registrada en SEM (${refsText}), se recomienda priorizar variantes que respeten las palancas corporales y comodidad articular del cliente, ajustando progresivamente carga y volumen bajo supervisión del entrenador titular.`;
    }

    if (!config.IS_TEST && config.DATABASE_URL && auth?.tenantId && auth?.userId) {
      try {
        const pool = getPool();
        await pool.query(
          `INSERT INTO public.ai_usage_logs (tenant_id, user_id, feature, model, input_tokens, output_tokens, latency_ms)
           VALUES ($1, $2, 'rag_biomechanics', $3, 320, 260, $4)`,
          [auth.tenantId, auth.userId, config.ANTHROPIC_MODEL_SONNET || 'claude-sonnet-4-5', Date.now() - startedAt]
        );
      } catch {
        // non-blocking telemetry
      }
    }

    return {
      agent: 'biomechanical_rag_agent',
      advisoryOnly: true,
      answer,
      sources,
      telemetry: {
        provider: isMock ? 'mock' : 'anthropic',
        latencyMs: Math.max(1, Date.now() - startedAt),
      },
    };
  }

  return {
    answerQuestion,
    loadLocalKnowledgeCorpus,
  };
}

const defaultBiomechanicalRagAgent = createBiomechanicalRagAgent();

module.exports = {
  createBiomechanicalRagAgent,
  defaultBiomechanicalRagAgent,
};
