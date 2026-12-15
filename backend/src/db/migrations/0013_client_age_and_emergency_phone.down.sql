-- 0013_client_age_and_emergency_phone.down.sql

ALTER TABLE public.client_profiles
  DROP COLUMN IF EXISTS emergency_phone,
  DROP COLUMN IF EXISTS age;
