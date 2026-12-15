-- 0011_super_admin_prospects_and_research_review.down.sql

DROP TABLE IF EXISTS public.super_admin_prospects;

DROP INDEX IF EXISTS public.idx_scientific_evidence_docs_review_status;

ALTER TABLE public.scientific_evidence_docs
  DROP COLUMN IF EXISTS reviewed_at,
  DROP COLUMN IF EXISTS reviewed_by_user_id,
  DROP COLUMN IF EXISTS review_status;
