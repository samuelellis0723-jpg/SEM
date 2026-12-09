-- 0008_rls_policies_all_tables.down.sql
-- Elimina todas las políticas RLS creadas en las 36 tablas y revierte RLS para re-aplicación limpia.

DO $$
DECLARE
  pol RECORD;
  tbl TEXT;
  all_tables TEXT[] := ARRAY[
    'tenants',
    'branches',
    'concierge_requests',
    'users',
    'tenant_memberships',
    'auth_refresh_tokens',
    'pwa_invite_tokens',
    'push_subscriptions',
    'client_profiles',
    'memberships_payments',
    'attendance_logs',
    'anthropometry_records',
    'physical_tests',
    'inbody_records',
    'progress_photos',
    'trainer_private_notes',
    'exercises_catalog',
    'animation_requests',
    'trainer_templates',
    'mesocycles',
    'microcycles_weeks',
    'routine_days',
    'routine_exercises',
    'workout_sessions',
    'workout_set_logs',
    'post_session_feedback',
    'floor_call_queue',
    'chat_conversations',
    'chat_participants',
    'chat_messages',
    'machine_reports',
    'machine_report_votes',
    'company_inbox',
    'gym_events',
    'appointments',
    'ai_usage_logs'
  ];
BEGIN
  FOREACH tbl IN ARRAY all_tables LOOP
    IF to_regclass(format('public.%I', tbl)) IS NOT NULL THEN
      FOR pol IN
        SELECT policyname
        FROM pg_policies
        WHERE schemaname = 'public' AND tablename = tbl
      LOOP
        EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', pol.policyname, tbl);
      END LOOP;

      EXECUTE format('ALTER TABLE public.%I NO FORCE ROW LEVEL SECURITY', tbl);
      EXECUTE format('ALTER TABLE public.%I DISABLE ROW LEVEL SECURITY', tbl);
    END IF;
  END LOOP;

  IF to_regclass('public.schema_migrations') IS NOT NULL THEN
    EXECUTE 'ALTER TABLE public.schema_migrations DISABLE ROW LEVEL SECURITY';
  END IF;
END
$$;
