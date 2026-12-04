-- 0005_biomechanics_private_records.down.sql
-- Revierte Dominio D en orden inverso

DROP TABLE IF EXISTS public.trainer_private_notes;
DROP TABLE IF EXISTS public.progress_photos;
DROP TABLE IF EXISTS public.inbody_records;
DROP TABLE IF EXISTS public.physical_tests;
DROP TABLE IF EXISTS public.anthropometry_records;
