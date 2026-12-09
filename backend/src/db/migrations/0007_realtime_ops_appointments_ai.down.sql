-- 0007_realtime_ops_appointments_ai.down.sql
-- Revierte RPC get_trainer_busy_slots y Dominio F en orden inverso

REVOKE EXECUTE ON FUNCTION public.get_trainer_busy_slots(UUID, TIMESTAMPTZ, TIMESTAMPTZ) FROM sem_app_role;
DROP FUNCTION IF EXISTS public.get_trainer_busy_slots(UUID, TIMESTAMPTZ, TIMESTAMPTZ);

DROP TABLE IF EXISTS public.ai_usage_logs;
DROP TABLE IF EXISTS public.appointments;
DROP TABLE IF EXISTS public.gym_events;
DROP TABLE IF EXISTS public.company_inbox;
DROP TABLE IF EXISTS public.machine_report_votes;
DROP TABLE IF EXISTS public.machine_reports;
DROP TABLE IF EXISTS public.chat_messages;
DROP TABLE IF EXISTS public.chat_participants;
DROP TABLE IF EXISTS public.chat_conversations;
DROP TABLE IF EXISTS public.floor_call_queue;
