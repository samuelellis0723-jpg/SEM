-- 0011_super_admin_prospects_and_research_review.up.sql
-- Consola Super-Admin SEM: Prospección IA (leads B2B/Coaches) y curaduría de IA Investigadora.

ALTER TABLE public.scientific_evidence_docs
  ADD COLUMN IF NOT EXISTS review_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (review_status IN ('pending', 'published', 'discarded')),
  ADD COLUMN IF NOT EXISTS reviewed_by_user_id UUID NULL REFERENCES public.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ NULL;

CREATE INDEX IF NOT EXISTS idx_scientific_evidence_docs_review_status
  ON public.scientific_evidence_docs (review_status, updated_at DESC);

CREATE TABLE IF NOT EXISTS public.super_admin_prospects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  prospect_type TEXT NOT NULL CHECK (prospect_type IN ('gym_b2b', 'independent_coach')),
  city TEXT NOT NULL DEFAULT 'San José',
  country TEXT NOT NULL DEFAULT 'Costa Rica',
  estimated_clients INT NOT NULL DEFAULT 50 CHECK (estimated_clients >= 0),
  estimated_trainers INT NOT NULL DEFAULT 1 CHECK (estimated_trainers >= 0),
  match_score SMALLINT NOT NULL DEFAULT 85 CHECK (match_score BETWEEN 0 AND 100),
  stage TEXT NOT NULL DEFAULT 'discovered' CHECK (
    stage IN ('discovered', 'contacted', 'demo', 'converted', 'discarded')
  ),
  contact_email TEXT NULL,
  contact_whatsapp TEXT NULL,
  instagram_handle TEXT NULL,
  website_url TEXT NULL,
  ai_reasons_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  ai_draft_message TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL DEFAULT 'ai_prospector',
  created_by_user_id UUID NULL REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_super_admin_prospects_stage_score
  ON public.super_admin_prospects (stage, match_score DESC, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_super_admin_prospects_type_city
  ON public.super_admin_prospects (prospect_type, city);

DROP TRIGGER IF EXISTS trg_super_admin_prospects_updated_at ON public.super_admin_prospects;
CREATE TRIGGER trg_super_admin_prospects_updated_at
  BEFORE UPDATE ON public.super_admin_prospects
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.super_admin_prospects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.super_admin_prospects FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS super_admin_prospects_super_admin_all ON public.super_admin_prospects;
CREATE POLICY super_admin_prospects_super_admin_all
  ON public.super_admin_prospects
  FOR ALL
  USING ((SELECT public.app_is_super_admin()))
  WITH CHECK ((SELECT public.app_is_super_admin()));

