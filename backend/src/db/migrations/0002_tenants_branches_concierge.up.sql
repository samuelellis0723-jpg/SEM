-- 0002_tenants_branches_concierge.up.sql
-- Dominio A: Multi-tenancy, sedes y flujo Concierge (3 tablas)

CREATE TABLE public.tenants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id UUID NULL,
  slug TEXT NOT NULL,
  name TEXT NOT NULL,
  tenant_type TEXT NOT NULL CHECK (tenant_type IN ('flagship', 'gym_b2b', 'independent')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (
    status IN ('pending', 'contacting', 'brand_configuring', 'active', 'suspended', 'rejected')
  ),
  currency TEXT NOT NULL DEFAULT 'CRC' CHECK (currency IN ('CRC', 'USD')),
  grace_days SMALLINT NOT NULL DEFAULT 3 CHECK (grace_days BETWEEN 0 AND 3),
  client_quota INT NULL CHECK (client_quota IS NULL OR client_quota >= 0),
  branch_quota INT NOT NULL DEFAULT 1 CHECK (branch_quota >= 1),
  logo_storage_path TEXT NULL,
  brand_tokens_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  svg_color_matrix TEXT NOT NULL,
  wcag_contrast_ratio NUMERIC(4, 2) NOT NULL CHECK (wcag_contrast_ratio >= 4.50),
  brand_theme_mode TEXT NOT NULL DEFAULT 'light' CHECK (brand_theme_mode IN ('light', 'dark')),
  brand_locked BOOLEAN NOT NULL DEFAULT true,
  qr_hmac_secret_enc TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ NULL
);

CREATE UNIQUE INDEX uq_tenants_slug_active
  ON public.tenants (slug)
  WHERE deleted_at IS NULL;

CREATE INDEX idx_tenants_owner_user_id
  ON public.tenants (owner_user_id);

CREATE TRIGGER trg_tenants_updated_at
  BEFORE UPDATE ON public.tenants
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.branches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
  manager_user_id UUID NULL,
  name TEXT NOT NULL,
  code TEXT NOT NULL,
  address TEXT NULL,
  timezone TEXT NOT NULL DEFAULT 'America/Costa_Rica',
  kiosk_pin_hash TEXT NULL,
  biometric_adapter_type TEXT NOT NULL DEFAULT 'none' CHECK (
    biometric_adapter_type IN ('none', 'zkteco_bridge', 'webauthn_usb', 'custom_http')
  ),
  biometric_adapter_config JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_primary BOOLEAN NOT NULL DEFAULT false,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ NULL
);

CREATE UNIQUE INDEX uq_branches_tenant_code_active
  ON public.branches (tenant_id, code)
  WHERE deleted_at IS NULL;

CREATE INDEX idx_branches_tenant_id
  ON public.branches (tenant_id);

CREATE INDEX idx_branches_manager_user_id
  ON public.branches (manager_user_id);

CREATE TRIGGER trg_branches_updated_at
  BEFORE UPDATE ON public.branches
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.concierge_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  assigned_admin_id UUID NULL,
  created_tenant_id UUID NULL REFERENCES public.tenants(id) ON DELETE SET NULL,
  request_type TEXT NOT NULL CHECK (request_type IN ('gym_b2b', 'independent_trainer')),
  contact_name TEXT NOT NULL,
  contact_email TEXT NOT NULL,
  contact_phone TEXT NULL,
  organization_name TEXT NULL,
  estimated_branches INT NOT NULL DEFAULT 1 CHECK (estimated_branches >= 1),
  estimated_clients INT NULL CHECK (estimated_clients IS NULL OR estimated_clients >= 0),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (
    status IN ('pending', 'contacting', 'brand_configuring', 'approved', 'rejected')
  ),
  brand_pdf_storage_path TEXT NULL,
  notes TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_concierge_requests_assigned_admin_id
  ON public.concierge_requests (assigned_admin_id);

CREATE INDEX idx_concierge_requests_created_tenant_id
  ON public.concierge_requests (created_tenant_id);

CREATE INDEX idx_concierge_requests_status_created
  ON public.concierge_requests (status, created_at DESC);

CREATE TRIGGER trg_concierge_requests_updated_at
  BEFORE UPDATE ON public.concierge_requests
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
