-- 0004_clients_payments_attendance.up.sql
-- Dominio C: Clientes, pagos 100 % manuales y acceso/presencia (3 tablas)

CREATE TABLE public.client_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  home_branch_id UUID NULL REFERENCES public.branches(id) ON DELETE SET NULL,
  assigned_trainer_id UUID NULL REFERENCES public.users(id) ON DELETE SET NULL,
  national_id TEXT NOT NULL,
  birth_date DATE NULL,
  biological_sex TEXT NULL CHECK (biological_sex IN ('male', 'female', 'other')),
  primary_goal TEXT NULL,
  sport_discipline TEXT NULL,
  training_days_per_week SMALLINT NULL CHECK (training_days_per_week BETWEEN 1 AND 7),
  onboarding_state TEXT NOT NULL DEFAULT 'day_zero' CHECK (
    onboarding_state IN ('day_zero', 'pending_approval', 'active', 'ramp_mode', 'inactive')
  ),
  medical_flags_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  blocked_patterns_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  modality TEXT NOT NULL DEFAULT 'in_person' CHECK (
    modality IN ('in_person', 'virtual', 'hybrid')
  ),
  portability_consent BOOLEAN NOT NULL DEFAULT false,
  biometric_template_ref TEXT NULL,
  last_attendance_at TIMESTAMPTZ NULL,
  absence_alert_sent_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ NULL,
  CONSTRAINT uq_client_profiles_tenant_user UNIQUE (tenant_id, user_id)
);

CREATE UNIQUE INDEX uq_client_profiles_tenant_national_id_active
  ON public.client_profiles (tenant_id, national_id)
  WHERE deleted_at IS NULL;

CREATE INDEX idx_client_profiles_tenant_id
  ON public.client_profiles (tenant_id);

CREATE INDEX idx_client_profiles_user_id
  ON public.client_profiles (user_id);

CREATE INDEX idx_client_profiles_home_branch_id
  ON public.client_profiles (home_branch_id);

CREATE INDEX idx_client_profiles_assigned_trainer_id
  ON public.client_profiles (assigned_trainer_id);

CREATE INDEX idx_clients_tenant_trainer_state
  ON public.client_profiles (tenant_id, assigned_trainer_id, onboarding_state)
  WHERE deleted_at IS NULL;

CREATE INDEX idx_clients_tenant_absence
  ON public.client_profiles (tenant_id, last_attendance_at)
  WHERE deleted_at IS NULL AND onboarding_state = 'active';

CREATE TRIGGER trg_client_profiles_updated_at
  BEFORE UPDATE ON public.client_profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.memberships_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
  branch_id UUID NULL REFERENCES public.branches(id) ON DELETE SET NULL,
  client_profile_id UUID NOT NULL REFERENCES public.client_profiles(id) ON DELETE RESTRICT,
  recorded_by_user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  record_type TEXT NOT NULL DEFAULT 'membership' CHECK (
    record_type IN ('membership', 'day_pass', 'adjustment')
  ),
  amount NUMERIC(12, 2) NOT NULL CHECK (amount >= 0),
  currency TEXT NOT NULL DEFAULT 'CRC' CHECK (currency IN ('CRC', 'USD')),
  payment_method TEXT NOT NULL CHECK (
    payment_method IN ('sinpe', 'transfer', 'cash', 'card', 'other')
  ),
  reference_code TEXT NULL,
  receipt_storage_path TEXT NULL,
  period_start DATE NOT NULL,
  period_end DATE NOT NULL,
  grace_days_override SMALLINT NULL CHECK (grace_days_override BETWEEN 0 AND 3),
  status TEXT NOT NULL DEFAULT 'paid' CHECK (
    status IN ('paid', 'pending', 'overdue', 'day_pass_authorized', 'voided')
  ),
  notes TEXT NULL,
  paid_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_memberships_payments_period CHECK (period_end >= period_start)
);

CREATE INDEX idx_memberships_payments_tenant_id
  ON public.memberships_payments (tenant_id);

CREATE INDEX idx_memberships_payments_branch_id
  ON public.memberships_payments (branch_id);

CREATE INDEX idx_memberships_payments_client_profile_id
  ON public.memberships_payments (client_profile_id);

CREATE INDEX idx_memberships_payments_recorded_by_user_id
  ON public.memberships_payments (recorded_by_user_id);

CREATE INDEX idx_payments_client_period
  ON public.memberships_payments (tenant_id, client_profile_id, period_end DESC);

CREATE TRIGGER trg_memberships_payments_updated_at
  BEFORE UPDATE ON public.memberships_payments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.attendance_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
  branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE RESTRICT,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  client_profile_id UUID NULL REFERENCES public.client_profiles(id) ON DELETE SET NULL,
  scanned_by_user_id UUID NULL REFERENCES public.users(id) ON DELETE SET NULL,
  user_role TEXT NOT NULL CHECK (user_role IN ('client', 'trainer')),
  check_in_method TEXT NOT NULL CHECK (
    check_in_method IN ('qr_hmac', 'national_id', 'fingerprint_adapter', 'trainer_scanner')
  ),
  payment_semaphore TEXT NULL CHECK (
    payment_semaphore IN ('green', 'amber_grace', 'terracotta_overdue', 'day_pass')
  ),
  checked_in_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL,
  checked_out_at TIMESTAMPTZ NULL,
  checkout_reason TEXT NULL CHECK (
    checkout_reason IN ('session_completed', 'manual_checkout', 'ttl_expired')
  ),
  CONSTRAINT chk_attendance_logs_expires CHECK (expires_at > checked_in_at)
);

CREATE INDEX idx_attendance_logs_tenant_id
  ON public.attendance_logs (tenant_id);

CREATE INDEX idx_attendance_logs_branch_id
  ON public.attendance_logs (branch_id);

CREATE INDEX idx_attendance_logs_user_id
  ON public.attendance_logs (user_id);

CREATE INDEX idx_attendance_logs_client_profile_id
  ON public.attendance_logs (client_profile_id);

CREATE INDEX idx_attendance_logs_scanned_by_user_id
  ON public.attendance_logs (scanned_by_user_id);

CREATE INDEX idx_attendance_active_presence
  ON public.attendance_logs (tenant_id, branch_id, expires_at DESC)
  INCLUDE (user_id, client_profile_id)
  WHERE checked_out_at IS NULL;

CREATE INDEX idx_attendance_tenant_branch_date
  ON public.attendance_logs (tenant_id, branch_id, checked_in_at DESC, id DESC);
