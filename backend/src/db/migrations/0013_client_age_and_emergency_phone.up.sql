-- 0013_client_age_and_emergency_phone.up.sql
-- Agrega edad (age) y número en caso de emergencias (emergency_phone) al perfil del cliente.

ALTER TABLE public.client_profiles
  ADD COLUMN IF NOT EXISTS age SMALLINT NULL CHECK (age IS NULL OR (age BETWEEN 1 AND 120)),
  ADD COLUMN IF NOT EXISTS emergency_phone TEXT NULL;
