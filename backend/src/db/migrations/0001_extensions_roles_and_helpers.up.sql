-- 0001_extensions_roles_and_helpers.up.sql
-- Extensiones base, rol de aplicación sem_app_role (NOBYPASSRLS),
-- tabla de control public.schema_migrations y funciones helper STABLE para RLS.

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS btree_gist;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'sem_app_role') THEN
    CREATE ROLE sem_app_role NOLOGIN NOBYPASSRLS NOSUPERUSER NOCREATEDB NOCREATEROLE;
  END IF;
  -- En Supabase Cloud el usuario postgres no es superusuario; necesita membresía explícita para SET LOCAL ROLE sem_app_role
  BEGIN
    EXECUTE format('GRANT sem_app_role TO %I', current_user);
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;
END
$$;

GRANT USAGE ON SCHEMA public TO sem_app_role;

CREATE TABLE IF NOT EXISTS public.schema_migrations (
  version TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  checksum TEXT NOT NULL,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Funciones helper STABLE (invocar siempre como (SELECT public.app_*()) en RLS)
CREATE OR REPLACE FUNCTION public.app_user_id()
RETURNS UUID
LANGUAGE sql
STABLE
SET search_path = public, pg_temp
AS $$
  SELECT NULLIF(current_setting('app.user_id', true), '')::uuid;
$$;

CREATE OR REPLACE FUNCTION public.app_tenant_id()
RETURNS UUID
LANGUAGE sql
STABLE
SET search_path = public, pg_temp
AS $$
  SELECT NULLIF(current_setting('app.tenant_id', true), '')::uuid;
$$;

CREATE OR REPLACE FUNCTION public.app_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SET search_path = public, pg_temp
AS $$
  SELECT NULLIF(current_setting('app.role', true), '');
$$;

CREATE OR REPLACE FUNCTION public.app_branch_id()
RETURNS UUID
LANGUAGE sql
STABLE
SET search_path = public, pg_temp
AS $$
  SELECT NULLIF(current_setting('app.branch_id', true), '')::uuid;
$$;

CREATE OR REPLACE FUNCTION public.app_is_super_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE(NULLIF(current_setting('app.is_super_admin', true), '')::boolean, false);
$$;

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.app_user_id() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.app_tenant_id() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.app_role() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.app_branch_id() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.app_is_super_admin() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.set_updated_at() FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.app_user_id() TO sem_app_role;
GRANT EXECUTE ON FUNCTION public.app_tenant_id() TO sem_app_role;
GRANT EXECUTE ON FUNCTION public.app_role() TO sem_app_role;
GRANT EXECUTE ON FUNCTION public.app_branch_id() TO sem_app_role;
GRANT EXECUTE ON FUNCTION public.app_is_super_admin() TO sem_app_role;
