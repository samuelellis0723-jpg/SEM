-- 0008_rls_policies_all_tables.up.sql
-- Bloqueo total de PostgREST directo (anon/authenticated), ENABLE + FORCE RLS
-- en las 36 tablas de negocio y políticas explícitas TO sem_app_role con InitPlan.

-- 1. Revocar privilegios a PUBLIC, anon y authenticated sobre el esquema public
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON SCHEMA public FROM anon';
    EXECUTE 'REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon';
    EXECUTE 'REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon';
    EXECUTE 'REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM anon';
    EXECUTE 'ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon';
  END IF;

  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON ALL TABLES IN SCHEMA public FROM authenticated';
    EXECUTE 'REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM authenticated';
    EXECUTE 'ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM authenticated';
  END IF;
END
$$;

GRANT USAGE ON SCHEMA public TO sem_app_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO sem_app_role;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO sem_app_role;

-- Proteger la tabla interna de migraciones frente a sem_app_role y asegurar 0 tablas sin RLS en public
REVOKE ALL ON public.schema_migrations FROM PUBLIC, sem_app_role;
ALTER TABLE public.schema_migrations ENABLE ROW LEVEL SECURITY;

-- 2. ENABLE ROW LEVEL SECURITY + FORCE ROW LEVEL SECURITY en las 36 tablas de negocio
-- Dominio A (3)
ALTER TABLE public.tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenants FORCE ROW LEVEL SECURITY;
ALTER TABLE public.branches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.branches FORCE ROW LEVEL SECURITY;
ALTER TABLE public.concierge_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.concierge_requests FORCE ROW LEVEL SECURITY;

-- Dominio B (5)
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.users FORCE ROW LEVEL SECURITY;
ALTER TABLE public.tenant_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenant_memberships FORCE ROW LEVEL SECURITY;
ALTER TABLE public.auth_refresh_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.auth_refresh_tokens FORCE ROW LEVEL SECURITY;
ALTER TABLE public.pwa_invite_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pwa_invite_tokens FORCE ROW LEVEL SECURITY;
ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.push_subscriptions FORCE ROW LEVEL SECURITY;

-- Dominio C (3)
ALTER TABLE public.client_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.client_profiles FORCE ROW LEVEL SECURITY;
ALTER TABLE public.memberships_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.memberships_payments FORCE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_logs FORCE ROW LEVEL SECURITY;

-- Dominio D (5)
ALTER TABLE public.anthropometry_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.anthropometry_records FORCE ROW LEVEL SECURITY;
ALTER TABLE public.physical_tests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.physical_tests FORCE ROW LEVEL SECURITY;
ALTER TABLE public.inbody_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inbody_records FORCE ROW LEVEL SECURITY;
ALTER TABLE public.progress_photos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.progress_photos FORCE ROW LEVEL SECURITY;
ALTER TABLE public.trainer_private_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trainer_private_notes FORCE ROW LEVEL SECURITY;

-- Dominio E (10)
ALTER TABLE public.exercises_catalog ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exercises_catalog FORCE ROW LEVEL SECURITY;
ALTER TABLE public.animation_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.animation_requests FORCE ROW LEVEL SECURITY;
ALTER TABLE public.trainer_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trainer_templates FORCE ROW LEVEL SECURITY;
ALTER TABLE public.mesocycles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mesocycles FORCE ROW LEVEL SECURITY;
ALTER TABLE public.microcycles_weeks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.microcycles_weeks FORCE ROW LEVEL SECURITY;
ALTER TABLE public.routine_days ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.routine_days FORCE ROW LEVEL SECURITY;
ALTER TABLE public.routine_exercises ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.routine_exercises FORCE ROW LEVEL SECURITY;
ALTER TABLE public.workout_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workout_sessions FORCE ROW LEVEL SECURITY;
ALTER TABLE public.workout_set_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workout_set_logs FORCE ROW LEVEL SECURITY;
ALTER TABLE public.post_session_feedback ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.post_session_feedback FORCE ROW LEVEL SECURITY;

-- Dominio F (10)
ALTER TABLE public.floor_call_queue ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.floor_call_queue FORCE ROW LEVEL SECURITY;
ALTER TABLE public.chat_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_conversations FORCE ROW LEVEL SECURITY;
ALTER TABLE public.chat_participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_participants FORCE ROW LEVEL SECURITY;
ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_messages FORCE ROW LEVEL SECURITY;
ALTER TABLE public.machine_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.machine_reports FORCE ROW LEVEL SECURITY;
ALTER TABLE public.machine_report_votes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.machine_report_votes FORCE ROW LEVEL SECURITY;
ALTER TABLE public.company_inbox ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.company_inbox FORCE ROW LEVEL SECURITY;
ALTER TABLE public.gym_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gym_events FORCE ROW LEVEL SECURITY;
ALTER TABLE public.appointments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.appointments FORCE ROW LEVEL SECURITY;
ALTER TABLE public.ai_usage_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_usage_logs FORCE ROW LEVEL SECURITY;

-- ============================================================================
-- 3. POLÍTICAS RLS EXPLÍCITAS POR OPERACIÓN (TO sem_app_role)
-- ============================================================================

-- ---- DOMINIO A ----

-- tenants
CREATE POLICY "tenants_select"
  ON public.tenants FOR SELECT TO sem_app_role
  USING (
    (SELECT public.app_is_super_admin())
    OR (id = (SELECT public.app_tenant_id()) AND deleted_at IS NULL)
  );

CREATE POLICY "tenants_insert"
  ON public.tenants FOR INSERT TO sem_app_role
  WITH CHECK ((SELECT public.app_is_super_admin()));

CREATE POLICY "tenants_update"
  ON public.tenants FOR UPDATE TO sem_app_role
  USING (
    (SELECT public.app_is_super_admin())
    OR (id = (SELECT public.app_tenant_id()) AND (SELECT public.app_role()) = 'company_admin')
  )
  WITH CHECK (
    (SELECT public.app_is_super_admin())
    OR (id = (SELECT public.app_tenant_id()) AND (SELECT public.app_role()) = 'company_admin')
  );

CREATE POLICY "tenants_delete"
  ON public.tenants FOR DELETE TO sem_app_role
  USING ((SELECT public.app_is_super_admin()));

-- branches
CREATE POLICY "branches_select"
  ON public.branches FOR SELECT TO sem_app_role
  USING (
    (SELECT public.app_is_super_admin())
    OR (tenant_id = (SELECT public.app_tenant_id()) AND deleted_at IS NULL)
  );

CREATE POLICY "branches_insert"
  ON public.branches FOR INSERT TO sem_app_role
  WITH CHECK (
    (SELECT public.app_is_super_admin())
    OR (tenant_id = (SELECT public.app_tenant_id()) AND (SELECT public.app_role()) = 'company_admin')
  );

CREATE POLICY "branches_update"
  ON public.branches FOR UPDATE TO sem_app_role
  USING (
    (SELECT public.app_is_super_admin())
    OR (tenant_id = (SELECT public.app_tenant_id()) AND (SELECT public.app_role()) = 'company_admin')
  )
  WITH CHECK (
    (SELECT public.app_is_super_admin())
    OR (tenant_id = (SELECT public.app_tenant_id()) AND (SELECT public.app_role()) = 'company_admin')
  );

CREATE POLICY "branches_delete"
  ON public.branches FOR DELETE TO sem_app_role
  USING (
    (SELECT public.app_is_super_admin())
    OR (tenant_id = (SELECT public.app_tenant_id()) AND (SELECT public.app_role()) = 'company_admin')
  );

-- concierge_requests (landing pública inserta vía backend; solo Super-Admin lee/gestiona)
CREATE POLICY "concierge_requests_select"
  ON public.concierge_requests FOR SELECT TO sem_app_role
  USING ((SELECT public.app_is_super_admin()));

CREATE POLICY "concierge_requests_insert"
  ON public.concierge_requests FOR INSERT TO sem_app_role
  WITH CHECK (true);

CREATE POLICY "concierge_requests_update"
  ON public.concierge_requests FOR UPDATE TO sem_app_role
  USING ((SELECT public.app_is_super_admin()))
  WITH CHECK ((SELECT public.app_is_super_admin()));

CREATE POLICY "concierge_requests_delete"
  ON public.concierge_requests FOR DELETE TO sem_app_role
  USING ((SELECT public.app_is_super_admin()));

-- ---- DOMINIO B ----

-- users
CREATE POLICY "users_select"
  ON public.users FOR SELECT TO sem_app_role
  USING (
    (SELECT public.app_is_super_admin())
    OR (id = (SELECT public.app_user_id()) AND deleted_at IS NULL)
    OR (
      deleted_at IS NULL
      AND EXISTS (
        SELECT 1
        FROM public.tenant_memberships tm
        WHERE tm.user_id = users.id
          AND tm.tenant_id = (SELECT public.app_tenant_id())
          AND tm.status IN ('invited', 'active')
      )
    )
  );

CREATE POLICY "users_insert"
  ON public.users FOR INSERT TO sem_app_role
  WITH CHECK (
    (SELECT public.app_is_super_admin())
    OR (SELECT public.app_role()) IN ('company_admin', 'branch_manager', 'receptionist', 'trainer')
  );

CREATE POLICY "users_update"
  ON public.users FOR UPDATE TO sem_app_role
  USING (
    (SELECT public.app_is_super_admin())
    OR id = (SELECT public.app_user_id())
  )
  WITH CHECK (
    (SELECT public.app_is_super_admin())
    OR id = (SELECT public.app_user_id())
  );

CREATE POLICY "users_delete"
  ON public.users FOR DELETE TO sem_app_role
  USING ((SELECT public.app_is_super_admin()));

-- tenant_memberships
CREATE POLICY "tenant_memberships_select"
  ON public.tenant_memberships FOR SELECT TO sem_app_role
  USING (
    (SELECT public.app_is_super_admin())
    OR user_id = (SELECT public.app_user_id())
    OR tenant_id = (SELECT public.app_tenant_id())
  );

CREATE POLICY "tenant_memberships_insert"
  ON public.tenant_memberships FOR INSERT TO sem_app_role
  WITH CHECK (
    (SELECT public.app_is_super_admin())
    OR (
      tenant_id = (SELECT public.app_tenant_id())
      AND (SELECT public.app_role()) IN ('company_admin', 'branch_manager', 'receptionist', 'trainer')
    )
  );

CREATE POLICY "tenant_memberships_update"
  ON public.tenant_memberships FOR UPDATE TO sem_app_role
  USING (
    (SELECT public.app_is_super_admin())
    OR (
      tenant_id = (SELECT public.app_tenant_id())
      AND (
        (SELECT public.app_role()) IN ('company_admin', 'branch_manager')
        OR user_id = (SELECT public.app_user_id())
      )
    )
  )
  WITH CHECK (
    (SELECT public.app_is_super_admin())
    OR (
      tenant_id = (SELECT public.app_tenant_id())
      AND (
        (SELECT public.app_role()) IN ('company_admin', 'branch_manager')
        OR user_id = (SELECT public.app_user_id())
      )
    )
  );

CREATE POLICY "tenant_memberships_delete"
  ON public.tenant_memberships FOR DELETE TO sem_app_role
  USING (
    (SELECT public.app_is_super_admin())
    OR (tenant_id = (SELECT public.app_tenant_id()) AND (SELECT public.app_role()) = 'company_admin')
  );

-- auth_refresh_tokens
CREATE POLICY "auth_refresh_tokens_select"
  ON public.auth_refresh_tokens FOR SELECT TO sem_app_role
  USING (
    (SELECT public.app_is_super_admin())
    OR user_id = (SELECT public.app_user_id())
  );

CREATE POLICY "auth_refresh_tokens_insert"
  ON public.auth_refresh_tokens FOR INSERT TO sem_app_role
  WITH CHECK (
    (SELECT public.app_is_super_admin())
    OR user_id = (SELECT public.app_user_id())
  );

CREATE POLICY "auth_refresh_tokens_update"
  ON public.auth_refresh_tokens FOR UPDATE TO sem_app_role
  USING (
    (SELECT public.app_is_super_admin())
    OR user_id = (SELECT public.app_user_id())
  )
  WITH CHECK (
    (SELECT public.app_is_super_admin())
    OR user_id = (SELECT public.app_user_id())
  );

CREATE POLICY "auth_refresh_tokens_delete"
  ON public.auth_refresh_tokens FOR DELETE TO sem_app_role
  USING (
    (SELECT public.app_is_super_admin())
    OR user_id = (SELECT public.app_user_id())
  );

-- pwa_invite_tokens
CREATE POLICY "pwa_invite_tokens_select"
  ON public.pwa_invite_tokens FOR SELECT TO sem_app_role
  USING (
    (SELECT public.app_is_super_admin())
    OR (
      tenant_id = (SELECT public.app_tenant_id())
      AND (
        target_user_id = (SELECT public.app_user_id())
        OR (SELECT public.app_role()) IN ('company_admin', 'branch_manager', 'receptionist', 'trainer')
      )
    )
  );

CREATE POLICY "pwa_invite_tokens_insert"
  ON public.pwa_invite_tokens FOR INSERT TO sem_app_role
  WITH CHECK (
    (SELECT public.app_is_super_admin())
    OR (
      tenant_id = (SELECT public.app_tenant_id())
      AND (SELECT public.app_role()) IN ('company_admin', 'branch_manager', 'receptionist', 'trainer')
    )
  );

CREATE POLICY "pwa_invite_tokens_update"
  ON public.pwa_invite_tokens FOR UPDATE TO sem_app_role
  USING (
    (SELECT public.app_is_super_admin())
    OR (
      tenant_id = (SELECT public.app_tenant_id())
      AND (
        target_user_id = (SELECT public.app_user_id())
        OR (SELECT public.app_role()) IN ('company_admin', 'branch_manager', 'receptionist', 'trainer')
      )
    )
  )
  WITH CHECK (
    (SELECT public.app_is_super_admin())
    OR (
      tenant_id = (SELECT public.app_tenant_id())
      AND (
        target_user_id = (SELECT public.app_user_id())
        OR (SELECT public.app_role()) IN ('company_admin', 'branch_manager', 'receptionist', 'trainer')
      )
    )
  );

CREATE POLICY "pwa_invite_tokens_delete"
  ON public.pwa_invite_tokens FOR DELETE TO sem_app_role
  USING (
    (SELECT public.app_is_super_admin())
    OR (tenant_id = (SELECT public.app_tenant_id()) AND (SELECT public.app_role()) = 'company_admin')
  );

-- push_subscriptions
CREATE POLICY "push_subscriptions_select"
  ON public.push_subscriptions FOR SELECT TO sem_app_role
  USING (
    (SELECT public.app_is_super_admin())
    OR (
      tenant_id = (SELECT public.app_tenant_id())
      AND (
        user_id = (SELECT public.app_user_id())
        OR (SELECT public.app_role()) IN ('company_admin', 'branch_manager', 'receptionist', 'trainer')
      )
    )
  );

CREATE POLICY "push_subscriptions_insert"
  ON public.push_subscriptions FOR INSERT TO sem_app_role
  WITH CHECK (
    tenant_id = (SELECT public.app_tenant_id())
    AND user_id = (SELECT public.app_user_id())
  );

CREATE POLICY "push_subscriptions_update"
  ON public.push_subscriptions FOR UPDATE TO sem_app_role
  USING (
    tenant_id = (SELECT public.app_tenant_id())
    AND user_id = (SELECT public.app_user_id())
  )
  WITH CHECK (
    tenant_id = (SELECT public.app_tenant_id())
    AND user_id = (SELECT public.app_user_id())
  );

CREATE POLICY "push_subscriptions_delete"
  ON public.push_subscriptions FOR DELETE TO sem_app_role
  USING (
    tenant_id = (SELECT public.app_tenant_id())
    AND user_id = (SELECT public.app_user_id())
  );

-- ---- DOMINIO C ----

-- client_profiles (aislamiento estricto por tenant y titularidad para entrenadores)
CREATE POLICY "client_profiles_select"
  ON public.client_profiles FOR SELECT TO sem_app_role
  USING (
    tenant_id = (SELECT public.app_tenant_id())
    AND deleted_at IS NULL
    AND (
      user_id = (SELECT public.app_user_id())
      OR ((SELECT public.app_role()) = 'trainer' AND assigned_trainer_id = (SELECT public.app_user_id()))
      OR (SELECT public.app_role()) = 'company_admin'
      OR (
        (SELECT public.app_role()) IN ('branch_manager', 'receptionist')
        AND (home_branch_id IS NULL OR home_branch_id = (SELECT public.app_branch_id()))
      )
    )
  );

CREATE POLICY "client_profiles_insert"
  ON public.client_profiles FOR INSERT TO sem_app_role
  WITH CHECK (
    tenant_id = (SELECT public.app_tenant_id())
    AND (
      (SELECT public.app_role()) IN ('company_admin', 'branch_manager', 'receptionist')
      OR ((SELECT public.app_role()) = 'trainer' AND assigned_trainer_id = (SELECT public.app_user_id()))
    )
  );

CREATE POLICY "client_profiles_update"
  ON public.client_profiles FOR UPDATE TO sem_app_role
  USING (
    tenant_id = (SELECT public.app_tenant_id())
    AND deleted_at IS NULL
    AND (
      (SELECT public.app_role()) = 'company_admin'
      OR (
        (SELECT public.app_role()) IN ('branch_manager', 'receptionist')
        AND (home_branch_id IS NULL OR home_branch_id = (SELECT public.app_branch_id()))
      )
      OR ((SELECT public.app_role()) = 'trainer' AND assigned_trainer_id = (SELECT public.app_user_id()))
      OR user_id = (SELECT public.app_user_id())
    )
  )
  WITH CHECK (
    tenant_id = (SELECT public.app_tenant_id())
    AND (
      (SELECT public.app_role()) IN ('company_admin', 'branch_manager', 'receptionist')
      OR ((SELECT public.app_role()) = 'trainer' AND assigned_trainer_id = (SELECT public.app_user_id()))
      OR user_id = (SELECT public.app_user_id())
    )
  );

CREATE POLICY "client_profiles_delete"
  ON public.client_profiles FOR DELETE TO sem_app_role
  USING (
    tenant_id = (SELECT public.app_tenant_id())
    AND (SELECT public.app_role()) = 'company_admin'
  );

-- memberships_payments (100% manual, sin IA)
CREATE POLICY "memberships_payments_select"
  ON public.memberships_payments FOR SELECT TO sem_app_role
  USING (
    tenant_id = (SELECT public.app_tenant_id())
    AND (
      (SELECT public.app_role()) = 'company_admin'
      OR (
        (SELECT public.app_role()) IN ('branch_manager', 'receptionist')
        AND (branch_id IS NULL OR branch_id = (SELECT public.app_branch_id()))
      )
      OR EXISTS (
        SELECT 1
        FROM public.client_profiles cp
        WHERE cp.id = memberships_payments.client_profile_id
          AND cp.tenant_id = memberships_payments.tenant_id
          AND (
            cp.user_id = (SELECT public.app_user_id())
            OR cp.assigned_trainer_id = (SELECT public.app_user_id())
          )
      )
    )
  );

CREATE POLICY "memberships_payments_insert"
  ON public.memberships_payments FOR INSERT TO sem_app_role
  WITH CHECK (
    tenant_id = (SELECT public.app_tenant_id())
    AND (
      (SELECT public.app_role()) IN ('company_admin', 'trainer')
      OR (
        (SELECT public.app_role()) IN ('branch_manager', 'receptionist')
        AND (branch_id IS NULL OR branch_id = (SELECT public.app_branch_id()))
      )
    )
  );

CREATE POLICY "memberships_payments_update"
  ON public.memberships_payments FOR UPDATE TO sem_app_role
  USING (
    tenant_id = (SELECT public.app_tenant_id())
    AND (
      (SELECT public.app_role()) IN ('company_admin', 'trainer')
      OR (
        (SELECT public.app_role()) IN ('branch_manager', 'receptionist')
        AND (branch_id IS NULL OR branch_id = (SELECT public.app_branch_id()))
      )
    )
  )
  WITH CHECK (
    tenant_id = (SELECT public.app_tenant_id())
    AND (
      (SELECT public.app_role()) IN ('company_admin', 'trainer')
      OR (
        (SELECT public.app_role()) IN ('branch_manager', 'receptionist')
        AND (branch_id IS NULL OR branch_id = (SELECT public.app_branch_id()))
      )
    )
  );

CREATE POLICY "memberships_payments_delete"
  ON public.memberships_payments FOR DELETE TO sem_app_role
  USING (
    tenant_id = (SELECT public.app_tenant_id())
    AND (SELECT public.app_role()) = 'company_admin'
  );

-- attendance_logs (multi-sede estricto)
CREATE POLICY "attendance_logs_select"
  ON public.attendance_logs FOR SELECT TO sem_app_role
  USING (
    tenant_id = (SELECT public.app_tenant_id())
    AND (
      (SELECT public.app_role()) = 'company_admin'
      OR (
        (SELECT public.app_role()) IN ('branch_manager', 'receptionist', 'trainer')
        AND branch_id = (SELECT public.app_branch_id())
      )
      OR user_id = (SELECT public.app_user_id())
    )
  );

CREATE POLICY "attendance_logs_insert"
  ON public.attendance_logs FOR INSERT TO sem_app_role
  WITH CHECK (
    tenant_id = (SELECT public.app_tenant_id())
    AND (
      (SELECT public.app_role()) = 'company_admin'
      OR (
        (SELECT public.app_role()) IN ('branch_manager', 'receptionist', 'trainer')
        AND branch_id = (SELECT public.app_branch_id())
      )
      OR user_id = (SELECT public.app_user_id())
    )
  );

CREATE POLICY "attendance_logs_update"
  ON public.attendance_logs FOR UPDATE TO sem_app_role
  USING (
    tenant_id = (SELECT public.app_tenant_id())
    AND (
      (SELECT public.app_role()) = 'company_admin'
      OR (
        (SELECT public.app_role()) IN ('branch_manager', 'receptionist', 'trainer')
        AND branch_id = (SELECT public.app_branch_id())
      )
      OR user_id = (SELECT public.app_user_id())
    )
  )
  WITH CHECK (
    tenant_id = (SELECT public.app_tenant_id())
    AND (
      (SELECT public.app_role()) = 'company_admin'
      OR (
        (SELECT public.app_role()) IN ('branch_manager', 'receptionist', 'trainer')
        AND branch_id = (SELECT public.app_branch_id())
      )
      OR user_id = (SELECT public.app_user_id())
    )
  );

CREATE POLICY "attendance_logs_delete"
  ON public.attendance_logs FOR DELETE TO sem_app_role
  USING (
    tenant_id = (SELECT public.app_tenant_id())
    AND (SELECT public.app_role()) = 'company_admin'
  );

-- ---- DOMINIO D (Expediente biomecánico y privacidad clínica) ----

-- anthropometry_records (cliente propio o exclusivamente entrenador titular)
CREATE POLICY "anthropometry_records_select"
  ON public.anthropometry_records FOR SELECT TO sem_app_role
  USING (
    tenant_id = (SELECT public.app_tenant_id())
    AND EXISTS (
      SELECT 1
      FROM public.client_profiles cp
      WHERE cp.id = anthropometry_records.client_profile_id
        AND cp.tenant_id = anthropometry_records.tenant_id
        AND (
          cp.user_id = (SELECT public.app_user_id())
          OR cp.assigned_trainer_id = (SELECT public.app_user_id())
        )
    )
  );

CREATE POLICY "anthropometry_records_insert"
  ON public.anthropometry_records FOR INSERT TO sem_app_role
  WITH CHECK (
    tenant_id = (SELECT public.app_tenant_id())
    AND (SELECT public.app_role()) = 'trainer'
    AND EXISTS (
      SELECT 1
      FROM public.client_profiles cp
      WHERE cp.id = anthropometry_records.client_profile_id
        AND cp.tenant_id = anthropometry_records.tenant_id
        AND cp.assigned_trainer_id = (SELECT public.app_user_id())
    )
  );

CREATE POLICY "anthropometry_records_update"
  ON public.anthropometry_records FOR UPDATE TO sem_app_role
  USING (
    tenant_id = (SELECT public.app_tenant_id())
    AND (SELECT public.app_role()) = 'trainer'
    AND EXISTS (
      SELECT 1
      FROM public.client_profiles cp
      WHERE cp.id = anthropometry_records.client_profile_id
        AND cp.tenant_id = anthropometry_records.tenant_id
        AND cp.assigned_trainer_id = (SELECT public.app_user_id())
    )
  )
  WITH CHECK (
    tenant_id = (SELECT public.app_tenant_id())
    AND (SELECT public.app_role()) = 'trainer'
    AND EXISTS (
      SELECT 1
      FROM public.client_profiles cp
      WHERE cp.id = anthropometry_records.client_profile_id
        AND cp.tenant_id = anthropometry_records.tenant_id
        AND cp.assigned_trainer_id = (SELECT public.app_user_id())
    )
  );

CREATE POLICY "anthropometry_records_delete"
  ON public.anthropometry_records FOR DELETE TO sem_app_role
  USING (
    tenant_id = (SELECT public.app_tenant_id())
    AND (SELECT public.app_role()) = 'trainer'
    AND EXISTS (
      SELECT 1
      FROM public.client_profiles cp
      WHERE cp.id = anthropometry_records.client_profile_id
        AND cp.tenant_id = anthropometry_records.tenant_id
        AND cp.assigned_trainer_id = (SELECT public.app_user_id())
    )
  );

-- physical_tests
CREATE POLICY "physical_tests_select"
  ON public.physical_tests FOR SELECT TO sem_app_role
  USING (
    tenant_id = (SELECT public.app_tenant_id())
    AND EXISTS (
      SELECT 1
      FROM public.client_profiles cp
      WHERE cp.id = physical_tests.client_profile_id
        AND cp.tenant_id = physical_tests.tenant_id
        AND (
          cp.user_id = (SELECT public.app_user_id())
          OR cp.assigned_trainer_id = (SELECT public.app_user_id())
        )
    )
  );

CREATE POLICY "physical_tests_insert"
  ON public.physical_tests FOR INSERT TO sem_app_role
  WITH CHECK (
    tenant_id = (SELECT public.app_tenant_id())
    AND (SELECT public.app_role()) = 'trainer'
    AND EXISTS (
      SELECT 1
      FROM public.client_profiles cp
      WHERE cp.id = physical_tests.client_profile_id
        AND cp.tenant_id = physical_tests.tenant_id
        AND cp.assigned_trainer_id = (SELECT public.app_user_id())
    )
  );

CREATE POLICY "physical_tests_update"
  ON public.physical_tests FOR UPDATE TO sem_app_role
  USING (
    tenant_id = (SELECT public.app_tenant_id())
    AND (SELECT public.app_role()) = 'trainer'
    AND EXISTS (
      SELECT 1
      FROM public.client_profiles cp
      WHERE cp.id = physical_tests.client_profile_id
        AND cp.tenant_id = physical_tests.tenant_id
        AND cp.assigned_trainer_id = (SELECT public.app_user_id())
    )
  )
  WITH CHECK (
    tenant_id = (SELECT public.app_tenant_id())
    AND (SELECT public.app_role()) = 'trainer'
    AND EXISTS (
      SELECT 1
      FROM public.client_profiles cp
      WHERE cp.id = physical_tests.client_profile_id
        AND cp.tenant_id = physical_tests.tenant_id
        AND cp.assigned_trainer_id = (SELECT public.app_user_id())
    )
  );

CREATE POLICY "physical_tests_delete"
  ON public.physical_tests FOR DELETE TO sem_app_role
  USING (
    tenant_id = (SELECT public.app_tenant_id())
    AND (SELECT public.app_role()) = 'trainer'
    AND EXISTS (
      SELECT 1
      FROM public.client_profiles cp
      WHERE cp.id = physical_tests.client_profile_id
        AND cp.tenant_id = physical_tests.tenant_id
        AND cp.assigned_trainer_id = (SELECT public.app_user_id())
    )
  );

-- inbody_records (solo cliente propio o exclusivamente entrenador titular)
CREATE POLICY "inbody_records_client_or_assigned_trainer_select"
  ON public.inbody_records FOR SELECT TO sem_app_role
  USING (
    tenant_id = (SELECT public.app_tenant_id())
    AND deleted_at IS NULL
    AND EXISTS (
      SELECT 1
      FROM public.client_profiles cp
      WHERE cp.id = inbody_records.client_profile_id
        AND cp.tenant_id = inbody_records.tenant_id
        AND (
          cp.user_id = (SELECT public.app_user_id())
          OR cp.assigned_trainer_id = (SELECT public.app_user_id())
        )
    )
  );

CREATE POLICY "inbody_records_insert"
  ON public.inbody_records FOR INSERT TO sem_app_role
  WITH CHECK (
    tenant_id = (SELECT public.app_tenant_id())
    AND EXISTS (
      SELECT 1
      FROM public.client_profiles cp
      WHERE cp.id = inbody_records.client_profile_id
        AND cp.tenant_id = inbody_records.tenant_id
        AND (
          cp.user_id = (SELECT public.app_user_id())
          OR cp.assigned_trainer_id = (SELECT public.app_user_id())
        )
    )
  );

CREATE POLICY "inbody_records_update"
  ON public.inbody_records FOR UPDATE TO sem_app_role
  USING (
    tenant_id = (SELECT public.app_tenant_id())
    AND deleted_at IS NULL
    AND EXISTS (
      SELECT 1
      FROM public.client_profiles cp
      WHERE cp.id = inbody_records.client_profile_id
        AND cp.tenant_id = inbody_records.tenant_id
        AND (
          cp.user_id = (SELECT public.app_user_id())
          OR cp.assigned_trainer_id = (SELECT public.app_user_id())
        )
    )
  )
  WITH CHECK (
    tenant_id = (SELECT public.app_tenant_id())
    AND EXISTS (
      SELECT 1
      FROM public.client_profiles cp
      WHERE cp.id = inbody_records.client_profile_id
        AND cp.tenant_id = inbody_records.tenant_id
        AND (
          cp.user_id = (SELECT public.app_user_id())
          OR cp.assigned_trainer_id = (SELECT public.app_user_id())
        )
    )
  );

CREATE POLICY "inbody_records_delete"
  ON public.inbody_records FOR DELETE TO sem_app_role
  USING (
    tenant_id = (SELECT public.app_tenant_id())
    AND EXISTS (
      SELECT 1
      FROM public.client_profiles cp
      WHERE cp.id = inbody_records.client_profile_id
        AND cp.tenant_id = inbody_records.tenant_id
        AND (
          cp.user_id = (SELECT public.app_user_id())
          OR cp.assigned_trainer_id = (SELECT public.app_user_id())
        )
    )
  );

-- progress_photos (solo cliente propio o entrenador titular; jamás procesadas por IA)
CREATE POLICY "progress_photos_client_or_assigned_trainer_select"
  ON public.progress_photos FOR SELECT TO sem_app_role
  USING (
    tenant_id = (SELECT public.app_tenant_id())
    AND deleted_at IS NULL
    AND EXISTS (
      SELECT 1
      FROM public.client_profiles cp
      WHERE cp.id = progress_photos.client_profile_id
        AND cp.tenant_id = progress_photos.tenant_id
        AND (
          cp.user_id = (SELECT public.app_user_id())
          OR cp.assigned_trainer_id = (SELECT public.app_user_id())
        )
    )
  );

CREATE POLICY "progress_photos_insert"
  ON public.progress_photos FOR INSERT TO sem_app_role
  WITH CHECK (
    tenant_id = (SELECT public.app_tenant_id())
    AND ai_processing_forbidden = true
    AND EXISTS (
      SELECT 1
      FROM public.client_profiles cp
      WHERE cp.id = progress_photos.client_profile_id
        AND cp.tenant_id = progress_photos.tenant_id
        AND (
          cp.user_id = (SELECT public.app_user_id())
          OR cp.assigned_trainer_id = (SELECT public.app_user_id())
        )
    )
  );

CREATE POLICY "progress_photos_update"
  ON public.progress_photos FOR UPDATE TO sem_app_role
  USING (
    tenant_id = (SELECT public.app_tenant_id())
    AND deleted_at IS NULL
    AND EXISTS (
      SELECT 1
      FROM public.client_profiles cp
      WHERE cp.id = progress_photos.client_profile_id
        AND cp.tenant_id = progress_photos.tenant_id
        AND (
          cp.user_id = (SELECT public.app_user_id())
          OR cp.assigned_trainer_id = (SELECT public.app_user_id())
        )
    )
  )
  WITH CHECK (
    tenant_id = (SELECT public.app_tenant_id())
    AND ai_processing_forbidden = true
    AND EXISTS (
      SELECT 1
      FROM public.client_profiles cp
      WHERE cp.id = progress_photos.client_profile_id
        AND cp.tenant_id = progress_photos.tenant_id
        AND (
          cp.user_id = (SELECT public.app_user_id())
          OR cp.assigned_trainer_id = (SELECT public.app_user_id())
        )
    )
  );

CREATE POLICY "progress_photos_delete"
  ON public.progress_photos FOR DELETE TO sem_app_role
  USING (
    tenant_id = (SELECT public.app_tenant_id())
    AND EXISTS (
      SELECT 1
      FROM public.client_profiles cp
      WHERE cp.id = progress_photos.client_profile_id
        AND cp.tenant_id = progress_photos.tenant_id
        AND (
          cp.user_id = (SELECT public.app_user_id())
          OR cp.assigned_trainer_id = (SELECT public.app_user_id())
        )
    )
  );

-- trainer_private_notes (máxima restricción: exclusivo entrenador titular)
CREATE POLICY "trainer_private_notes_owner_select"
  ON public.trainer_private_notes FOR SELECT TO sem_app_role
  USING (
    tenant_id = (SELECT public.app_tenant_id())
    AND trainer_user_id = (SELECT public.app_user_id())
    AND (SELECT public.app_role()) = 'trainer'
    AND deleted_at IS NULL
  );

CREATE POLICY "trainer_private_notes_owner_insert"
  ON public.trainer_private_notes FOR INSERT TO sem_app_role
  WITH CHECK (
    tenant_id = (SELECT public.app_tenant_id())
    AND trainer_user_id = (SELECT public.app_user_id())
    AND (SELECT public.app_role()) = 'trainer'
    AND ai_excluded = true
  );

CREATE POLICY "trainer_private_notes_owner_update"
  ON public.trainer_private_notes FOR UPDATE TO sem_app_role
  USING (
    tenant_id = (SELECT public.app_tenant_id())
    AND trainer_user_id = (SELECT public.app_user_id())
    AND (SELECT public.app_role()) = 'trainer'
    AND deleted_at IS NULL
  )
  WITH CHECK (
    tenant_id = (SELECT public.app_tenant_id())
    AND trainer_user_id = (SELECT public.app_user_id())
    AND (SELECT public.app_role()) = 'trainer'
    AND ai_excluded = true
  );

CREATE POLICY "trainer_private_notes_owner_delete"
  ON public.trainer_private_notes FOR DELETE TO sem_app_role
  USING (
    tenant_id = (SELECT public.app_tenant_id())
    AND trainer_user_id = (SELECT public.app_user_id())
    AND (SELECT public.app_role()) = 'trainer'
  );

-- ---- DOMINIO E (Catálogo, plantillas, gobernanza IA y ejecución) ----

-- exercises_catalog
CREATE POLICY "exercises_catalog_select"
  ON public.exercises_catalog FOR SELECT TO sem_app_role
  USING (
    scope = 'global'
    OR (SELECT public.app_is_super_admin())
    OR (
      scope = 'trainer_private'
      AND owner_trainer_id = (SELECT public.app_user_id())
      AND owner_tenant_id = (SELECT public.app_tenant_id())
    )
  );

CREATE POLICY "exercises_catalog_insert"
  ON public.exercises_catalog FOR INSERT TO sem_app_role
  WITH CHECK (
    (scope = 'global' AND (SELECT public.app_is_super_admin()))
    OR (
      scope = 'trainer_private'
      AND owner_trainer_id = (SELECT public.app_user_id())
      AND owner_tenant_id = (SELECT public.app_tenant_id())
      AND (SELECT public.app_role()) = 'trainer'
    )
  );

CREATE POLICY "exercises_catalog_update"
  ON public.exercises_catalog FOR UPDATE TO sem_app_role
  USING (
    (scope = 'global' AND (SELECT public.app_is_super_admin()))
    OR (
      scope = 'trainer_private'
      AND owner_trainer_id = (SELECT public.app_user_id())
      AND owner_tenant_id = (SELECT public.app_tenant_id())
      AND (SELECT public.app_role()) = 'trainer'
    )
  )
  WITH CHECK (
    (scope = 'global' AND (SELECT public.app_is_super_admin()))
    OR (
      scope = 'trainer_private'
      AND owner_trainer_id = (SELECT public.app_user_id())
      AND owner_tenant_id = (SELECT public.app_tenant_id())
      AND (SELECT public.app_role()) = 'trainer'
    )
  );

CREATE POLICY "exercises_catalog_delete"
  ON public.exercises_catalog FOR DELETE TO sem_app_role
  USING (
    (scope = 'global' AND (SELECT public.app_is_super_admin()))
    OR (
      scope = 'trainer_private'
      AND owner_trainer_id = (SELECT public.app_user_id())
      AND owner_tenant_id = (SELECT public.app_tenant_id())
      AND (SELECT public.app_role()) = 'trainer'
    )
  );

-- animation_requests
CREATE POLICY "animation_requests_select"
  ON public.animation_requests FOR SELECT TO sem_app_role
  USING (
    (SELECT public.app_is_super_admin())
    OR (
      tenant_id = (SELECT public.app_tenant_id())
      AND (
        requested_by_user_id = (SELECT public.app_user_id())
        OR (SELECT public.app_role()) = 'company_admin'
      )
    )
  );

CREATE POLICY "animation_requests_insert"
  ON public.animation_requests FOR INSERT TO sem_app_role
  WITH CHECK (
    tenant_id = (SELECT public.app_tenant_id())
    AND requested_by_user_id = (SELECT public.app_user_id())
  );

CREATE POLICY "animation_requests_update"
  ON public.animation_requests FOR UPDATE TO sem_app_role
  USING ((SELECT public.app_is_super_admin()))
  WITH CHECK ((SELECT public.app_is_super_admin()));

CREATE POLICY "animation_requests_delete"
  ON public.animation_requests FOR DELETE TO sem_app_role
  USING ((SELECT public.app_is_super_admin()));

-- trainer_templates
CREATE POLICY "trainer_templates_select"
  ON public.trainer_templates FOR SELECT TO sem_app_role
  USING (
    tenant_id = (SELECT public.app_tenant_id())
    AND trainer_user_id = (SELECT public.app_user_id())
    AND (SELECT public.app_role()) = 'trainer'
    AND deleted_at IS NULL
  );

CREATE POLICY "trainer_templates_insert"
  ON public.trainer_templates FOR INSERT TO sem_app_role
  WITH CHECK (
    tenant_id = (SELECT public.app_tenant_id())
    AND trainer_user_id = (SELECT public.app_user_id())
    AND (SELECT public.app_role()) = 'trainer'
  );

CREATE POLICY "trainer_templates_update"
  ON public.trainer_templates FOR UPDATE TO sem_app_role
  USING (
    tenant_id = (SELECT public.app_tenant_id())
    AND trainer_user_id = (SELECT public.app_user_id())
    AND (SELECT public.app_role()) = 'trainer'
    AND deleted_at IS NULL
  )
  WITH CHECK (
    tenant_id = (SELECT public.app_tenant_id())
    AND trainer_user_id = (SELECT public.app_user_id())
    AND (SELECT public.app_role()) = 'trainer'
  );

CREATE POLICY "trainer_templates_delete"
  ON public.trainer_templates FOR DELETE TO sem_app_role
  USING (
    tenant_id = (SELECT public.app_tenant_id())
    AND trainer_user_id = (SELECT public.app_user_id())
    AND (SELECT public.app_role()) = 'trainer'
  );

-- mesocycles (Gobernanza IA: clientes jamás ven ai_proposal ni discarded)
CREATE POLICY "mesocycles_select"
  ON public.mesocycles FOR SELECT TO sem_app_role
  USING (
    tenant_id = (SELECT public.app_tenant_id())
    AND deleted_at IS NULL
    AND (
      (
        (SELECT public.app_role()) = 'client'
        AND approval_status IN ('approved_by_trainer', 'continuity_mode', 'completed')
        AND EXISTS (
          SELECT 1
          FROM public.client_profiles cp
          WHERE cp.id = mesocycles.client_profile_id
            AND cp.tenant_id = mesocycles.tenant_id
            AND cp.user_id = (SELECT public.app_user_id())
        )
      )
      OR (
        (SELECT public.app_role()) = 'trainer'
        AND trainer_user_id = (SELECT public.app_user_id())
      )
      OR (SELECT public.app_role()) IN ('company_admin', 'branch_manager')
    )
  );

CREATE POLICY "mesocycles_insert"
  ON public.mesocycles FOR INSERT TO sem_app_role
  WITH CHECK (
    tenant_id = (SELECT public.app_tenant_id())
    AND (SELECT public.app_role()) = 'trainer'
    AND trainer_user_id = (SELECT public.app_user_id())
  );

CREATE POLICY "mesocycles_update"
  ON public.mesocycles FOR UPDATE TO sem_app_role
  USING (
    tenant_id = (SELECT public.app_tenant_id())
    AND deleted_at IS NULL
    AND (SELECT public.app_role()) = 'trainer'
    AND trainer_user_id = (SELECT public.app_user_id())
  )
  WITH CHECK (
    tenant_id = (SELECT public.app_tenant_id())
    AND (SELECT public.app_role()) = 'trainer'
    AND trainer_user_id = (SELECT public.app_user_id())
  );

CREATE POLICY "mesocycles_delete"
  ON public.mesocycles FOR DELETE TO sem_app_role
  USING (
    tenant_id = (SELECT public.app_tenant_id())
    AND (SELECT public.app_role()) = 'trainer'
    AND trainer_user_id = (SELECT public.app_user_id())
  );

-- microcycles_weeks
CREATE POLICY "microcycles_weeks_select"
  ON public.microcycles_weeks FOR SELECT TO sem_app_role
  USING (
    tenant_id = (SELECT public.app_tenant_id())
    AND (
      (
        (SELECT public.app_role()) = 'client'
        AND EXISTS (
          SELECT 1
          FROM public.mesocycles m
          JOIN public.client_profiles cp ON cp.id = m.client_profile_id
          WHERE m.id = microcycles_weeks.mesocycle_id
            AND m.tenant_id = microcycles_weeks.tenant_id
            AND m.deleted_at IS NULL
            AND m.approval_status IN ('approved_by_trainer', 'continuity_mode', 'completed')
            AND cp.user_id = (SELECT public.app_user_id())
        )
      )
      OR (SELECT public.app_role()) IN ('trainer', 'company_admin', 'branch_manager')
    )
  );

CREATE POLICY "microcycles_weeks_insert"
  ON public.microcycles_weeks FOR INSERT TO sem_app_role
  WITH CHECK (
    tenant_id = (SELECT public.app_tenant_id())
    AND (SELECT public.app_role()) = 'trainer'
  );

CREATE POLICY "microcycles_weeks_update"
  ON public.microcycles_weeks FOR UPDATE TO sem_app_role
  USING (
    tenant_id = (SELECT public.app_tenant_id())
    AND (SELECT public.app_role()) = 'trainer'
  )
  WITH CHECK (
    tenant_id = (SELECT public.app_tenant_id())
    AND (SELECT public.app_role()) = 'trainer'
  );

CREATE POLICY "microcycles_weeks_delete"
  ON public.microcycles_weeks FOR DELETE TO sem_app_role
  USING (
    tenant_id = (SELECT public.app_tenant_id())
    AND (SELECT public.app_role()) = 'trainer'
  );

-- routine_days
CREATE POLICY "routine_days_select"
  ON public.routine_days FOR SELECT TO sem_app_role
  USING (
    tenant_id = (SELECT public.app_tenant_id())
    AND (
      (
        (SELECT public.app_role()) = 'client'
        AND EXISTS (
          SELECT 1
          FROM public.microcycles_weeks mw
          JOIN public.mesocycles m ON m.id = mw.mesocycle_id
          JOIN public.client_profiles cp ON cp.id = m.client_profile_id
          WHERE mw.id = routine_days.microcycle_week_id
            AND m.tenant_id = routine_days.tenant_id
            AND m.deleted_at IS NULL
            AND m.approval_status IN ('approved_by_trainer', 'continuity_mode', 'completed')
            AND cp.user_id = (SELECT public.app_user_id())
        )
      )
      OR (SELECT public.app_role()) IN ('trainer', 'company_admin', 'branch_manager')
    )
  );

CREATE POLICY "routine_days_insert"
  ON public.routine_days FOR INSERT TO sem_app_role
  WITH CHECK (
    tenant_id = (SELECT public.app_tenant_id())
    AND (SELECT public.app_role()) = 'trainer'
  );

CREATE POLICY "routine_days_update"
  ON public.routine_days FOR UPDATE TO sem_app_role
  USING (
    tenant_id = (SELECT public.app_tenant_id())
    AND (SELECT public.app_role()) = 'trainer'
  )
  WITH CHECK (
    tenant_id = (SELECT public.app_tenant_id())
    AND (SELECT public.app_role()) = 'trainer'
  );

CREATE POLICY "routine_days_delete"
  ON public.routine_days FOR DELETE TO sem_app_role
  USING (
    tenant_id = (SELECT public.app_tenant_id())
    AND (SELECT public.app_role()) = 'trainer'
  );

-- routine_exercises (Gobernanza IA: clientes solo ven approval_state = 'approved_by_trainer')
CREATE POLICY "routine_exercises_select"
  ON public.routine_exercises FOR SELECT TO sem_app_role
  USING (
    tenant_id = (SELECT public.app_tenant_id())
    AND (
      (
        (SELECT public.app_role()) = 'client'
        AND approval_state = 'approved_by_trainer'
        AND EXISTS (
          SELECT 1
          FROM public.routine_days rd
          JOIN public.microcycles_weeks mw ON mw.id = rd.microcycle_week_id
          JOIN public.mesocycles m ON m.id = mw.mesocycle_id
          JOIN public.client_profiles cp ON cp.id = m.client_profile_id
          WHERE rd.id = routine_exercises.routine_day_id
            AND m.tenant_id = routine_exercises.tenant_id
            AND m.deleted_at IS NULL
            AND m.approval_status IN ('approved_by_trainer', 'continuity_mode', 'completed')
            AND cp.user_id = (SELECT public.app_user_id())
        )
      )
      OR (SELECT public.app_role()) IN ('trainer', 'company_admin', 'branch_manager')
    )
  );

CREATE POLICY "routine_exercises_insert"
  ON public.routine_exercises FOR INSERT TO sem_app_role
  WITH CHECK (
    tenant_id = (SELECT public.app_tenant_id())
    AND (SELECT public.app_role()) = 'trainer'
  );

CREATE POLICY "routine_exercises_update"
  ON public.routine_exercises FOR UPDATE TO sem_app_role
  USING (
    tenant_id = (SELECT public.app_tenant_id())
    AND (SELECT public.app_role()) = 'trainer'
  )
  WITH CHECK (
    tenant_id = (SELECT public.app_tenant_id())
    AND (SELECT public.app_role()) = 'trainer'
  );

CREATE POLICY "routine_exercises_delete"
  ON public.routine_exercises FOR DELETE TO sem_app_role
  USING (
    tenant_id = (SELECT public.app_tenant_id())
    AND (SELECT public.app_role()) = 'trainer'
  );

-- workout_sessions
CREATE POLICY "workout_sessions_select"
  ON public.workout_sessions FOR SELECT TO sem_app_role
  USING (
    tenant_id = (SELECT public.app_tenant_id())
    AND (
      (SELECT public.app_role()) IN ('company_admin', 'branch_manager', 'trainer')
      OR EXISTS (
        SELECT 1
        FROM public.client_profiles cp
        WHERE cp.id = workout_sessions.client_profile_id
          AND cp.tenant_id = workout_sessions.tenant_id
          AND cp.user_id = (SELECT public.app_user_id())
      )
    )
  );

CREATE POLICY "workout_sessions_insert"
  ON public.workout_sessions FOR INSERT TO sem_app_role
  WITH CHECK (
    tenant_id = (SELECT public.app_tenant_id())
    AND (
      (SELECT public.app_role()) = 'trainer'
      OR EXISTS (
        SELECT 1
        FROM public.client_profiles cp
        WHERE cp.id = workout_sessions.client_profile_id
          AND cp.tenant_id = workout_sessions.tenant_id
          AND cp.user_id = (SELECT public.app_user_id())
      )
    )
  );

CREATE POLICY "workout_sessions_update"
  ON public.workout_sessions FOR UPDATE TO sem_app_role
  USING (
    tenant_id = (SELECT public.app_tenant_id())
    AND (
      (SELECT public.app_role()) = 'trainer'
      OR EXISTS (
        SELECT 1
        FROM public.client_profiles cp
        WHERE cp.id = workout_sessions.client_profile_id
          AND cp.tenant_id = workout_sessions.tenant_id
          AND cp.user_id = (SELECT public.app_user_id())
      )
    )
  )
  WITH CHECK (
    tenant_id = (SELECT public.app_tenant_id())
    AND (
      (SELECT public.app_role()) = 'trainer'
      OR EXISTS (
        SELECT 1
        FROM public.client_profiles cp
        WHERE cp.id = workout_sessions.client_profile_id
          AND cp.tenant_id = workout_sessions.tenant_id
          AND cp.user_id = (SELECT public.app_user_id())
      )
    )
  );

CREATE POLICY "workout_sessions_delete"
  ON public.workout_sessions FOR DELETE TO sem_app_role
  USING (
    tenant_id = (SELECT public.app_tenant_id())
    AND (SELECT public.app_role()) IN ('company_admin', 'trainer')
  );

-- workout_set_logs
CREATE POLICY "workout_set_logs_select"
  ON public.workout_set_logs FOR SELECT TO sem_app_role
  USING (
    tenant_id = (SELECT public.app_tenant_id())
    AND (
      (SELECT public.app_role()) IN ('company_admin', 'branch_manager', 'trainer')
      OR EXISTS (
        SELECT 1
        FROM public.workout_sessions ws
        JOIN public.client_profiles cp ON cp.id = ws.client_profile_id
        WHERE ws.id = workout_set_logs.workout_session_id
          AND ws.tenant_id = workout_set_logs.tenant_id
          AND cp.user_id = (SELECT public.app_user_id())
      )
    )
  );

CREATE POLICY "workout_set_logs_insert"
  ON public.workout_set_logs FOR INSERT TO sem_app_role
  WITH CHECK (
    tenant_id = (SELECT public.app_tenant_id())
    AND (
      (SELECT public.app_role()) = 'trainer'
      OR EXISTS (
        SELECT 1
        FROM public.workout_sessions ws
        JOIN public.client_profiles cp ON cp.id = ws.client_profile_id
        WHERE ws.id = workout_set_logs.workout_session_id
          AND ws.tenant_id = workout_set_logs.tenant_id
          AND cp.user_id = (SELECT public.app_user_id())
      )
    )
  );

CREATE POLICY "workout_set_logs_update"
  ON public.workout_set_logs FOR UPDATE TO sem_app_role
  USING (
    tenant_id = (SELECT public.app_tenant_id())
    AND (
      (SELECT public.app_role()) = 'trainer'
      OR EXISTS (
        SELECT 1
        FROM public.workout_sessions ws
        JOIN public.client_profiles cp ON cp.id = ws.client_profile_id
        WHERE ws.id = workout_set_logs.workout_session_id
          AND ws.tenant_id = workout_set_logs.tenant_id
          AND cp.user_id = (SELECT public.app_user_id())
      )
    )
  )
  WITH CHECK (
    tenant_id = (SELECT public.app_tenant_id())
    AND (
      (SELECT public.app_role()) = 'trainer'
      OR EXISTS (
        SELECT 1
        FROM public.workout_sessions ws
        JOIN public.client_profiles cp ON cp.id = ws.client_profile_id
        WHERE ws.id = workout_set_logs.workout_session_id
          AND ws.tenant_id = workout_set_logs.tenant_id
          AND cp.user_id = (SELECT public.app_user_id())
      )
    )
  );

CREATE POLICY "workout_set_logs_delete"
  ON public.workout_set_logs FOR DELETE TO sem_app_role
  USING (
    tenant_id = (SELECT public.app_tenant_id())
    AND (SELECT public.app_role()) IN ('company_admin', 'trainer')
  );

-- post_session_feedback
CREATE POLICY "post_session_feedback_select"
  ON public.post_session_feedback FOR SELECT TO sem_app_role
  USING (
    tenant_id = (SELECT public.app_tenant_id())
    AND (
      (SELECT public.app_role()) IN ('company_admin', 'branch_manager', 'trainer')
      OR EXISTS (
        SELECT 1
        FROM public.client_profiles cp
        WHERE cp.id = post_session_feedback.client_profile_id
          AND cp.tenant_id = post_session_feedback.tenant_id
          AND cp.user_id = (SELECT public.app_user_id())
      )
    )
  );

CREATE POLICY "post_session_feedback_insert"
  ON public.post_session_feedback FOR INSERT TO sem_app_role
  WITH CHECK (
    tenant_id = (SELECT public.app_tenant_id())
    AND (SELECT public.app_role()) = 'client'
  );

CREATE POLICY "post_session_feedback_update"
  ON public.post_session_feedback FOR UPDATE TO sem_app_role
  USING (
    tenant_id = (SELECT public.app_tenant_id())
    AND (SELECT public.app_role()) = 'company_admin'
  )
  WITH CHECK (
    tenant_id = (SELECT public.app_tenant_id())
    AND (SELECT public.app_role()) = 'company_admin'
  );

CREATE POLICY "post_session_feedback_delete"
  ON public.post_session_feedback FOR DELETE TO sem_app_role
  USING (
    tenant_id = (SELECT public.app_tenant_id())
    AND (SELECT public.app_role()) = 'company_admin'
  );

-- ---- DOMINIO F (Operación tiempo real, chat, buzón, citas y cuotas IA) ----

-- floor_call_queue (multi-sede)
CREATE POLICY "floor_call_queue_select"
  ON public.floor_call_queue FOR SELECT TO sem_app_role
  USING (
    tenant_id = (SELECT public.app_tenant_id())
    AND (
      (SELECT public.app_role()) = 'company_admin'
      OR (
        (SELECT public.app_role()) IN ('branch_manager', 'receptionist', 'trainer')
        AND branch_id = (SELECT public.app_branch_id())
      )
      OR EXISTS (
        SELECT 1
        FROM public.client_profiles cp
        WHERE cp.id = floor_call_queue.client_profile_id
          AND cp.tenant_id = floor_call_queue.tenant_id
          AND cp.user_id = (SELECT public.app_user_id())
      )
    )
  );

CREATE POLICY "floor_call_queue_insert"
  ON public.floor_call_queue FOR INSERT TO sem_app_role
  WITH CHECK (
    tenant_id = (SELECT public.app_tenant_id())
    AND (
      (SELECT public.app_role()) = 'company_admin'
      OR (
        (SELECT public.app_role()) IN ('branch_manager', 'receptionist', 'trainer')
        AND branch_id = (SELECT public.app_branch_id())
      )
      OR (
        (SELECT public.app_role()) = 'client'
        AND EXISTS (
          SELECT 1
          FROM public.client_profiles cp
          WHERE cp.id = floor_call_queue.client_profile_id
            AND cp.tenant_id = floor_call_queue.tenant_id
            AND cp.user_id = (SELECT public.app_user_id())
        )
      )
    )
  );

CREATE POLICY "floor_call_queue_update"
  ON public.floor_call_queue FOR UPDATE TO sem_app_role
  USING (
    tenant_id = (SELECT public.app_tenant_id())
    AND (
      (SELECT public.app_role()) = 'company_admin'
      OR (
        (SELECT public.app_role()) IN ('branch_manager', 'receptionist', 'trainer')
        AND branch_id = (SELECT public.app_branch_id())
      )
      OR EXISTS (
        SELECT 1
        FROM public.client_profiles cp
        WHERE cp.id = floor_call_queue.client_profile_id
          AND cp.tenant_id = floor_call_queue.tenant_id
          AND cp.user_id = (SELECT public.app_user_id())
      )
    )
  )
  WITH CHECK (
    tenant_id = (SELECT public.app_tenant_id())
    AND (
      (SELECT public.app_role()) = 'company_admin'
      OR (
        (SELECT public.app_role()) IN ('branch_manager', 'receptionist', 'trainer')
        AND branch_id = (SELECT public.app_branch_id())
      )
      OR EXISTS (
        SELECT 1
        FROM public.client_profiles cp
        WHERE cp.id = floor_call_queue.client_profile_id
          AND cp.tenant_id = floor_call_queue.tenant_id
          AND cp.user_id = (SELECT public.app_user_id())
      )
    )
  );

CREATE POLICY "floor_call_queue_delete"
  ON public.floor_call_queue FOR DELETE TO sem_app_role
  USING (
    tenant_id = (SELECT public.app_tenant_id())
    AND (SELECT public.app_role()) = 'company_admin'
  );

-- chat_conversations
CREATE POLICY "chat_conversations_select"
  ON public.chat_conversations FOR SELECT TO sem_app_role
  USING (
    ((SELECT public.app_is_super_admin()) AND conversation_type = 'sem_support')
    OR (
      tenant_id = (SELECT public.app_tenant_id())
      AND EXISTS (
        SELECT 1
        FROM public.chat_participants cp
        WHERE cp.conversation_id = chat_conversations.id
          AND cp.tenant_id = chat_conversations.tenant_id
          AND cp.user_id = (SELECT public.app_user_id())
      )
    )
  );

CREATE POLICY "chat_conversations_insert"
  ON public.chat_conversations FOR INSERT TO sem_app_role
  WITH CHECK (
    (SELECT public.app_is_super_admin())
    OR tenant_id = (SELECT public.app_tenant_id())
  );

CREATE POLICY "chat_conversations_update"
  ON public.chat_conversations FOR UPDATE TO sem_app_role
  USING (
    (SELECT public.app_is_super_admin())
    OR (
      tenant_id = (SELECT public.app_tenant_id())
      AND EXISTS (
        SELECT 1
        FROM public.chat_participants cp
        WHERE cp.conversation_id = chat_conversations.id
          AND cp.user_id = (SELECT public.app_user_id())
      )
    )
  )
  WITH CHECK (
    (SELECT public.app_is_super_admin())
    OR tenant_id = (SELECT public.app_tenant_id())
  );

CREATE POLICY "chat_conversations_delete"
  ON public.chat_conversations FOR DELETE TO sem_app_role
  USING (
    (SELECT public.app_is_super_admin())
    OR (tenant_id = (SELECT public.app_tenant_id()) AND (SELECT public.app_role()) = 'company_admin')
  );

-- chat_participants
CREATE POLICY "chat_participants_select"
  ON public.chat_participants FOR SELECT TO sem_app_role
  USING (
    (SELECT public.app_is_super_admin())
    OR (
      tenant_id = (SELECT public.app_tenant_id())
      AND (
        user_id = (SELECT public.app_user_id())
        OR EXISTS (
          SELECT 1
          FROM public.chat_participants self_cp
          WHERE self_cp.conversation_id = chat_participants.conversation_id
            AND self_cp.user_id = (SELECT public.app_user_id())
        )
      )
    )
  );

CREATE POLICY "chat_participants_insert"
  ON public.chat_participants FOR INSERT TO sem_app_role
  WITH CHECK (
    (SELECT public.app_is_super_admin())
    OR tenant_id = (SELECT public.app_tenant_id())
  );

CREATE POLICY "chat_participants_update"
  ON public.chat_participants FOR UPDATE TO sem_app_role
  USING (
    tenant_id = (SELECT public.app_tenant_id())
    AND user_id = (SELECT public.app_user_id())
  )
  WITH CHECK (
    tenant_id = (SELECT public.app_tenant_id())
    AND user_id = (SELECT public.app_user_id())
  );

CREATE POLICY "chat_participants_delete"
  ON public.chat_participants FOR DELETE TO sem_app_role
  USING (
    (SELECT public.app_is_super_admin())
    OR (tenant_id = (SELECT public.app_tenant_id()) AND (SELECT public.app_role()) = 'company_admin')
  );

-- chat_messages
CREATE POLICY "chat_messages_select"
  ON public.chat_messages FOR SELECT TO sem_app_role
  USING (
    deleted_at IS NULL
    AND (
      (SELECT public.app_is_super_admin())
      OR (
        tenant_id = (SELECT public.app_tenant_id())
        AND EXISTS (
          SELECT 1
          FROM public.chat_participants cp
          WHERE cp.conversation_id = chat_messages.conversation_id
            AND cp.tenant_id = chat_messages.tenant_id
            AND cp.user_id = (SELECT public.app_user_id())
        )
      )
    )
  );

CREATE POLICY "chat_messages_insert"
  ON public.chat_messages FOR INSERT TO sem_app_role
  WITH CHECK (
    sender_user_id = (SELECT public.app_user_id())
    AND (
      (SELECT public.app_is_super_admin())
      OR (
        tenant_id = (SELECT public.app_tenant_id())
        AND EXISTS (
          SELECT 1
          FROM public.chat_participants cp
          WHERE cp.conversation_id = chat_messages.conversation_id
            AND cp.tenant_id = chat_messages.tenant_id
            AND cp.user_id = (SELECT public.app_user_id())
        )
      )
    )
  );

CREATE POLICY "chat_messages_update"
  ON public.chat_messages FOR UPDATE TO sem_app_role
  USING (
    tenant_id = (SELECT public.app_tenant_id())
    AND sender_user_id = (SELECT public.app_user_id())
    AND deleted_at IS NULL
  )
  WITH CHECK (
    tenant_id = (SELECT public.app_tenant_id())
    AND sender_user_id = (SELECT public.app_user_id())
  );

CREATE POLICY "chat_messages_delete"
  ON public.chat_messages FOR DELETE TO sem_app_role
  USING (
    tenant_id = (SELECT public.app_tenant_id())
    AND (
      sender_user_id = (SELECT public.app_user_id())
      OR (SELECT public.app_role()) = 'company_admin'
    )
  );

-- machine_reports (multi-sede)
CREATE POLICY "machine_reports_select"
  ON public.machine_reports FOR SELECT TO sem_app_role
  USING (
    tenant_id = (SELECT public.app_tenant_id())
    AND (
      (SELECT public.app_role()) = 'company_admin'
      OR branch_id = (SELECT public.app_branch_id())
    )
  );

CREATE POLICY "machine_reports_insert"
  ON public.machine_reports FOR INSERT TO sem_app_role
  WITH CHECK (
    tenant_id = (SELECT public.app_tenant_id())
    AND (
      (SELECT public.app_role()) = 'company_admin'
      OR branch_id = (SELECT public.app_branch_id())
    )
  );

CREATE POLICY "machine_reports_update"
  ON public.machine_reports FOR UPDATE TO sem_app_role
  USING (
    tenant_id = (SELECT public.app_tenant_id())
    AND (
      (SELECT public.app_role()) = 'company_admin'
      OR (
        (SELECT public.app_role()) IN ('branch_manager', 'receptionist', 'trainer')
        AND branch_id = (SELECT public.app_branch_id())
      )
    )
  )
  WITH CHECK (
    tenant_id = (SELECT public.app_tenant_id())
    AND (
      (SELECT public.app_role()) = 'company_admin'
      OR (
        (SELECT public.app_role()) IN ('branch_manager', 'receptionist', 'trainer')
        AND branch_id = (SELECT public.app_branch_id())
      )
    )
  );

CREATE POLICY "machine_reports_delete"
  ON public.machine_reports FOR DELETE TO sem_app_role
  USING (
    tenant_id = (SELECT public.app_tenant_id())
    AND (SELECT public.app_role()) = 'company_admin'
  );

-- machine_report_votes
CREATE POLICY "machine_report_votes_select"
  ON public.machine_report_votes FOR SELECT TO sem_app_role
  USING (tenant_id = (SELECT public.app_tenant_id()));

CREATE POLICY "machine_report_votes_insert"
  ON public.machine_report_votes FOR INSERT TO sem_app_role
  WITH CHECK (
    tenant_id = (SELECT public.app_tenant_id())
    AND user_id = (SELECT public.app_user_id())
  );

CREATE POLICY "machine_report_votes_update"
  ON public.machine_report_votes FOR UPDATE TO sem_app_role
  USING (
    tenant_id = (SELECT public.app_tenant_id())
    AND user_id = (SELECT public.app_user_id())
  )
  WITH CHECK (
    tenant_id = (SELECT public.app_tenant_id())
    AND user_id = (SELECT public.app_user_id())
  );

CREATE POLICY "machine_report_votes_delete"
  ON public.machine_report_votes FOR DELETE TO sem_app_role
  USING (
    tenant_id = (SELECT public.app_tenant_id())
    AND (
      user_id = (SELECT public.app_user_id())
      OR (SELECT public.app_role()) = 'company_admin'
    )
  );

-- company_inbox (INSERT cliente; SELECT/UPDATE exclusivo company_admin y branch_manager)
CREATE POLICY "company_inbox_select"
  ON public.company_inbox FOR SELECT TO sem_app_role
  USING (
    tenant_id = (SELECT public.app_tenant_id())
    AND (
      (SELECT public.app_role()) = 'company_admin'
      OR (
        (SELECT public.app_role()) = 'branch_manager'
        AND (branch_id IS NULL OR branch_id = (SELECT public.app_branch_id()))
      )
    )
  );

CREATE POLICY "company_inbox_insert"
  ON public.company_inbox FOR INSERT TO sem_app_role
  WITH CHECK (
    tenant_id = (SELECT public.app_tenant_id())
    AND (SELECT public.app_role()) = 'client'
    AND (
      (is_anonymous = true AND sender_user_id IS NULL)
      OR (is_anonymous = false AND sender_user_id = (SELECT public.app_user_id()))
    )
  );

CREATE POLICY "company_inbox_update"
  ON public.company_inbox FOR UPDATE TO sem_app_role
  USING (
    tenant_id = (SELECT public.app_tenant_id())
    AND (
      (SELECT public.app_role()) = 'company_admin'
      OR (
        (SELECT public.app_role()) = 'branch_manager'
        AND (branch_id IS NULL OR branch_id = (SELECT public.app_branch_id()))
      )
    )
  )
  WITH CHECK (
    tenant_id = (SELECT public.app_tenant_id())
    AND (
      (SELECT public.app_role()) = 'company_admin'
      OR (
        (SELECT public.app_role()) = 'branch_manager'
        AND (branch_id IS NULL OR branch_id = (SELECT public.app_branch_id()))
      )
    )
  );

CREATE POLICY "company_inbox_delete"
  ON public.company_inbox FOR DELETE TO sem_app_role
  USING (
    tenant_id = (SELECT public.app_tenant_id())
    AND (SELECT public.app_role()) = 'company_admin'
  );

-- gym_events
CREATE POLICY "gym_events_select"
  ON public.gym_events FOR SELECT TO sem_app_role
  USING (
    tenant_id = (SELECT public.app_tenant_id())
    AND deleted_at IS NULL
    AND (
      is_published = true
      OR (SELECT public.app_role()) IN ('company_admin', 'branch_manager')
    )
  );

CREATE POLICY "gym_events_insert"
  ON public.gym_events FOR INSERT TO sem_app_role
  WITH CHECK (
    tenant_id = (SELECT public.app_tenant_id())
    AND (SELECT public.app_role()) IN ('company_admin', 'branch_manager')
  );

CREATE POLICY "gym_events_update"
  ON public.gym_events FOR UPDATE TO sem_app_role
  USING (
    tenant_id = (SELECT public.app_tenant_id())
    AND deleted_at IS NULL
    AND (SELECT public.app_role()) IN ('company_admin', 'branch_manager')
  )
  WITH CHECK (
    tenant_id = (SELECT public.app_tenant_id())
    AND (SELECT public.app_role()) IN ('company_admin', 'branch_manager')
  );

CREATE POLICY "gym_events_delete"
  ON public.gym_events FOR DELETE TO sem_app_role
  USING (
    tenant_id = (SELECT public.app_tenant_id())
    AND (SELECT public.app_role()) IN ('company_admin', 'branch_manager')
  );

-- appointments (aislado al tenant activo; el solapamiento inter-tenant lo bloquea EXCLUDE USING gist)
CREATE POLICY "appointments_select"
  ON public.appointments FOR SELECT TO sem_app_role
  USING (
    tenant_id = (SELECT public.app_tenant_id())
    AND (
      (SELECT public.app_role()) IN ('company_admin', 'branch_manager', 'receptionist')
      OR trainer_user_id = (SELECT public.app_user_id())
      OR EXISTS (
        SELECT 1
        FROM public.client_profiles cp
        WHERE cp.id = appointments.client_profile_id
          AND cp.tenant_id = appointments.tenant_id
          AND cp.user_id = (SELECT public.app_user_id())
      )
    )
  );

CREATE POLICY "appointments_insert"
  ON public.appointments FOR INSERT TO sem_app_role
  WITH CHECK (
    tenant_id = (SELECT public.app_tenant_id())
    AND (
      (SELECT public.app_role()) IN ('company_admin', 'branch_manager', 'receptionist')
      OR trainer_user_id = (SELECT public.app_user_id())
    )
  );

CREATE POLICY "appointments_update"
  ON public.appointments FOR UPDATE TO sem_app_role
  USING (
    tenant_id = (SELECT public.app_tenant_id())
    AND (
      (SELECT public.app_role()) IN ('company_admin', 'branch_manager', 'receptionist')
      OR trainer_user_id = (SELECT public.app_user_id())
    )
  )
  WITH CHECK (
    tenant_id = (SELECT public.app_tenant_id())
    AND (
      (SELECT public.app_role()) IN ('company_admin', 'branch_manager', 'receptionist')
      OR trainer_user_id = (SELECT public.app_user_id())
    )
  );

CREATE POLICY "appointments_delete"
  ON public.appointments FOR DELETE TO sem_app_role
  USING (
    tenant_id = (SELECT public.app_tenant_id())
    AND (
      (SELECT public.app_role()) IN ('company_admin', 'branch_manager')
      OR trainer_user_id = (SELECT public.app_user_id())
    )
  );

-- ai_usage_logs
CREATE POLICY "ai_usage_logs_select"
  ON public.ai_usage_logs FOR SELECT TO sem_app_role
  USING (
    (SELECT public.app_is_super_admin())
    OR (
      tenant_id = (SELECT public.app_tenant_id())
      AND (SELECT public.app_role()) = 'company_admin'
    )
  );

CREATE POLICY "ai_usage_logs_insert"
  ON public.ai_usage_logs FOR INSERT TO sem_app_role
  WITH CHECK (
    (SELECT public.app_is_super_admin())
    OR tenant_id = (SELECT public.app_tenant_id())
  );

CREATE POLICY "ai_usage_logs_update"
  ON public.ai_usage_logs FOR UPDATE TO sem_app_role
  USING ((SELECT public.app_is_super_admin()))
  WITH CHECK ((SELECT public.app_is_super_admin()));

CREATE POLICY "ai_usage_logs_delete"
  ON public.ai_usage_logs FOR DELETE TO sem_app_role
  USING ((SELECT public.app_is_super_admin()));
