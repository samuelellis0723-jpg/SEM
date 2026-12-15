const fs = require('fs');
const path = require('path');
const Anthropic = require('@anthropic-ai/sdk');

const { env } = require('../../config/env');
const { getPool } = require('../../db/pool');
const { sanitizePromptContext, stripEmojis, wrapUntrustedData } = require('../../ai/aiProvider');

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

  async function loadScientificEvidenceFromDb({ sourceIds = null } = {}) {
    if (config.IS_TEST || !config.DATABASE_URL) return [];
    try {
      const pool = getPool();
      const params = [];
      let filterSql = `WHERE review_status = 'published' AND is_active_in_prescription = true`;
      if (Array.isArray(sourceIds) && sourceIds.length > 0) {
        params.push(sourceIds);
        filterSql = `WHERE id = ANY($1::uuid[])`;
      }
      const { rows } = await pool.query(
        `SELECT id, external_ref, source_api, source_type, title, journal, summary_markdown,
                raw_content_text, citation_url, pathology_tags_json, muscle_groups_json
           FROM public.scientific_evidence_docs
           ${filterSql}
          ORDER BY updated_at DESC
          LIMIT 60`,
        params
      );
      return rows.map((r) => ({
        dbId: r.id,
        id: r.external_ref,
        source: r.source_api,
        sourceType: r.source_type || 'scientific_api',
        title: r.title,
        reference: r.journal ? `${r.journal} (${r.external_ref})` : r.external_ref,
        url: r.citation_url || null,
        tags: [...(r.pathology_tags_json || []), ...(r.muscle_groups_json || [])],
        content: [r.summary_markdown, r.raw_content_text ? String(r.raw_content_text).slice(0, 1200) : '']
          .filter(Boolean)
          .join('\n\n'),
      }));
    } catch {
      return [];
    }
  }

  async function retrieveEvidenceForPrescription({ queryText = '', topK = 4, sourceIds = null } = {}) {
    const dbEvidence = await loadScientificEvidenceFromDb({ sourceIds });
    if (dbEvidence.length === 0 && !queryText) return [];
    const corpus = dbEvidence.length > 0 ? [...dbEvidence, ...localCorpus] : localCorpus;
    const ranked = rankDocuments(queryText || 'biomechanics resistance training', corpus, topK);
    return ranked.map((d) => ({
      id: d.id,
      source: d.source,
      title: d.title,
      reference: d.reference,
      url: d.url || null,
      excerpt: String(d.content || '').replace(/\s+/g, ' ').trim().slice(0, 650),
    }));
  }

  async function answerQuestion({ question, clientContext = {}, sourceIds = null, auth = null } = {}) {
    const startedAt = Date.now();
    const clean = sanitizePromptContext({ question, clientContext });
    const dbEvidence = await loadScientificEvidenceFromDb({ sourceIds });
    const corpus = Array.isArray(sourceIds) && sourceIds.length > 0 ? dbEvidence : [...dbEvidence, ...localCorpus];
    const retrieved = rankDocuments(clean.question, corpus, 5);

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

    let usedModel = config.ANTHROPIC_MODEL_SONNET || 'claude-sonnet-4-6';
    if (!isMock && (anthropicClient || config.ANTHROPIC_API_KEY)) {
      const client = anthropicClient || new Anthropic({ apiKey: config.ANTHROPIC_API_KEY });
      const requestPayload = {
        max_tokens: 1200,
        system:
          'Eres el Agente RAG Biomecánico y Científico de SEM. Responde en español claro y conciso en Markdown limpio (usa **negrita** para conceptos clave, subtítulos ### y listas con -, sin emojis ni tablas complejas), basándote en las fuentes entregadas, explicando el porqué biomecánico y citando las fuentes [1], [2]. Nota: tu rol es informativo de apoyo, jamás restringes decisiones del entrenador.',
        messages: [
          {
            role: 'user',
            content: [
              wrapUntrustedData('rag_question', clean.question),
              JSON.stringify({ clientContext: clean.clientContext, sources }),
            ].join('\n'),
          },
        ],
      };
      let response;
      try {
        response = await client.messages.create({ model: usedModel, ...requestPayload });
      } catch (err) {
        if (err?.status === 404 || err?.error?.type === 'not_found_error') {
          usedModel = config.ANTHROPIC_MODEL_HAIKU || 'claude-haiku-4-5';
          response = await client.messages.create({ model: usedModel, ...requestPayload });
        } else {
          throw err;
        }
      }
      const textBlock = (response.content || []).find((b) => b.type === 'text');
      answer = stripEmojis(textBlock?.text || '');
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
          [auth.tenantId, auth.userId, usedModel, Date.now() - startedAt]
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
    retrieveEvidenceForPrescription,
    loadLocalKnowledgeCorpus,
  };
}

const defaultBiomechanicalRagAgent = createBiomechanicalRagAgent();

module.exports = {
  createBiomechanicalRagAgent,
  defaultBiomechanicalRagAgent,
};
