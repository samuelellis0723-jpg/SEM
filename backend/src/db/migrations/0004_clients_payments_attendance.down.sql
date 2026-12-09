-- 0004_clients_payments_attendance.down.sql
-- Revierte Dominio C en orden inverso

DROP TABLE IF EXISTS public.attendance_logs;
DROP TABLE IF EXISTS public.memberships_payments;
DROP TABLE IF EXISTS public.client_profiles;
