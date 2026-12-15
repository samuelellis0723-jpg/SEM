/**
 * Catálogo unificado de los 10 Agentes de IA de SEM dentro de backend/src/services/agents/.
 * Todos validan rol en backend, eliminan PII antes del proveedor y registran en ai_usage_logs.
 */
const { createAiProvider } = require('../../ai/aiProvider');
const { defaultScientificResearchAgent, createScientificResearchAgent } = require('./scientificResearchAgent');
const { defaultBiomechanicalRagAgent, createBiomechanicalRagAgent } = require('./biomechanicalRagAgent');
const { defaultRetentionAnalystAgent, createRetentionAnalystAgent } = require('./retentionAnalystAgent');
const { defaultProspectingAgent, createProspectingAgent } = require('./prospectingAgent');

const AGENT_CATALOG = Object.freeze([
  { id: 'routine_generator', name: 'Generador de Rutina Inicial', endpoint: 'POST /api/v1/ai/routines/generate', roles: ['trainer'] },
  { id: 'copilot_chat', name: 'Copiloto IA bajo demanda', endpoint: 'POST /api/v1/ai/copilot/chat', roles: ['trainer'] },
  { id: 'absence_readaptation', name: 'Readaptación por ausencia ≥ 21 días', endpoint: 'POST /api/v1/ai/routines/readapt', roles: ['trainer'] },
  { id: 'excel_importer', name: 'Emparejador de Rutina Excel', endpoint: 'POST /api/v1/ai/routines/import-excel', roles: ['trainer'] },
  { id: 'inbody_extractor', name: 'Extractor InBody con confirmación humana', endpoint: 'POST /api/v1/ai/inbody/extract', roles: ['trainer', 'client'] },
  { id: 'brand_pdf_extractor', name: 'Extractor Libro de Marca PDF', endpoint: 'POST /api/v1/ai/brand/extract-pdf', roles: ['platform_super_admin'] },
  { id: 'scientific_research_agent', name: 'Agente Investigador Científico Automatizado', endpoint: 'POST /api/v1/ai/research/ingest', roles: ['platform_super_admin'] },
  { id: 'biomechanical_rag_agent', name: 'Agente RAG Biomecánico con Evidencia Científica', endpoint: 'POST /api/v1/ai/rag/biomechanics', roles: ['trainer', 'client', 'company_admin'] },
  { id: 'retention_analyst_agent', name: 'Agente Analista de Retención y Adherencia', endpoint: 'POST /api/v1/ai/analytics/retention-brief', roles: ['company_admin', 'branch_manager'] },
  { id: 'prospecting_agent', name: 'Agente de Prospección Comercial B2B/Coaches', endpoint: 'POST /api/v1/super-admin/prospects/discover', roles: ['platform_super_admin'] },
]);

module.exports = {
  AGENT_CATALOG,
  createAiProvider,
  createScientificResearchAgent,
  defaultScientificResearchAgent,
  createBiomechanicalRagAgent,
  defaultBiomechanicalRagAgent,
  createRetentionAnalystAgent,
  defaultRetentionAnalystAgent,
  createProspectingAgent,
  defaultProspectingAgent,
};
