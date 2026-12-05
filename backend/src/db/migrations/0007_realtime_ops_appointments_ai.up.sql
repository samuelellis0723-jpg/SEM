-- 0007_realtime_ops_appointments_ai.up.sql
-- Dominio F: Tiempo real FIFO, chat, máquinas, buzón, eventos, citas y cuotas IA (10 tablas)
-- + RPC get_trainer_busy_slots para bloqueo cruzado ciego entre entornos del entrenador.

CREATE TABLE public.floor_call_queue (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
  branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE RESTRICT,
  client_profile_id UUID NOT NULL REFERENCES public.client_profiles(id) ON DELETE CASCADE,
  workout_session_id UUID NULL REFERENCES public.workout_sessions(id) ON DELETE SET NULL,
  active_exercise_id UUID NULL REFERENCES public.exercises_catalog(id) ON DELETE SET NULL,
  claimed_by_trainer_id UUID NULL REFERENCES public.users(id) ON DELETE SET NULL,
  resolved_by_trainer_id UUID NULL REFERENCES public.users(id) ON DELETE SET NULL,
  machine_or_zone_label TEXT NULL,
  precaution_snapshot TEXT NULL,
  status TEXT NOT NULL DEFAULT 'waiting' CHECK (
    status IN ('waiting', 'claimed', 'done', 'cancelled')
  ),
  claimed_at TIMESTAMPTZ NULL,
  resolved_at TIMESTAMPTZ NULL,
  micro_stamp TEXT NULL CHECK (
    micro_stamp IN ('technique_mastered', 'posture_corrected', 'persisting_discomfort')
  ),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_floor_call_queue_tenant_id
  ON public.floor_call_queue (tenant_id);

CREATE INDEX idx_floor_call_queue_branch_id
  ON public.floor_call_queue (branch_id);

CREATE INDEX idx_floor_call_queue_client_profile_id
  ON public.floor_call_queue (client_profile_id);

CREATE INDEX idx_floor_call_queue_workout_session_id
  ON public.floor_call_queue (workout_session_id);

CREATE INDEX idx_floor_call_queue_active_exercise_id
  ON public.floor_call_queue (active_exercise_id);

CREATE INDEX idx_floor_call_queue_claimed_by_trainer_id
  ON public.floor_call_queue (claimed_by_trainer_id);

CREATE INDEX idx_floor_call_queue_resolved_by_trainer_id
  ON public.floor_call_queue (resolved_by_trainer_id);

CREATE INDEX idx_floor_queue_active_fifo
  ON public.floor_call_queue (tenant_id, branch_id, created_at ASC)
  WHERE status IN ('waiting', 'claimed');

CREATE TRIGGER trg_floor_call_queue_updated_at
  BEFORE UPDATE ON public.floor_call_queue
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.chat_conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  branch_id UUID NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  conversation_type TEXT NOT NULL CHECK (
    conversation_type IN ('branch_team', 'trainer_dm', 'independent_client_dm', 'sem_support')
  ),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_chat_conversations_tenant_id
  ON public.chat_conversations (tenant_id);

CREATE INDEX idx_chat_conversations_branch_id
  ON public.chat_conversations (branch_id);

CREATE TRIGGER trg_chat_conversations_updated_at
  BEFORE UPDATE ON public.chat_conversations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.chat_participants (
  conversation_id UUID NOT NULL REFERENCES public.chat_conversations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  last_read_at TIMESTAMPTZ NULL,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (conversation_id, user_id)
);

CREATE INDEX idx_chat_participants_user_id
  ON public.chat_participants (user_id);

CREATE INDEX idx_chat_participants_tenant_id
  ON public.chat_participants (tenant_id);

CREATE TABLE public.chat_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  conversation_id UUID NOT NULL REFERENCES public.chat_conversations(id) ON DELETE CASCADE,
  sender_user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  handoff_call_id UUID NULL REFERENCES public.floor_call_queue(id) ON DELETE SET NULL,
  message_type TEXT NOT NULL DEFAULT 'text' CHECK (
    message_type IN ('text', 'voice_note', 'call_handoff')
  ),
  body_text TEXT NULL,
  audio_storage_path TEXT NULL,
  audio_duration_sec SMALLINT NULL CHECK (
    audio_duration_sec IS NULL OR audio_duration_sec BETWEEN 1 AND 300
  ),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ NULL,
  CONSTRAINT chk_chat_messages_voice_note CHECK (
    message_type <> 'voice_note' OR audio_storage_path IS NOT NULL
  )
);

CREATE INDEX idx_chat_messages_tenant_id
  ON public.chat_messages (tenant_id);

CREATE INDEX idx_chat_messages_conversation_id
  ON public.chat_messages (conversation_id);

CREATE INDEX idx_chat_messages_sender_user_id
  ON public.chat_messages (sender_user_id);

CREATE INDEX idx_chat_messages_handoff_call_id
  ON public.chat_messages (handoff_call_id);

CREATE INDEX idx_chat_messages_conv_cursor
  ON public.chat_messages (conversation_id, created_at DESC, id DESC)
  WHERE deleted_at IS NULL;

CREATE TABLE public.machine_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
  branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE RESTRICT,
  first_reported_by_user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  updated_by_user_id UUID NULL REFERENCES public.users(id) ON DELETE SET NULL,
  machine_key TEXT NOT NULL,
  machine_name TEXT NOT NULL,
  related_exercise_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  status TEXT NOT NULL DEFAULT 'reported' CHECK (
    status IN ('reported', 'in_repair', 'operational')
  ),
  confirmations_count INT NOT NULL DEFAULT 1 CHECK (confirmations_count >= 1),
  description TEXT NULL,
  resolved_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX uq_machine_reports_active_ticket
  ON public.machine_reports (tenant_id, branch_id, machine_key)
  WHERE status IN ('reported', 'in_repair');

CREATE INDEX idx_machine_reports_tenant_id
  ON public.machine_reports (tenant_id);

CREATE INDEX idx_machine_reports_branch_id
  ON public.machine_reports (branch_id);

CREATE INDEX idx_machine_reports_first_reported_by_user_id
  ON public.machine_reports (first_reported_by_user_id);

CREATE INDEX idx_machine_reports_updated_by_user_id
  ON public.machine_reports (updated_by_user_id);

CREATE TRIGGER trg_machine_reports_updated_at
  BEFORE UPDATE ON public.machine_reports
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.machine_report_votes (
  report_id UUID NOT NULL REFERENCES public.machine_reports(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (report_id, user_id)
);

CREATE INDEX idx_machine_report_votes_user_id
  ON public.machine_report_votes (user_id);

CREATE INDEX idx_machine_report_votes_tenant_id
  ON public.machine_report_votes (tenant_id);

CREATE TABLE public.company_inbox (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
  branch_id UUID NULL REFERENCES public.branches(id) ON DELETE SET NULL,
  sender_user_id UUID NULL REFERENCES public.users(id) ON DELETE SET NULL,
  reviewed_by_user_id UUID NULL REFERENCES public.users(id) ON DELETE SET NULL,
  category TEXT NOT NULL CHECK (
    category IN ('service_comment', 'suggestion', 'anonymous_conduct_report')
  ),
  is_anonymous BOOLEAN NOT NULL DEFAULT false,
  subject TEXT NULL,
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'unread' CHECK (status IN ('unread', 'in_review', 'resolved')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_company_inbox_anonymous CHECK (NOT is_anonymous OR sender_user_id IS NULL)
);

CREATE INDEX idx_company_inbox_tenant_id
  ON public.company_inbox (tenant_id);

CREATE INDEX idx_company_inbox_branch_id
  ON public.company_inbox (branch_id);

CREATE INDEX idx_company_inbox_sender_user_id
  ON public.company_inbox (sender_user_id);

CREATE INDEX idx_company_inbox_reviewed_by_user_id
  ON public.company_inbox (reviewed_by_user_id);

CREATE INDEX idx_company_inbox_tenant_status
  ON public.company_inbox (tenant_id, branch_id, status, created_at DESC);

CREATE TRIGGER trg_company_inbox_updated_at
  BEFORE UPDATE ON public.company_inbox
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.gym_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  branch_id UUID NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  created_by_user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  event_type TEXT NOT NULL CHECK (
    event_type IN ('event', 'promo', 'challenge', 'schedule_notice')
  ),
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ NULL,
  banner_storage_path TEXT NULL,
  is_published BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ NULL,
  CONSTRAINT chk_gym_events_dates CHECK (ends_at IS NULL OR ends_at >= starts_at)
);

CREATE INDEX idx_gym_events_tenant_id
  ON public.gym_events (tenant_id);

CREATE INDEX idx_gym_events_branch_id
  ON public.gym_events (branch_id);

CREATE INDEX idx_gym_events_created_by_user_id
  ON public.gym_events (created_by_user_id);

CREATE INDEX idx_gym_events_published_schedule
  ON public.gym_events (tenant_id, branch_id, starts_at DESC)
  WHERE deleted_at IS NULL AND is_published = true;

CREATE TRIGGER trg_gym_events_updated_at
  BEFORE UPDATE ON public.gym_events
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.appointments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
  branch_id UUID NULL REFERENCES public.branches(id) ON DELETE SET NULL,
  trainer_user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  client_profile_id UUID NOT NULL REFERENCES public.client_profiles(id) ON DELETE CASCADE,
  appointment_type TEXT NOT NULL CHECK (
    appointment_type IN ('initial_evaluation', 'cycle_reevaluation', 'pr_test', 'virtual_checkin')
  ),
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ NOT NULL,
  time_slot TSTZRANGE GENERATED ALWAYS AS (tstzrange(starts_at, ends_at, '[)')) STORED,
  status TEXT NOT NULL DEFAULT 'scheduled' CHECK (
    status IN ('scheduled', 'completed', 'cancelled', 'no_show')
  ),
  notes TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_appointments_time_order CHECK (ends_at > starts_at),
  CONSTRAINT ex_appointments_trainer_no_overlap
    EXCLUDE USING gist (trainer_user_id WITH =, time_slot WITH &&)
    WHERE (status = 'scheduled')
);

CREATE INDEX idx_appointments_tenant_id
  ON public.appointments (tenant_id);

CREATE INDEX idx_appointments_branch_id
  ON public.appointments (branch_id);

CREATE INDEX idx_appointments_trainer_user_id
  ON public.appointments (trainer_user_id);

CREATE INDEX idx_appointments_client_profile_id
  ON public.appointments (client_profile_id);

CREATE TRIGGER trg_appointments_updated_at
  BEFORE UPDATE ON public.appointments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.ai_usage_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
  user_id UUID NULL REFERENCES public.users(id) ON DELETE SET NULL,
  feature TEXT NOT NULL CHECK (
    feature IN (
      'initial_routine',
      'copilot_chat',
      'absence_readaptation',
      'excel_import',
      'inbody_ocr',
      'brand_pdf_study'
    )
  ),
  provider TEXT NOT NULL CHECK (provider IN ('anthropic', 'mock')),
  model TEXT NOT NULL,
  input_tokens INT NOT NULL DEFAULT 0 CHECK (input_tokens >= 0),
  output_tokens INT NOT NULL DEFAULT 0 CHECK (output_tokens >= 0),
  estimated_cost_usd NUMERIC(10, 6) NOT NULL DEFAULT 0 CHECK (estimated_cost_usd >= 0),
  latency_ms INT NULL CHECK (latency_ms IS NULL OR latency_ms >= 0),
  status TEXT NOT NULL CHECK (status IN ('success', 'error', 'rate_limited')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_ai_usage_logs_tenant_id
  ON public.ai_usage_logs (tenant_id);

CREATE INDEX idx_ai_usage_logs_user_id
  ON public.ai_usage_logs (user_id);

CREATE INDEX idx_ai_usage_tenant_date_feature
  ON public.ai_usage_logs (tenant_id, created_at DESC, feature);

-- RPC segura para disponibilidad ciega del entrenador entre múltiples entornos.
-- Devuelve únicamente (starts_at, ends_at) sin exponer tenant_id ni client_profile_id.
CREATE OR REPLACE FUNCTION public.get_trainer_busy_slots(
  p_trainer_id UUID,
  p_from TIMESTAMPTZ,
  p_to TIMESTAMPTZ
)
RETURNS TABLE (
  starts_at TIMESTAMPTZ,
  ends_at TIMESTAMPTZ
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF public.app_user_id() IS NULL AND NOT public.app_is_super_admin() THEN
    RAISE EXCEPTION 'Autenticación requerida para consultar disponibilidad.'
      USING ERRCODE = '42501';
  END IF;

  IF p_to <= p_from THEN
    RAISE EXCEPTION 'El rango de consulta es inválido (p_to debe ser mayor que p_from).'
      USING ERRCODE = '22023';
  END IF;

  RETURN QUERY
  SELECT a.starts_at, a.ends_at
  FROM public.appointments a
  WHERE a.trainer_user_id = p_trainer_id
    AND a.status = 'scheduled'
    AND a.time_slot && tstzrange(p_from, p_to, '[)')
  ORDER BY a.starts_at ASC;
END;
$$;

REVOKE ALL ON FUNCTION public.get_trainer_busy_slots(UUID, TIMESTAMPTZ, TIMESTAMPTZ) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_trainer_busy_slots(UUID, TIMESTAMPTZ, TIMESTAMPTZ) TO sem_app_role;
