import { solicitarApi } from './apiCliente.js';

export function obtenerTemaPublicoTenant(slug, opciones = {}) {
  return solicitarApi(`/api/v1/public/tenants/${encodeURIComponent(slug)}/theme`, {
    ...opciones,
    method: 'GET',
    reintentarRefresh: false,
  });
}

export function enviarSolicitudConcierge(payload, opciones = {}) {
  return solicitarApi('/api/v1/public/concierge-requests', {
    ...opciones,
    method: 'POST',
    body: payload,
    reintentarRefresh: false,
  });
}

export function obtenerResumenSuperAdmin(opciones = {}) {
  return solicitarApi('/api/v1/super-admin/dashboard', {
    ...opciones,
    method: 'GET',
  });
}

export function listarSolicitudesConcierge(query = {}, opciones = {}) {
  return solicitarApi('/api/v1/super-admin/concierge-requests', {
    ...opciones,
    method: 'GET',
    query,
  });
}

export function actualizarSolicitudConcierge(requestId, payload, opciones = {}) {
  return solicitarApi(
    `/api/v1/super-admin/concierge-requests/${encodeURIComponent(requestId)}`,
    {
      ...opciones,
      method: 'PATCH',
      body: payload,
    },
  );
}

export function aprobarSolicitudConcierge(requestId, payload, opciones = {}) {
  return solicitarApi(
    `/api/v1/super-admin/concierge-requests/${encodeURIComponent(requestId)}/approve`,
    {
      ...opciones,
      method: 'POST',
      body: payload,
    },
  );
}

export function rechazarSolicitudConcierge(requestId, payload, opciones = {}) {
  return solicitarApi(
    `/api/v1/super-admin/concierge-requests/${encodeURIComponent(requestId)}/reject`,
    {
      ...opciones,
      method: 'POST',
      body: payload,
    },
  );
}

export function listarTenantsSuperAdmin(query = {}, opciones = {}) {
  return solicitarApi('/api/v1/super-admin/tenants', {
    ...opciones,
    method: 'GET',
    query,
  });
}

export function obtenerTenantSuperAdmin(tenantId, opciones = {}) {
  return solicitarApi(`/api/v1/super-admin/tenants/${encodeURIComponent(tenantId)}`, {
    ...opciones,
    method: 'GET',
  });
}

export function suspenderTenant(tenantId, payload, opciones = {}) {
  return solicitarApi(`/api/v1/super-admin/tenants/${encodeURIComponent(tenantId)}/suspend`, {
    ...opciones,
    method: 'POST',
    body: payload,
  });
}

export function reactivarTenant(tenantId, opciones = {}) {
  return solicitarApi(
    `/api/v1/super-admin/tenants/${encodeURIComponent(tenantId)}/reactivate`,
    {
      ...opciones,
      method: 'POST',
    },
  );
}

export function actualizarCuotaIaTenant(tenantId, payload, opciones = {}) {
  return solicitarApi(
    `/api/v1/super-admin/tenants/${encodeURIComponent(tenantId)}/ai-quota`,
    {
      ...opciones,
      method: 'PATCH',
      body: payload,
    },
  );
}

export function calcularMarcaTenant(tenantId, payload, opciones = {}) {
  return solicitarApi(
    `/api/v1/super-admin/tenants/${encodeURIComponent(tenantId)}/brand-studio/compute`,
    {
      ...opciones,
      method: 'POST',
      body: payload,
    },
  );
}

export function extraerMarcaDesdePdf(tenantId, archivoPdf, opciones = {}) {
  const formData = new FormData();
  formData.append('brandBookPdf', archivoPdf);
  return solicitarApi(
    `/api/v1/super-admin/tenants/${encodeURIComponent(tenantId)}/brand-studio/extract-pdf`,
    {
      ...opciones,
      method: 'POST',
      body: formData,
    },
  );
}

export function publicarMarcaTenant(tenantId, payload, opciones = {}) {
  return solicitarApi(
    `/api/v1/super-admin/tenants/${encodeURIComponent(tenantId)}/brand-studio/publish`,
    {
      ...opciones,
      method: 'PUT',
      body: payload,
    },
  );
}

export function listarSolicitudesAnimacion(query = {}, opciones = {}) {
  return solicitarApi('/api/v1/super-admin/exercise-requests', {
    ...opciones,
    method: 'GET',
    query,
  });
}

export function aprobarSolicitudAnimacion(requestId, payload, opciones = {}) {
  return solicitarApi(
    `/api/v1/super-admin/exercise-requests/${encodeURIComponent(requestId)}/approve`,
    {
      ...opciones,
      method: 'POST',
      body: payload,
    },
  );
}

export function rechazarSolicitudAnimacion(requestId, payload, opciones = {}) {
  return solicitarApi(
    `/api/v1/super-admin/exercise-requests/${encodeURIComponent(requestId)}/reject`,
    {
      ...opciones,
      method: 'POST',
      body: payload,
    },
  );
}

export function solicitarAnimacionEjercicio(payload, opciones = {}) {
  return solicitarApi('/api/v1/exercise-animation-requests', {
    ...opciones,
    method: 'POST',
    body: payload,
  });
}
