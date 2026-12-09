-- 0006_catalog_and_prescription.down.sql
-- Revierte Dominio E y FK diferida en orden inverso

DROP TABLE IF EXISTS public.post_session_feedback;
DROP TABLE IF EXISTS public.workout_set_logs;
DROP TABLE IF EXISTS public.workout_sessions;
DROP TABLE IF EXISTS public.routine_exercises;
DROP TABLE IF EXISTS public.routine_days;
DROP TABLE IF EXISTS public.microcycles_weeks;

ALTER TABLE public.progress_photos
  DROP CONSTRAINT IF EXISTS fk_progress_photos_mesocycle_id;

DROP TABLE IF EXISTS public.mesocycles;
DROP TABLE IF EXISTS public.trainer_templates;
DROP TABLE IF EXISTS public.animation_requests;
DROP TABLE IF EXISTS public.exercises_catalog;
