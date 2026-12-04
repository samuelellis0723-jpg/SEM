-- 0006_catalog_and_prescription.up.sql
-- Dominio E: Catálogo, plantillas, prescripción jerárquica y ejecución (10 tablas) + FK diferida

CREATE TABLE public.exercises_catalog (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_tenant_id UUID NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  owner_trainer_id UUID NULL REFERENCES public.users(id) ON DELETE CASCADE,
  default_alternative_exercise_id UUID NULL REFERENCES public.exercises_catalog(id) ON DELETE SET NULL,
  scope TEXT NOT NULL DEFAULT 'global' CHECK (scope IN ('global', 'trainer_private')),
  slug TEXT NULL,
  name_es TEXT NOT NULL,
  name_en TEXT NOT NULL,
  primary_muscle_group TEXT NOT NULL,
  secondary_muscles JSONB NOT NULL DEFAULT '[]'::jsonb,
  movement_pattern TEXT NOT NULL CHECK (
    movement_pattern IN (
      'push_horizontal',
      'push_vertical',
      'pull_horizontal',
      'pull_vertical',
      'knee_dominant',
      'hip_hinge',
      'core_stability',
      'cardio',
      'mobility_corrective',
      'isolation'
    )
  ),
  equipment_type TEXT NOT NULL,
  difficulty_level TEXT NOT NULL DEFAULT 'intermediate' CHECK (
    difficulty_level IN ('beginner', 'intermediate', 'advanced')
  ),
  contraindications_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  lever_tags_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  gif_storage_path TEXT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_exercises_catalog_scope_owner CHECK (
    (scope = 'global' AND owner_trainer_id IS NULL)
    OR (scope = 'trainer_private' AND owner_trainer_id IS NOT NULL)
  )
);

CREATE UNIQUE INDEX uq_exercises_catalog_global_slug
  ON public.exercises_catalog (slug)
  WHERE scope = 'global';

CREATE INDEX idx_exercises_catalog_owner_tenant_id
  ON public.exercises_catalog (owner_tenant_id);

CREATE INDEX idx_exercises_catalog_owner_trainer_id
  ON public.exercises_catalog (owner_trainer_id);

CREATE INDEX idx_exercises_catalog_default_alternative_id
  ON public.exercises_catalog (default_alternative_exercise_id);

CREATE INDEX idx_exercises_name_es_trgm
  ON public.exercises_catalog USING gin (name_es gin_trgm_ops);

CREATE INDEX idx_exercises_name_en_trgm
  ON public.exercises_catalog USING gin (name_en gin_trgm_ops);

CREATE INDEX idx_exercises_scope_muscle_pattern
  ON public.exercises_catalog (scope, primary_muscle_group, movement_pattern)
  WHERE is_active = true;

CREATE TRIGGER trg_exercises_catalog_updated_at
  BEFORE UPDATE ON public.exercises_catalog
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.animation_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  private_exercise_id UUID NOT NULL REFERENCES public.exercises_catalog(id) ON DELETE CASCADE,
  requested_by_user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  published_global_exercise_id UUID NULL REFERENCES public.exercises_catalog(id) ON DELETE SET NULL,
  reviewed_by_admin_id UUID NULL REFERENCES public.users(id) ON DELETE SET NULL,
  requested_by_role TEXT NOT NULL CHECK (requested_by_role IN ('trainer', 'client')),
  technical_notes TEXT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (
    status IN ('pending', 'in_production', 'published', 'rejected')
  ),
  reviewed_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_animation_requests_tenant_id
  ON public.animation_requests (tenant_id);

CREATE INDEX idx_animation_requests_private_exercise_id
  ON public.animation_requests (private_exercise_id);

CREATE INDEX idx_animation_requests_requested_by_user_id
  ON public.animation_requests (requested_by_user_id);

CREATE INDEX idx_animation_requests_published_global_exercise_id
  ON public.animation_requests (published_global_exercise_id);

CREATE INDEX idx_animation_requests_reviewed_by_admin_id
  ON public.animation_requests (reviewed_by_admin_id);

CREATE TRIGGER trg_animation_requests_updated_at
  BEFORE UPDATE ON public.animation_requests
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.trainer_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  trainer_user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT NULL,
  source_type TEXT NOT NULL DEFAULT 'manual' CHECK (source_type IN ('manual', 'excel_import')),
  structure_json JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ NULL
);

CREATE INDEX idx_trainer_templates_tenant_id
  ON public.trainer_templates (tenant_id);

CREATE INDEX idx_trainer_templates_trainer_user_id
  ON public.trainer_templates (trainer_user_id);

CREATE TRIGGER trg_trainer_templates_updated_at
  BEFORE UPDATE ON public.trainer_templates
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.mesocycles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
  client_profile_id UUID NOT NULL REFERENCES public.client_profiles(id) ON DELETE CASCADE,
  trainer_user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  approved_by_user_id UUID NULL REFERENCES public.users(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  phase TEXT NOT NULL CHECK (
    phase IN ('adaptation', 'progression', 'strength_pr', 'ramp_return', 'maintenance')
  ),
  approval_status TEXT NOT NULL DEFAULT 'ai_proposal' CHECK (
    approval_status IN (
      'ai_proposal',
      'approved_by_trainer',
      'continuity_mode',
      'completed',
      'discarded'
    )
  ),
  duration_weeks SMALLINT NOT NULL DEFAULT 4 CHECK (duration_weeks BETWEEN 1 AND 12),
  start_date DATE NULL,
  end_date DATE NULL,
  cardio_review_due_at DATE NULL,
  cycle_alert_shown_at TIMESTAMPTZ NULL,
  ai_diff_summary_json JSONB NULL,
  origin_type TEXT NOT NULL CHECK (
    origin_type IN ('ai_generated', 'manual', 'excel_import', 'absence_readaptation')
  ),
  approved_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ NULL,
  CONSTRAINT chk_mesocycles_dates CHECK (
    end_date IS NULL OR start_date IS NULL OR end_date >= start_date
  )
);

CREATE INDEX idx_mesocycles_tenant_id
  ON public.mesocycles (tenant_id);

CREATE INDEX idx_mesocycles_client_profile_id
  ON public.mesocycles (client_profile_id);

CREATE INDEX idx_mesocycles_trainer_user_id
  ON public.mesocycles (trainer_user_id);

CREATE INDEX idx_mesocycles_approved_by_user_id
  ON public.mesocycles (approved_by_user_id);

CREATE INDEX idx_mesocycles_client_status_end
  ON public.mesocycles (tenant_id, client_profile_id, approval_status, end_date DESC)
  WHERE deleted_at IS NULL;

CREATE TRIGGER trg_mesocycles_updated_at
  BEFORE UPDATE ON public.mesocycles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- FK diferida desde progress_photos hacia mesocycles
ALTER TABLE public.progress_photos
  ADD CONSTRAINT fk_progress_photos_mesocycle_id
  FOREIGN KEY (mesocycle_id) REFERENCES public.mesocycles(id) ON DELETE SET NULL;

CREATE TABLE public.microcycles_weeks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
  mesocycle_id UUID NOT NULL REFERENCES public.mesocycles(id) ON DELETE CASCADE,
  week_number SMALLINT NOT NULL CHECK (week_number BETWEEN 1 AND 12),
  focus_label TEXT NULL,
  is_ramp_week BOOLEAN NOT NULL DEFAULT false,
  cardio_protocol_json JSONB NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_microcycles_weeks_mesocycle_week UNIQUE (mesocycle_id, week_number)
);

CREATE INDEX idx_microcycles_weeks_tenant_id
  ON public.microcycles_weeks (tenant_id);

CREATE INDEX idx_microcycles_weeks_mesocycle_id
  ON public.microcycles_weeks (mesocycle_id);

CREATE TRIGGER trg_microcycles_weeks_updated_at
  BEFORE UPDATE ON public.microcycles_weeks
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.routine_days (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
  microcycle_week_id UUID NOT NULL REFERENCES public.microcycles_weeks(id) ON DELETE CASCADE,
  day_index SMALLINT NOT NULL CHECK (day_index BETWEEN 1 AND 7),
  title TEXT NOT NULL,
  target_muscle_groups JSONB NOT NULL DEFAULT '[]'::jsonb,
  warmup_protocol_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  estimated_duration_min SMALLINT NULL CHECK (
    estimated_duration_min IS NULL OR estimated_duration_min > 0
  ),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_routine_days_week_day UNIQUE (microcycle_week_id, day_index)
);

CREATE INDEX idx_routine_days_tenant_id
  ON public.routine_days (tenant_id);

CREATE INDEX idx_routine_days_microcycle_week_id
  ON public.routine_days (microcycle_week_id);

CREATE TRIGGER trg_routine_days_updated_at
  BEFORE UPDATE ON public.routine_days
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.routine_exercises (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
  routine_day_id UUID NOT NULL REFERENCES public.routine_days(id) ON DELETE CASCADE,
  exercise_id UUID NOT NULL REFERENCES public.exercises_catalog(id) ON DELETE RESTRICT,
  alternative_exercise_id UUID NULL REFERENCES public.exercises_catalog(id) ON DELETE SET NULL,
  order_index SMALLINT NOT NULL,
  sets_count SMALLINT NOT NULL CHECK (sets_count BETWEEN 1 AND 20),
  target_reps TEXT NOT NULL,
  target_weight_kg NUMERIC(6, 2) NULL CHECK (target_weight_kg IS NULL OR target_weight_kg >= 0),
  rest_seconds SMALLINT NULL CHECK (rest_seconds IS NULL OR rest_seconds >= 0),
  rir SMALLINT NULL CHECK (rir IS NULL OR rir BETWEEN 0 AND 5),
  rpe NUMERIC(3, 1) NULL CHECK (rpe IS NULL OR rpe BETWEEN 1.0 AND 10.0),
  tempo TEXT NULL,
  approval_state TEXT NOT NULL DEFAULT 'ai_proposal' CHECK (
    approval_state IN ('ai_proposal', 'approved_by_trainer')
  ),
  is_locked_by_trainer BOOLEAN NOT NULL DEFAULT false,
  why_capsule_es TEXT NULL,
  why_capsule_en TEXT NULL,
  joint_precaution_flag TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_routine_exercises_tenant_id
  ON public.routine_exercises (tenant_id);

CREATE INDEX idx_routine_exercises_routine_day_id
  ON public.routine_exercises (routine_day_id);

CREATE INDEX idx_routine_exercises_exercise_id
  ON public.routine_exercises (exercise_id);

CREATE INDEX idx_routine_exercises_alternative_exercise_id
  ON public.routine_exercises (alternative_exercise_id);

CREATE INDEX idx_routine_ex_day_order
  ON public.routine_exercises (routine_day_id, order_index ASC)
  INCLUDE (exercise_id, approval_state, is_locked_by_trainer);

CREATE TRIGGER trg_routine_exercises_updated_at
  BEFORE UPDATE ON public.routine_exercises
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.workout_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
  branch_id UUID NULL REFERENCES public.branches(id) ON DELETE SET NULL,
  client_profile_id UUID NOT NULL REFERENCES public.client_profiles(id) ON DELETE CASCADE,
  routine_day_id UUID NOT NULL REFERENCES public.routine_days(id) ON DELETE RESTRICT,
  attendance_log_id UUID NULL REFERENCES public.attendance_logs(id) ON DELETE SET NULL,
  active_routine_exercise_id UUID NULL REFERENCES public.routine_exercises(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'in_progress' CHECK (
    status IN ('in_progress', 'completed', 'abandoned')
  ),
  custom_order_json JSONB NULL,
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at TIMESTAMPTZ NULL,
  client_sync_id UUID NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX uq_workout_sessions_client_sync
  ON public.workout_sessions (client_profile_id, client_sync_id)
  WHERE client_sync_id IS NOT NULL;

CREATE INDEX idx_workout_sessions_tenant_id
  ON public.workout_sessions (tenant_id);

CREATE INDEX idx_workout_sessions_branch_id
  ON public.workout_sessions (branch_id);

CREATE INDEX idx_workout_sessions_client_profile_id
  ON public.workout_sessions (client_profile_id);

CREATE INDEX idx_workout_sessions_routine_day_id
  ON public.workout_sessions (routine_day_id);

CREATE INDEX idx_workout_sessions_attendance_log_id
  ON public.workout_sessions (attendance_log_id);

CREATE INDEX idx_workout_sessions_active_routine_exercise_id
  ON public.workout_sessions (active_routine_exercise_id);

CREATE INDEX idx_sessions_active_branch
  ON public.workout_sessions (tenant_id, branch_id, started_at DESC)
  WHERE status = 'in_progress';

CREATE TRIGGER trg_workout_sessions_updated_at
  BEFORE UPDATE ON public.workout_sessions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.workout_set_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
  workout_session_id UUID NOT NULL REFERENCES public.workout_sessions(id) ON DELETE CASCADE,
  routine_exercise_id UUID NOT NULL REFERENCES public.routine_exercises(id) ON DELETE RESTRICT,
  executed_exercise_id UUID NOT NULL REFERENCES public.exercises_catalog(id) ON DELETE RESTRICT,
  set_number SMALLINT NOT NULL CHECK (set_number >= 1),
  actual_weight_kg NUMERIC(6, 2) NULL CHECK (actual_weight_kg IS NULL OR actual_weight_kg >= 0),
  actual_reps SMALLINT NULL CHECK (actual_reps IS NULL OR actual_reps >= 0),
  actual_rpe NUMERIC(3, 1) NULL CHECK (actual_rpe IS NULL OR actual_rpe BETWEEN 1.0 AND 10.0),
  trainer_micro_stamp TEXT NULL CHECK (
    trainer_micro_stamp IN ('technique_mastered', 'posture_corrected', 'persisting_discomfort')
  ),
  completed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_workout_set_logs_tenant_id
  ON public.workout_set_logs (tenant_id);

CREATE INDEX idx_workout_set_logs_workout_session_id
  ON public.workout_set_logs (workout_session_id);

CREATE INDEX idx_workout_set_logs_routine_exercise_id
  ON public.workout_set_logs (routine_exercise_id);

CREATE INDEX idx_workout_set_logs_executed_exercise_id
  ON public.workout_set_logs (executed_exercise_id);

CREATE TABLE public.post_session_feedback (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
  client_profile_id UUID NULL REFERENCES public.client_profiles(id) ON DELETE SET NULL,
  workout_session_id UUID NULL REFERENCES public.workout_sessions(id) ON DELETE SET NULL,
  rating_target_trainer_id UUID NULL REFERENCES public.users(id) ON DELETE SET NULL,
  feedback_type TEXT NOT NULL CHECK (
    feedback_type IN ('session_checkin', 'absence_notice', 'anonymous_trainer_rating')
  ),
  sensation_level TEXT NULL CHECK (
    sensation_level IN ('easy', 'optimal', 'hard', 'exhausted')
  ),
  cardio_tolerance TEXT NULL CHECK (
    cardio_tolerance IN ('comfortable', 'winded', 'not_applicable')
  ),
  pain_reported BOOLEAN NOT NULL DEFAULT false,
  pain_location TEXT NULL,
  pain_notes TEXT NULL,
  absence_from DATE NULL,
  absence_to DATE NULL,
  rating_reasons_json JSONB NULL,
  weekly_digest_sent_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_post_session_feedback_anonymous CHECK (
    feedback_type <> 'anonymous_trainer_rating'
    OR (client_profile_id IS NULL AND workout_session_id IS NULL)
  ),
  CONSTRAINT chk_post_session_feedback_absence_dates CHECK (
    absence_to IS NULL OR absence_from IS NULL OR absence_to >= absence_from
  )
);

CREATE INDEX idx_post_session_feedback_tenant_id
  ON public.post_session_feedback (tenant_id);

CREATE INDEX idx_post_session_feedback_client_profile_id
  ON public.post_session_feedback (client_profile_id);

CREATE INDEX idx_post_session_feedback_workout_session_id
  ON public.post_session_feedback (workout_session_id);

CREATE INDEX idx_post_session_feedback_rating_target_trainer_id
  ON public.post_session_feedback (rating_target_trainer_id);
