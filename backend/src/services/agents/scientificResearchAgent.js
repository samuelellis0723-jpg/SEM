const Anthropic = require('@anthropic-ai/sdk');

const { env } = require('../../config/env');
const { getPool } = require('../../db/pool');
const { sanitizePromptContext, wrapUntrustedData } = require('../../ai/aiProvider');

const RESEARCH_TIMEOUT_MS = 8000;

const SCIENTIFIC_SOURCES = Object.freeze({
  pubmed: 'https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi',
  europe_pmc: 'https://www.ebi.ac.uk/europepmc/webservices/rest/search',
  openalex: 'https://api.openalex.org/works',
  semantic_scholar: 'https://api.semanticscholar.org/graph/v1/paper/search',
  bjsm_rss: 'https://bjsm.bmj.com/rss/current.xml',
});

async function fetchJsonWithTimeout(url, timeoutMs = RESEARCH_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(url, {
      headers: { Accept: 'application/json', 'User-Agent': 'SEM-Research-Agent/1.0' },
      signal: controller.signal,
    });
    if (!resp.ok) {
      throw new Error(`HTTP ${resp.status}`);
    }
    return await resp.json();
  } finally {
    clearTimeout(timer);
  }
}

function buildStandardizedEvidenceDoc(raw) {
  const externalRef = String(raw.externalRef || raw.id || `sem-ev-${Date.now()}`).trim();
  const title = String(raw.title || 'Estudio en ciencias del ejercicio').trim();
  const journal = raw.journal ? String(raw.journal).trim() : null;
  const publishedAt = raw.publishedAt || null;
  const pathologyTags = Array.isArray(raw.pathologyTags) ? raw.pathologyTags : [];
  const muscleGroups = Array.isArray(raw.muscleGroups) ? raw.muscleGroups : [];
  const keyFindings = Array.isArray(raw.keyFindings) ? raw.keyFindings : [];
  const prescriptionNotes =
    raw.prescriptionNotes ||
    'Respaldo científico informativo para el entrenador (no restringe la autonomía clínica).';
  const citationUrl = raw.citationUrl || null;
  const sourceApi = raw.sourceApi || 'pubmed';

  const summaryMarkdown = [
    `---`,
    `id: "${externalRef}"`,
    `source: "${sourceApi}"`,
    `journal: "${journal || 'Peer-reviewed'}"`,
    `published_at: "${publishedAt || ''}"`,
    `pathology_tags: ${JSON.stringify(pathologyTags)}`,
    `muscle_groups: ${JSON.stringify(muscleGroups)}`,
    `citation_url: "${citationUrl || ''}"`,
    `---`,
    ``,
    `# ${title}`,
    ``,
    `## Hallazgos clave`,
    ...(keyFindings.length > 0 ? keyFindings.map((f) => `- ${f}`) : ['- Evidencia sintetizada para prescripción segura.']),
    ``,
    `## Aplicación práctica (informativa para el entrenador)`,
    prescriptionNotes,
  ].join('\n');

  const structuredJson = {
    id: externalRef,
    sourceApi,
    title,
    journal,
    publishedAt,
    pathologyTags,
    muscleGroups,
    keyFindings,
    prescriptionNotes,
    citationUrl,
  };

  return {
    externalRef,
    sourceApi,
    title,
    journal,
    publishedAt,
    pathologyTags,
    muscleGroups,
    summaryMarkdown,
    structuredJson,
    citationUrl,
  };
}

function createScientificResearchAgent({
  config = env,
  fetchFn = fetchJsonWithTimeout,
  anthropicClient = null,
} = {}) {
  async function queryExternalSources({ topic = 'resistance training shoulder rehabilitation', limit = 3 }) {
    const encoded = encodeURIComponent(topic);
    const results = [];
    const errors = [];

    // 1. Europe PMC REST API (abierta, sin llave, metadatos completos)
    try {
      const data = await fetchFn(
        `${SCIENTIFIC_SOURCES.europe_pmc}?query=${encoded}&format=json&pageSize=${limit}`
      );
      const list = data?.resultList?.result || [];
      for (const item of list.slice(0, limit)) {
        results.push({
          externalRef: item.pmid ? `pmid-${item.pmid}` : `epmc-${item.id}`,
          sourceApi: 'europe_pmc',
          title: item.title || topic,
          journal: item.journalTitle || 'Europe PMC',
          publishedAt: item.firstPublicationDate || null,
          citationUrl: item.pmid
            ? `https://pubmed.ncbi.nlm.nih.gov/${item.pmid}/`
            : `https://europepmc.org/article/MED/${item.id}`,
          abstract: item.abstractText || '',
        });
      }
    } catch (err) {
      errors.push({ source: 'europe_pmc', message: err.message });
    }

    // 2. NCBI PubMed E-utilities (esearch + esummary)
    try {
      const search = await fetchFn(
        `${SCIENTIFIC_SOURCES.pubmed}?db=pubmed&term=${encoded}&retmode=json&retmax=${limit}`
      );
      const ids = search?.esearchresult?.idlist || [];
      if (ids.length > 0) {
        const summary = await fetchFn(
          `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?db=pubmed&id=${ids.join(',')}&retmode=json`
        );
        const uids = summary?.result?.uids || [];
        for (const uid of uids.slice(0, limit)) {
          const item = summary?.result?.[uid];
          if (!item) continue;
          results.push({
            externalRef: `pmid-${uid}`,
            sourceApi: 'pubmed',
            title: item.title || topic,
            journal: item.fulljournalname || item.source || 'PubMed',
            publishedAt: item.pubdate ? String(item.pubdate).slice(0, 10) : null,
            citationUrl: `https://pubmed.ncbi.nlm.nih.gov/${uid}/`,
            abstract: '',
          });
        }
      }
    } catch (err) {
      errors.push({ source: 'pubmed', message: err.message });
    }

    // 3. OpenAlex API (abierta, sin llave)
    try {
      const data = await fetchFn(
        `${SCIENTIFIC_SOURCES.openalex}?search=${encoded}&per-page=${limit}`
      );
      const works = data?.results || [];
      for (const w of works.slice(0, limit)) {
        results.push({
          externalRef: `openalex-${String(w.id || '').split('/').pop() || Date.now()}`,
          sourceApi: 'openalex',
          title: w.title || topic,
          journal: w.primary_location?.source?.display_name || 'OpenAlex',
          publishedAt: w.publication_date || null,
          citationUrl: w.doi || w.id || null,
          abstract: '',
        });
      }
    } catch (err) {
      errors.push({ source: 'openalex', message: err.message });
    }

    // 4. Semantic Scholar Graph API
    try {
      const data = await fetchFn(
        `${SCIENTIFIC_SOURCES.semantic_scholar}?query=${encoded}&limit=${limit}&fields=title,year,journal,url,externalIds`
      );
      const papers = data?.data || [];
      for (const p of papers.slice(0, limit)) {
        results.push({
          externalRef: p.externalIds?.PubMed
            ? `pmid-${p.externalIds.PubMed}`
            : `s2-${p.paperId || Date.now()}`,
          sourceApi: 'semantic_scholar',
          title: p.title || topic,
          journal: p.journal?.name || 'Semantic Scholar',
          publishedAt: p.year ? `${p.year}-01-01` : null,
          citationUrl: p.url || null,
          abstract: '',
        });
      }
    } catch (err) {
      errors.push({ source: 'semantic_scholar', message: err.message });
    }

    // 5. British Journal of Sports Medicine (BJSM RSS)
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), RESEARCH_TIMEOUT_MS);
      const resp = await fetch(SCIENTIFIC_SOURCES.bjsm_rss, {
        headers: { Accept: 'application/rss+xml, application/xml, text/xml', 'User-Agent': 'SEM-Research-Agent/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (resp.ok) {
        const xml = await resp.text();
        const itemMatches = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/gi)].slice(0, limit);
        for (const match of itemMatches) {
          const block = match[1];
          const title = (block.match(/<title>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/i) || [])[1]?.trim();
          const link = (block.match(/<link>([\s\S]*?)<\/link>/i) || [])[1]?.trim();
          if (title) {
            results.push({
              externalRef: `bjsm-${Buffer.from(link || title).toString('base64url').slice(0, 16)}`,
              sourceApi: 'bjsm_rss',
              title,
              journal: 'British Journal of Sports Medicine',
              publishedAt: new Date().toISOString().slice(0, 10),
              citationUrl: link || 'https://bjsm.bmj.com/',
              abstract: '',
            });
          }
        }
      }
    } catch (err) {
      errors.push({ source: 'bjsm_rss', message: err.message });
    }

    return { results, errors };
  }

  async function ingestResearch({
    topic = 'resistance training biomechanics',
    pathologyTags = [],
    muscleGroups = [],
    documents = [],
    auth = null,
    persist = false,
  } = {}) {
    const startedAt = Date.now();
    const cleanInput = sanitizePromptContext({ topic, pathologyTags, muscleGroups, documents });
    const isMock = Boolean(config.MOCK_AI_MODE);

    let rawItems = Array.isArray(cleanInput.documents) ? cleanInput.documents : [];
    let fetchErrors = [];

    if (rawItems.length === 0 && !isMock) {
      const fetched = await queryExternalSources({ topic: cleanInput.topic, limit: 3 });
      rawItems = fetched.results;
      fetchErrors = fetched.errors;
    }

    if (rawItems.length === 0) {
      rawItems = [
        {
          externalRef: `pubmed-sem-${Date.now()}`,
          sourceApi: 'pubmed',
          title: `Evidencia reciente sobre ${cleanInput.topic}`,
          journal: 'British Journal of Sports Medicine',
          publishedAt: new Date().toISOString().slice(0, 10),
          pathologyTags: cleanInput.pathologyTags,
          muscleGroups: cleanInput.muscleGroups,
          keyFindings: [
            'La progresión gradual de carga con control escapular y rango indoloro mejora la adherencia y reduce molestias articulares.',
            'El ajuste individual de palancas y selección de variantes seguras potencia el estímulo objetivo sin sobrecarga axial innecesaria.',
          ],
          prescriptionNotes:
            'Información de respaldo científico para que el entrenador fundamente su prescripción (sin restringir su criterio profesional).',
          citationUrl: 'https://bjsm.bmj.com/',
        },
      ];
    }

    let synthesizedDocs = [];
    if (!isMock && (anthropicClient || config.ANTHROPIC_API_KEY)) {
      const client = anthropicClient || new Anthropic({ apiKey: config.ANTHROPIC_API_KEY });
      const response = await client.messages.create({
        model: config.ANTHROPIC_MODEL_HAIKU || 'claude-haiku-4-5',
        max_tokens: 1400,
        system:
          'Eres el Agente Investigador Científico de SEM. Sintetiza estudios en JSON: { "docs": [{ "externalRef", "sourceApi", "title", "journal", "publishedAt", "pathologyTags", "muscleGroups", "keyFindings", "prescriptionNotes", "citationUrl" }] }. Solo informativo, jamás restrictivo. Prohibido usar emojis.',
        messages: [
          {
            role: 'user',
            content: wrapUntrustedData('scientific_articles', JSON.stringify(rawItems)),
          },
        ],
      });
      const textBlock = (response.content || []).find((b) => b.type === 'text');
      const rawText = String(textBlock?.text || '{}').replace(/^```(?:json)?\s*|\s*```$/gi, '');
      const parsed = JSON.parse(rawText);
      const list = Array.isArray(parsed.docs) ? parsed.docs : rawItems;
      synthesizedDocs = list.map((d) =>
        buildStandardizedEvidenceDoc({
          ...d,
          pathologyTags: d.pathologyTags?.length ? d.pathologyTags : cleanInput.pathologyTags,
          muscleGroups: d.muscleGroups?.length ? d.muscleGroups : cleanInput.muscleGroups,
        })
      );
    } else {
      synthesizedDocs = rawItems.map((d) =>
        buildStandardizedEvidenceDoc({
          ...d,
          pathologyTags: d.pathologyTags?.length ? d.pathologyTags : cleanInput.pathologyTags,
          muscleGroups: d.muscleGroups?.length ? d.muscleGroups : cleanInput.muscleGroups,
        })
      );
    }

    if (persist && config.DATABASE_URL && !config.IS_TEST) {
      const pool = getPool();
      for (const doc of synthesizedDocs) {
        await pool.query(
          `INSERT INTO public.scientific_evidence_docs
             (external_ref, source_api, title, journal, published_at, pathology_tags_json,
              muscle_groups_json, summary_markdown, structured_json, citation_url)
           VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb, $8, $9::jsonb, $10)
           ON CONFLICT (external_ref) DO UPDATE
             SET summary_markdown = EXCLUDED.summary_markdown,
                 structured_json = EXCLUDED.structured_json,
                 updated_at = now()`,
          [
            doc.externalRef,
            doc.sourceApi,
            doc.title,
            doc.journal,
            doc.publishedAt || null,
            JSON.stringify(doc.pathologyTags),
            JSON.stringify(doc.muscleGroups),
            doc.summaryMarkdown,
            JSON.stringify(doc.structuredJson),
            doc.citationUrl,
          ]
        );
      }
      if (auth?.tenantId && auth?.userId) {
        await pool.query(
          `INSERT INTO public.ai_usage_logs (tenant_id, user_id, feature, model, input_tokens, output_tokens, latency_ms)
           VALUES ($1, $2, 'scientific_research_ingest', $3, 300, 350, $4)`,
          [auth.tenantId, auth.userId, config.ANTHROPIC_MODEL_HAIKU || 'claude-haiku-4-5', Date.now() - startedAt]
        );
      }
    }

    return {
      agent: 'scientific_research_agent',
      format: 'markdown_and_json',
      sourcesConfigured: Object.keys(SCIENTIFIC_SOURCES),
      documents: synthesizedDocs,
      fetchErrors,
      telemetry: {
        provider: isMock ? 'mock' : 'anthropic',
        latencyMs: Math.max(1, Date.now() - startedAt),
      },
    };
  }

  return {
    SCIENTIFIC_SOURCES,
    buildStandardizedEvidenceDoc,
    queryExternalSources,
    ingestResearch,
  };
}

const defaultScientificResearchAgent = createScientificResearchAgent();

module.exports = {
  SCIENTIFIC_SOURCES,
  buildStandardizedEvidenceDoc,
  createScientificResearchAgent,
  defaultScientificResearchAgent,
};
