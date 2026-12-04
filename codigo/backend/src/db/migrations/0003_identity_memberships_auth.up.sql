-- 0003_identity_memberships_auth.up.sql
-- Dominio B: Identidad unificada, roles, sesiones y push (5 tablas) + FKs diferidas

CREATE TABLE public.users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL,
  email_normalized TEXT GENERATED ALWAYS AS (lower(trim(email))) STORED,
  password_hash TEXT NOT NULL,
  full_name TEXT NOT NULL,
  national_id TEXT NULL,
  phone TEXT NULL,
  avatar_storage_path TEXT NULL,
  preferred_locale TEXT NOT NULL DEFAULT 'es' CHECK (preferred_locale IN ('es', 'en')),
  is_platform_super_admin BOOLEAN NOT NULL DEFAULT false,
  is_verified_trainer BOOLEAN NOT NULL DEFAULT false,
  trainer_certifications_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  kiosk_pin_hash TEXT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  last_login_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ NULL
);

CREATE UNIQUE INDEX uq_users_email_normalized_active
  ON public.users (email_normalized)
  WHERE deleted_at IS NULL;

CREATE UNIQUE INDEX uq_users_national_id_active
  ON public.users (national_id)
  WHERE national_id IS NOT NULL AND deleted_at IS NULL;

CREATE TRIGGER trg_users_updated_at
  BEFORE UPDATE ON public.users
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Claves foráneas diferidas desde Dominio A hacia public.users
ALTER TABLE public.tenants
  ADD CONSTRAINT fk_tenants_owner_user_id
  FOREIGN KEY (owner_user_id) REFERENCES public.users(id) ON DELETE SET NULL;

ALTER TABLE public.branches
  ADD CONSTRAINT fk_branches_manager_user_id
  FOREIGN KEY (manager_user_id) REFERENCES public.users(id) ON DELETE SET NULL;

ALTER TABLE public.concierge_requests
  ADD CONSTRAINT fk_concierge_requests_assigned_admin_id
  FOREIGN KEY (assigned_admin_id) REFERENCES public.users(id) ON DELETE SET NULL;

CREATE TABLE public.tenant_memberships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  default_branch_id UUID NULL REFERENCES public.branches(id) ON DELETE SET NULL,
  active_branch_id UUID NULL REFERENCES public.branches(id) ON DELETE SET NULL,
  role TEXT NOT NULL CHECK (
    role IN ('company_admin', 'branch_manager', 'receptionist', 'trainer', 'client')
  ),
  shift_status TEXT NOT NULL DEFAULT 'off_duty' CHECK (
    shift_status IN ('off_duty', 'on_duty', 'in_evaluation')
  ),
  shift_started_at TIMESTAMPTZ NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (
    status IN ('invited', 'active', 'suspended', 'removed')
  ),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_tenant_memberships_tenant_user UNIQUE (tenant_id, user_id)
);

CREATE INDEX idx_tenant_memberships_tenant_id
  ON public.tenant_memberships (tenant_id);

CREATE INDEX idx_tenant_memberships_default_branch_id
  ON public.tenant_memberships (default_branch_id);

CREATE INDEX idx_tenant_memberships_active_branch_id
  ON public.tenant_memberships (active_branch_id);

CREATE INDEX idx_memberships_user_active
  ON public.tenant_memberships (user_id, status);

CREATE INDEX idx_memberships_tenant_branch_shift
  ON public.tenant_memberships (tenant_id, active_branch_id, shift_status)
  WHERE role = 'trainer' AND status = 'active';

CREATE TRIGGER trg_tenant_memberships_updated_at
  BEFORE UPDATE ON public.tenant_memberships
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.auth_refresh_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  active_tenant_id UUID NULL REFERENCES public.tenants(id) ON DELETE SET NULL,
  replaced_by_token_id UUID NULL REFERENCES public.auth_refresh_tokens(id) ON DELETE SET NULL,
  token_hash TEXT NOT NULL UNIQUE,
  family_id UUID NOT NULL,
  user_agent TEXT NULL,
  ip_address INET NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_auth_refresh_tokens_user_id
  ON public.auth_refresh_tokens (user_id);

CREATE INDEX idx_auth_refresh_tokens_active_tenant_id
  ON public.auth_refresh_tokens (active_tenant_id);

CREATE INDEX idx_auth_refresh_tokens_replaced_by_token_id
  ON public.auth_refresh_tokens (replaced_by_token_id);

CREATE INDEX idx_auth_refresh_tokens_family_id
  ON public.auth_refresh_tokens (family_id);

CREATE TABLE public.pwa_invite_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  branch_id UUID NULL REFERENCES public.branches(id) ON DELETE SET NULL,
  target_user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  created_by_user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  target_email TEXT NULL,
  target_role TEXT NOT NULL CHECK (
    target_role IN ('company_admin', 'branch_manager', 'receptionist', 'trainer', 'client')
  ),
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '48 hours'),
  consumed_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_pwa_invite_tokens_tenant_id
  ON public.pwa_invite_tokens (tenant_id);

CREATE INDEX idx_pwa_invite_tokens_branch_id
  ON public.pwa_invite_tokens (branch_id);

CREATE INDEX idx_pwa_invite_tokens_target_user_id
  ON public.pwa_invite_tokens (target_user_id);

CREATE INDEX idx_pwa_invite_tokens_created_by_user_id
  ON public.pwa_invite_tokens (created_by_user_id);

CREATE TABLE public.push_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  endpoint TEXT NOT NULL,
  p256dh_key TEXT NOT NULL,
  auth_key TEXT NOT NULL,
  device_label TEXT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  last_used_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_push_subscriptions_user_endpoint UNIQUE (user_id, endpoint)
);

CREATE INDEX idx_push_subscriptions_user_id
  ON public.push_subscriptions (user_id);

CREATE INDEX idx_push_subscriptions_tenant_id
  ON public.push_subscriptions (tenant_id);

CREATE TRIGGER trg_push_subscriptions_updated_at
  BEFORE UPDATE ON public.push_subscriptions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
