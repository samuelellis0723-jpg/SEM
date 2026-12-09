-- 0003_identity_memberships_auth.down.sql
-- Revierte Dominio B y FKs diferidas en orden inverso

DROP TABLE IF EXISTS public.push_subscriptions;
DROP TABLE IF EXISTS public.pwa_invite_tokens;
DROP TABLE IF EXISTS public.auth_refresh_tokens;
DROP TABLE IF EXISTS public.tenant_memberships;

ALTER TABLE public.concierge_requests
  DROP CONSTRAINT IF EXISTS fk_concierge_requests_assigned_admin_id;

ALTER TABLE public.branches
  DROP CONSTRAINT IF EXISTS fk_branches_manager_user_id;

ALTER TABLE public.tenants
  DROP CONSTRAINT IF EXISTS fk_tenants_owner_user_id;

DROP TABLE IF EXISTS public.users;
