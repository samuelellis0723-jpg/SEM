-- 0002_tenants_branches_concierge.down.sql
-- Revierte Dominio A en orden inverso

DROP TABLE IF EXISTS public.concierge_requests;
DROP TABLE IF EXISTS public.branches;
DROP TABLE IF EXISTS public.tenants;
