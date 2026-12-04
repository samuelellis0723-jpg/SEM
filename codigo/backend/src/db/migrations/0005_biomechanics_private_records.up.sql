-- 0005_biomechanics_private_records.up.sql
-- Dominio D: Biomecánica y expediente privado (5 tablas)

CREATE TABLE public.anthropometry_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
  client_profile_id UUID NOT NULL REFERENCES public.client_profiles(id) ON DELETE CASCADE,
  recorded_by_user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  capture_mode TEXT NOT NULL DEFAULT 'quick' CHECK (capture_mode IN ('quick', 'full')),
  height_cm NUMERIC(5, 2) NULL CHECK (height_cm IS NULL OR height_cm > 0),
  lever_lower_vs_upper TEXT NULL CHECK (
    lever_lower_vs_upper IN ('long_femur', 'balanced', 'short_femur')
  ),
  lever_arms_vs_torso TEXT NULL CHECK (
    lever_arms_vs_torso IN ('long_arms', 'balanced', 'short_arms')
  ),
  lever_neck_profile TEXT NULL CHECK (
    lever_neck_profile IN ('short_neck', 'balanced', 'long_neck')
  ),
  asymmetry_notes TEXT NULL,
  measurements_cm JSONB NOT NULL DEFAULT '{}'::jsonb,
  derived_lever_tags JSONB NOT NULL DEFAULT '[]'::jsonb,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_anthropometry_records_tenant_id
  ON public.anthropometry_records (tenant_id);

CREATE INDEX idx_anthropometry_records_client_profile_id
  ON public.anthropometry_records (client_profile_id);

CREATE INDEX idx_anthropometry_records_recorded_by_user_id
  ON public.anthropometry_records (recorded_by_user_id);

CREATE INDEX idx_anthropometry_client_recorded
  ON public.anthropometry_records (tenant_id, client_profile_id, recorded_at DESC);

CREATE TABLE public.physical_tests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
  client_profile_id UUID NOT NULL REFERENCES public.client_profiles(id) ON DELETE CASCADE,
  evaluated_by_user_id UUID NULL REFERENCES public.users(id) ON DELETE SET NULL,
  test_category TEXT NOT NULL CHECK (
    test_category IN (
      'par_q',
      'vital_signs',
      'anthropometry',
      'body_composition',
      'bmi_whr',
      'postural',
      'mobility',
      'strength_5_patterns',
      'muscular_endurance',
      'cardiovascular',
      'power',
      'stability',
      'balance_proprioception',
      'agility_speed'
    )
  ),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'completed', 'skipped')),
  results_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  computed_metrics_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  joint_flags_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  evaluated_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_physical_tests_tenant_id
  ON public.physical_tests (tenant_id);

CREATE INDEX idx_physical_tests_client_profile_id
  ON public.physical_tests (client_profile_id);

CREATE INDEX idx_physical_tests_evaluated_by_user_id
  ON public.physical_tests (evaluated_by_user_id);

CREATE INDEX idx_physical_tests_client_category
  ON public.physical_tests (tenant_id, client_profile_id, test_category);

CREATE TRIGGER trg_physical_tests_updated_at
  BEFORE UPDATE ON public.physical_tests
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.inbody_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
  client_profile_id UUID NOT NULL REFERENCES public.client_profiles(id) ON DELETE CASCADE,
  uploaded_by_user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  ai_confirmed_by_user_id UUID NULL REFERENCES public.users(id) ON DELETE SET NULL,
  source_mode TEXT NOT NULL DEFAULT 'manual' CHECK (
    source_mode IN ('manual', 'ai_extracted_confirmed')
  ),
  ai_confirmed_at TIMESTAMPTZ NULL,
  source_file_storage_path TEXT NULL,
  weight_lb NUMERIC(6, 2) NULL,
  body_fat_pct NUMERIC(5, 2) NULL,
  skeletal_muscle_lb NUMERIC(6, 2) NULL,
  total_muscle_lb NUMERIC(6, 2) NULL,
  bone_mass_lb NUMERIC(5, 2) NULL,
  body_water_pct NUMERIC(5, 2) NULL,
  protein_pct NUMERIC(5, 2) NULL,
  visceral_fat_level SMALLINT NULL,
  bmr_kcal INT NULL,
  extended_metrics_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  clinical_conditions_note TEXT NULL,
  measured_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ NULL,
  CONSTRAINT chk_inbody_ai_confirmed CHECK (
    source_mode <> 'ai_extracted_confirmed' OR ai_confirmed_at IS NOT NULL
  )
);

CREATE INDEX idx_inbody_records_tenant_id
  ON public.inbody_records (tenant_id);

CREATE INDEX idx_inbody_records_client_profile_id
  ON public.inbody_records (client_profile_id);

CREATE INDEX idx_inbody_records_uploaded_by_user_id
  ON public.inbody_records (uploaded_by_user_id);

CREATE INDEX idx_inbody_records_ai_confirmed_by_user_id
  ON public.inbody_records (ai_confirmed_by_user_id);

CREATE INDEX idx_inbody_client_measured
  ON public.inbody_records (tenant_id, client_profile_id, measured_at DESC)
  WHERE deleted_at IS NULL;

CREATE TABLE public.progress_photos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
  client_profile_id UUID NOT NULL REFERENCES public.client_profiles(id) ON DELETE CASCADE,
  uploaded_by_user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  mesocycle_id UUID NULL,
  photo_phase TEXT NOT NULL CHECK (photo_phase IN ('baseline', 'cycle_close', 'checkpoint')),
  pose_angle TEXT NOT NULL CHECK (pose_angle IN ('front', 'side_left', 'side_right', 'back')),
  storage_path TEXT NOT NULL,
  mime_type TEXT NOT NULL CHECK (mime_type IN ('image/jpeg', 'image/png', 'image/webp')),
  size_bytes INT NOT NULL CHECK (size_bytes BETWEEN 1 AND 10485760),
  is_fasted BOOLEAN NOT NULL DEFAULT true,
  ai_processing_forbidden BOOLEAN NOT NULL DEFAULT true CHECK (ai_processing_forbidden = true),
  taken_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ NULL
);

CREATE INDEX idx_progress_photos_tenant_id
  ON public.progress_photos (tenant_id);

CREATE INDEX idx_progress_photos_client_profile_id
  ON public.progress_photos (client_profile_id);

CREATE INDEX idx_progress_photos_uploaded_by_user_id
  ON public.progress_photos (uploaded_by_user_id);

CREATE INDEX idx_progress_photos_mesocycle_id
  ON public.progress_photos (mesocycle_id);

CREATE INDEX idx_progress_photos_client_taken
  ON public.progress_photos (tenant_id, client_profile_id, taken_at DESC)
  WHERE deleted_at IS NULL;

CREATE TABLE public.trainer_private_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
  client_profile_id UUID NOT NULL REFERENCES public.client_profiles(id) ON DELETE CASCADE,
  trainer_user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  note_text TEXT NOT NULL,
  input_method TEXT NOT NULL DEFAULT 'text' CHECK (
    input_method IN ('text', 'voice_dictation', 'quick_chip')
  ),
  ai_excluded BOOLEAN NOT NULL DEFAULT true CHECK (ai_excluded = true),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ NULL
);

CREATE INDEX idx_trainer_private_notes_tenant_id
  ON public.trainer_private_notes (tenant_id);

CREATE INDEX idx_trainer_private_notes_client_profile_id
  ON public.trainer_private_notes (client_profile_id);

CREATE INDEX idx_trainer_private_notes_trainer_user_id
  ON public.trainer_private_notes (trainer_user_id);

CREATE INDEX idx_private_notes_trainer_client
  ON public.trainer_private_notes (tenant_id, trainer_user_id, client_profile_id, created_at DESC)
  WHERE deleted_at IS NULL;

CREATE TRIGGER trg_trainer_private_notes_updated_at
  BEFORE UPDATE ON public.trainer_private_notes
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
