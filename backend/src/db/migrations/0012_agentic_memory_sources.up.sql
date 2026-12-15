-- 0012_agentic_memory_sources.up.sql
-- Memoria Agéntica multi-formato estilo NotebookLM (PDF, Markdown, PPTX, enlaces web, texto)
-- + interruptor granular is_active_in_prescription para Copiloto IA, Generador de Mesociclos y RAG.

ALTER TABLE public.scientific_evidence_docs
  DROP CONSTRAINT IF EXISTS scientific_evidence_docs_source_api_check;

ALTER TABLE public.scientific_evidence_docs
  ADD CONSTRAINT scientific_evidence_docs_source_api_check CHECK (
    source_api IN (
      'pubmed',
      'europe_pmc',
      'semantic_scholar',
      'openalex',
      'bjsm_rss',
      'sem_internal',
      'upload_pdf',
      'upload_markdown',
      'upload_pptx',
      'web_url',
      'manual_text'
    )
  );

ALTER TABLE public.scientific_evidence_docs
  ADD COLUMN IF NOT EXISTS source_type TEXT NOT NULL DEFAULT 'scientific_api'
    CHECK (source_type IN ('scientific_api', 'pdf', 'markdown', 'pptx', 'web_url', 'text')),
  ADD COLUMN IF NOT EXISTS is_active_in_prescription BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS file_name TEXT NULL,
  ADD COLUMN IF NOT EXISTS mime_type TEXT NULL,
  ADD COLUMN IF NOT EXISTS file_size_bytes INT NULL CHECK (file_size_bytes IS NULL OR file_size_bytes >= 0),
  ADD COLUMN IF NOT EXISTS raw_content_text TEXT NULL;

CREATE INDEX IF NOT EXISTS idx_scientific_evidence_active_prescription
  ON public.scientific_evidence_docs (review_status, is_active_in_prescription, updated_at DESC);
