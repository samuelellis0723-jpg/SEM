-- 0001_extensions_roles_and_helpers.down.sql
-- Revierte funciones helper y privilegios de sem_app_role.
-- No elimina extensiones compartidas ni la tabla schema_migrations en producción.

REVOKE EXECUTE ON FUNCTION public.app_user_id() FROM sem_app_role;
REVOKE EXECUTE ON FUNCTION public.app_tenant_id() FROM sem_app_role;
REVOKE EXECUTE ON FUNCTION public.app_role() FROM sem_app_role;
REVOKE EXECUTE ON FUNCTION public.app_branch_id() FROM sem_app_role;
REVOKE EXECUTE ON FUNCTION public.app_is_super_admin() FROM sem_app_role;

DROP FUNCTION IF EXISTS public.set_updated_at();
DROP FUNCTION IF EXISTS public.app_is_super_admin();
DROP FUNCTION IF EXISTS public.app_branch_id();
DROP FUNCTION IF EXISTS public.app_role();
DROP FUNCTION IF EXISTS public.app_tenant_id();
DROP FUNCTION IF EXISTS public.app_user_id();

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'sem_app_role') THEN
    REVOKE USAGE ON SCHEMA public FROM sem_app_role;
  END IF;
END
$$;
