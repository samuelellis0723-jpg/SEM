-- 0012_agentic_memory_sources.down.sql

DROP INDEX IF EXISTS public.idx_scientific_evidence_active_prescription;

ALTER TABLE public.scientific_evidence_docs
  DROP COLUMN IF EXISTS raw_content_text,
  DROP COLUMN IF EXISTS file_size_bytes,
  DROP COLUMN IF EXISTS mime_type,
  DROP COLUMN IF EXISTS file_name,
  DROP COLUMN IF EXISTS is_active_in_prescription,
  DROP COLUMN IF EXISTS source_type;

ALTER TABLE public.scientific_evidence_docs
  DROP CONSTRAINT IF EXISTS scientific_evidence_docs_source_api_check;

ALTER TABLE public.scientific_evidence_docs
  ADD CONSTRAINT scientific_evidence_docs_source_api_check CHECK (
    source_api IN ('pubmed', 'europe_pmc', 'semantic_scholar', 'openalex', 'bjsm_rss', 'sem_internal')
  );
