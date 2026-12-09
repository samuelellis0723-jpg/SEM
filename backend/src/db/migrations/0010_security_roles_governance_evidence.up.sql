-- 0010_security_roles_governance_evidence.up.sql
-- Dominio G: Catálogo relacional de roles, revocación persistente de JWT/kiosco,
-- recuperación de contraseña, gobernanza Ley N.° 8968, bitácora de integraciones
-- y base de evidencia científica (7 tablas nuevas + token_version en users).

-- 1. Columna token_version en public.users para invalidación inmediata de sesiones
ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS token_version INT NOT NULL DEFAULT 1;

-- 2. Tabla catálogo de roles (relación formal con tenant_memberships)
CREATE TABLE public.roles (
  code TEXT PRIMARY KEY,
  name_es TEXT NOT NULL,
  name_en TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO public.roles (code, name_es, name_en, description)
VALUES
  ('platform_super_admin', 'Super-Admin de Plataforma', 'Platform Super Admin', 'Gobernanza global de la plataforma SEM y aprobación de tenants.'),
  ('company_admin', 'Administrador de Empresa', 'Company Admin', 'Gestión integral del gimnasio o cadena multi-sede.'),
  ('branch_manager', 'Encargado de Sede', 'Branch Manager', 'Operación diaria y cartera de una sede específica.'),
  ('receptionist', 'Recepcionista / Kiosco', 'Receptionist / Kiosk', 'Control de acceso, pases diarios y pagos manuales en recepción.'),
  ('trainer', 'Entrenador', 'Trainer', 'Evaluación biomecánica, prescripción, aprobación de rutinas y piso en vivo.'),
  ('client', 'Cliente', 'Client', 'Acceso a PWA de entrenamiento, progreso, QR rotativo y privacidad.')
ON CONFLICT (code) DO NOTHING;

ALTER TABLE public.tenant_memberships
  ADD CONSTRAINT fk_tenant_memberships_role_code
  FOREIGN KEY (role) REFERENCES public.roles(code) ON DELETE RESTRICT;

CREATE INDEX idx_tenant_memberships_role
  ON public.tenant_memberships (role);

-- 3. Revocación persistente de tokens JWT y sesiones de kiosco
CREATE TABLE public.revoked_tokens (
  jti TEXT PRIMARY KEY,
  scope TEXT NOT NULL CHECK (scope IN ('user', 'kiosk:reception')),
  user_id UUID NULL REFERENCES public.users(id) ON DELETE CASCADE,
  tenant_id UUID NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_revoked_tokens_user_id
  ON public.revoked_tokens (user_id);

CREATE INDEX idx_revoked_tokens_tenant_id
  ON public.revoked_tokens (tenant_id);

CREATE INDEX idx_revoked_tokens_expires_at
  ON public.revoked_tokens (expires_at);

-- 4. Tokens de recuperación de contraseña (uso único, hash SHA-256)
CREATE TABLE public.password_reset_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ NULL,
  ip_address INET NULL,
  user_agent TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_password_reset_tokens_user_id
  ON public.password_reset_tokens (user_id);

CREATE INDEX idx_password_reset_tokens_expires_at
  ON public.password_reset_tokens (expires_at);

-- 5. Aceptaciones legales explícitas (Ley N.° 8968: Privacidad y Términos)
CREATE TABLE public.legal_acceptances (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  tenant_id UUID NULL REFERENCES public.tenants(id) ON DELETE SET NULL,
  document_type TEXT NOT NULL CHECK (
    document_type IN ('privacy_policy', 'terms_of_service', 'ai_disclaimer')
  ),
  document_version TEXT NOT NULL DEFAULT '1.0',
  accepted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ip_address INET NULL,
  user_agent TEXT NULL
);

CREATE INDEX idx_legal_acceptances_user_id
  ON public.legal_acceptances (user_id, accepted_at DESC);

CREATE INDEX idx_legal_acceptances_tenant_id
  ON public.legal_acceptances (tenant_id);

-- 6. Solicitudes de baja y anonimización de cuenta (Ley N.° 8968)
CREATE TABLE public.data_deletion_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  tenant_id UUID NULL REFERENCES public.tenants(id) ON DELETE SET NULL,
  email_hash TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'completed' CHECK (
    status IN ('requested', 'completed', 'rejected')
  ),
  reason TEXT NULL,
  legal_retention_note TEXT NOT NULL,
  notification_sent BOOLEAN NOT NULL DEFAULT false,
  requested_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  processed_at TIMESTAMPTZ NULL
);

CREATE INDEX idx_data_deletion_requests_user_id
  ON public.data_deletion_requests (user_id);

CREATE INDEX idx_data_deletion_requests_tenant_id
  ON public.data_deletion_requests (tenant_id);

-- 7. Bitácora de integraciones externas (n8n, BCCR, Resend, APIs científicas)
CREATE TABLE public.integration_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NULL REFERENCES public.tenants(id) ON DELETE SET NULL,
  integration_name TEXT NOT NULL,
  direction TEXT NOT NULL CHECK (direction IN ('inbound', 'outbound')),
  status TEXT NOT NULL CHECK (status IN ('success', 'error', 'timeout', 'rejected')),
  http_status INT NULL,
  latency_ms INT NULL,
  metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_integration_logs_tenant_id
  ON public.integration_logs (tenant_id);

CREATE INDEX idx_integration_logs_name_created
  ON public.integration_logs (integration_name, created_at DESC);

-- 8. Base de evidencia científica estandarizada (Markdown/JSON del Agente Investigador + RAG)
CREATE TABLE public.scientific_evidence_docs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  external_ref TEXT NOT NULL UNIQUE,
  source_api TEXT NOT NULL CHECK (
    source_api IN ('pubmed', 'europe_pmc', 'semantic_scholar', 'openalex', 'bjsm_rss', 'sem_internal')
  ),
  title TEXT NOT NULL,
  journal TEXT NULL,
  published_at DATE NULL,
  pathology_tags_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  muscle_groups_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  summary_markdown TEXT NOT NULL,
  structured_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  citation_url TEXT NULL,
  drive_file_id TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_scientific_evidence_docs_source
  ON public.scientific_evidence_docs (source_api, published_at DESC);

CREATE TRIGGER trg_scientific_evidence_docs_updated_at
  BEFORE UPDATE ON public.scientific_evidence_docs
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- RLS y privilegios para las 7 tablas nuevas (sin acceso a anon)
-- ============================================================================

REVOKE ALL ON TABLE
  public.roles,
  public.revoked_tokens,
  public.password_reset_tokens,
  public.legal_acceptances,
  public.data_deletion_requests,
  public.integration_logs,
  public.scientific_evidence_docs
FROM anon;

GRANT SELECT ON TABLE public.roles TO sem_app_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.revoked_tokens,
  public.password_reset_tokens,
  public.legal_acceptances,
  public.data_deletion_requests,
  public.integration_logs,
  public.scientific_evidence_docs
TO sem_app_role;

ALTER TABLE public.roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.roles FORCE ROW LEVEL SECURITY;
ALTER TABLE public.revoked_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.revoked_tokens FORCE ROW LEVEL SECURITY;
ALTER TABLE public.password_reset_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.password_reset_tokens FORCE ROW LEVEL SECURITY;
ALTER TABLE public.legal_acceptances ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.legal_acceptances FORCE ROW LEVEL SECURITY;
ALTER TABLE public.data_deletion_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.data_deletion_requests FORCE ROW LEVEL SECURITY;
ALTER TABLE public.integration_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.integration_logs FORCE ROW LEVEL SECURITY;
ALTER TABLE public.scientific_evidence_docs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scientific_evidence_docs FORCE ROW LEVEL SECURITY;

-- roles: lectura pública para sesiones autenticadas en sem_app_role
CREATE POLICY "roles_select"
  ON public.roles FOR SELECT TO sem_app_role
  USING (true);

-- revoked_tokens: solo super-admin o propio usuario
CREATE POLICY "revoked_tokens_select"
  ON public.revoked_tokens FOR SELECT TO sem_app_role
  USING (
    (SELECT public.app_is_super_admin())
    OR user_id = (SELECT public.app_user_id())
  );

CREATE POLICY "revoked_tokens_insert"
  ON public.revoked_tokens FOR INSERT TO sem_app_role
  WITH CHECK (
    (SELECT public.app_is_super_admin())
    OR user_id = (SELECT public.app_user_id())
    OR (scope = 'kiosk:reception' AND tenant_id = (SELECT public.app_tenant_id()))
  );

-- password_reset_tokens: solo super-admin o propio usuario
CREATE POLICY "password_reset_tokens_select"
  ON public.password_reset_tokens FOR SELECT TO sem_app_role
  USING (
    (SELECT public.app_is_super_admin())
    OR user_id = (SELECT public.app_user_id())
  );

CREATE POLICY "password_reset_tokens_insert"
  ON public.password_reset_tokens FOR INSERT TO sem_app_role
  WITH CHECK (
    (SELECT public.app_is_super_admin())
    OR user_id = (SELECT public.app_user_id())
  );

-- legal_acceptances: propio usuario o super-admin
CREATE POLICY "legal_acceptances_select"
  ON public.legal_acceptances FOR SELECT TO sem_app_role
  USING (
    (SELECT public.app_is_super_admin())
    OR user_id = (SELECT public.app_user_id())
  );

CREATE POLICY "legal_acceptances_insert"
  ON public.legal_acceptances FOR INSERT TO sem_app_role
  WITH CHECK (
    (SELECT public.app_is_super_admin())
    OR user_id = (SELECT public.app_user_id())
  );

-- data_deletion_requests: propio usuario o super-admin
CREATE POLICY "data_deletion_requests_select"
  ON public.data_deletion_requests FOR SELECT TO sem_app_role
  USING (
    (SELECT public.app_is_super_admin())
    OR user_id = (SELECT public.app_user_id())
  );

CREATE POLICY "data_deletion_requests_insert"
  ON public.data_deletion_requests FOR INSERT TO sem_app_role
  WITH CHECK (
    (SELECT public.app_is_super_admin())
    OR user_id = (SELECT public.app_user_id())
  );

-- integration_logs: super-admin o admin del tenant
CREATE POLICY "integration_logs_select"
  ON public.integration_logs FOR SELECT TO sem_app_role
  USING (
    (SELECT public.app_is_super_admin())
    OR (
      tenant_id = (SELECT public.app_tenant_id())
      AND (SELECT public.app_role()) IN ('company_admin', 'branch_manager')
    )
  );

CREATE POLICY "integration_logs_insert"
  ON public.integration_logs FOR INSERT TO sem_app_role
  WITH CHECK (
    (SELECT public.app_is_super_admin())
    OR tenant_id IS NULL
    OR tenant_id = (SELECT public.app_tenant_id())
  );

-- scientific_evidence_docs: lectura global para entrenadores/clientes/admins, escritura solo super-admin
CREATE POLICY "scientific_evidence_docs_select"
  ON public.scientific_evidence_docs FOR SELECT TO sem_app_role
  USING (true);

CREATE POLICY "scientific_evidence_docs_insert"
  ON public.scientific_evidence_docs FOR INSERT TO sem_app_role
  WITH CHECK ((SELECT public.app_is_super_admin()));

CREATE POLICY "scientific_evidence_docs_update"
  ON public.scientific_evidence_docs FOR UPDATE TO sem_app_role
  USING ((SELECT public.app_is_super_admin()))
  WITH CHECK ((SELECT public.app_is_super_admin()));
