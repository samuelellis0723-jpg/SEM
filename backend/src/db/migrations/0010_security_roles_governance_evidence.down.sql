-- 0010_security_roles_governance_evidence.down.sql
-- Reversión limpia de Dominio G

DROP TABLE IF EXISTS public.scientific_evidence_docs CASCADE;
DROP TABLE IF EXISTS public.integration_logs CASCADE;
DROP TABLE IF EXISTS public.data_deletion_requests CASCADE;
DROP TABLE IF EXISTS public.legal_acceptances CASCADE;
DROP TABLE IF EXISTS public.password_reset_tokens CASCADE;
DROP TABLE IF EXISTS public.revoked_tokens CASCADE;

ALTER TABLE public.tenant_memberships
  DROP CONSTRAINT IF EXISTS fk_tenant_memberships_role_code;

DROP INDEX IF EXISTS public.idx_tenant_memberships_role;
DROP TABLE IF EXISTS public.roles CASCADE;

ALTER TABLE public.users
  DROP COLUMN IF EXISTS token_version;
