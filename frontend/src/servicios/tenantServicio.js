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

export function obtenerResumenSuperAdmin(query = {}, opciones = {}) {
  return solicitarApi('/api/v1/super-admin/dashboard', {
    ...opciones,
    method: 'GET',
    query,
  });
}

export function listarSolicitudesConcierge(query = {}, opciones = {}) {
  return solicitarApi('/api/v1/super-admin/concierge', {
    ...opciones,
    method: 'GET',
    query,
  });
}

export function actualizarSolicitudConcierge(requestId, payload, opciones = {}) {
  return solicitarApi(
    `/api/v1/super-admin/concierge/${encodeURIComponent(requestId)}/status`,
    {
      ...opciones,
      method: 'PATCH',
      body: payload,
    },
  );
}

export function aprobarSolicitudConcierge(requestId, payload = {}, opciones = {}) {
  return actualizarSolicitudConcierge(requestId, { status: 'approved', ...payload }, opciones);
}

export function rechazarSolicitudConcierge(requestId, payload = {}, opciones = {}) {
  return actualizarSolicitudConcierge(requestId, { status: 'rejected', ...payload }, opciones);
}

export function listarTenantsSuperAdmin(query = {}, opciones = {}) {
  return solicitarApi('/api/v1/super-admin/tenants', {
    ...opciones,
    method: 'GET',
    query,
  });
}

export function aprobarTenant(tenantId, opciones = {}) {
  return solicitarApi(`/api/v1/super-admin/tenants/${encodeURIComponent(tenantId)}/approve`, {
    ...opciones,
    method: 'POST',
  });
}

export function obtenerTenantSuperAdmin(tenantId, opciones = {}) {
  return solicitarApi(`/api/v1/super-admin/tenants/${encodeURIComponent(tenantId)}`, {
    ...opciones,
    method: 'GET',
  });
}

export function suspenderTenant(tenantId, payload = {}, opciones = {}) {
  return solicitarApi(`/api/v1/super-admin/tenants/${encodeURIComponent(tenantId)}/status`, {
    ...opciones,
    method: 'PATCH',
    body: { status: 'suspended', ...payload },
  });
}

export function reactivarTenant(tenantId, opciones = {}) {
  return solicitarApi(
    `/api/v1/super-admin/tenants/${encodeURIComponent(tenantId)}/status`,
    {
      ...opciones,
      method: 'PATCH',
      body: { status: 'active' },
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
    `/api/v1/super-admin/tenants/${encodeURIComponent(tenantId)}/brand/preview`,
    {
      ...opciones,
      method: 'POST',
      body: payload,
    },
  );
}

export function extraerMarcaDesdePdf(tenantId, archivoPdfODato, opciones = {}) {
  const isTextPayload = typeof archivoPdfODato === 'string' || (archivoPdfODato && typeof archivoPdfODato === 'object' && 'pdfText' in archivoPdfODato);
  if (isTextPayload) {
    const body = typeof archivoPdfODato === 'string'
      ? { pdfText: archivoPdfODato, tenantId }
      : { ...archivoPdfODato, tenantId };
    return solicitarApi('/api/v1/ai/brand/extract-pdf', {
      ...opciones,
      method: 'POST',
      body,
    });
  }
  const pdfText = archivoPdfODato?.name
    ? `Libro de marca subido: ${archivoPdfODato.name} (tenant ${tenantId})`
    : `Libro de marca para tenant ${tenantId}`;
  return solicitarApi('/api/v1/ai/brand/extract-pdf', {
    ...opciones,
    method: 'POST',
    body: { pdfText, brandName: String(tenantId || 'SEM') },
  });
}

export function publicarMarcaTenant(tenantId, payload, opciones = {}) {
  return solicitarApi(
    `/api/v1/super-admin/tenants/${encodeURIComponent(tenantId)}/brand`,
    {
      ...opciones,
      method: 'PUT',
      body: payload,
    },
  );
}

export function listarSolicitudesAnimacion(query = {}, opciones = {}) {
  return solicitarApi('/api/v1/super-admin/animation-requests', {
    ...opciones,
    method: 'GET',
    query,
  });
}

export function aprobarSolicitudAnimacion(requestId, payload, opciones = {}) {
  return solicitarApi(
    `/api/v1/super-admin/animation-requests/${encodeURIComponent(requestId)}/publish`,
    {
      ...opciones,
      method: 'POST',
      body: payload,
    },
  );
}

export function rechazarSolicitudAnimacion(requestId, payload, opciones = {}) {
  return solicitarApi(
    `/api/v1/super-admin/animation-requests/${encodeURIComponent(requestId)}/reject`,
    {
      ...opciones,
      method: 'POST',
      body: payload,
    },
  );
}

export function solicitarAnimacionEjercicio(payload, opciones = {}) {
  return solicitarApi('/api/v1/trainer/animation-requests', {
    ...opciones,
    method: 'POST',
    body: payload,
  });
}

export function obtenerTipoCambioPublico(opciones = {}) {
  return solicitarApi('/api/v1/public/exchange-rate', {
    ...opciones,
    method: 'GET',
    reintentarRefresh: false,
  });
}

export function sincronizarEvidenciaCientifica(payload = {}, opciones = {}) {
  return solicitarApi('/api/v1/ai/research/ingest', {
    ...opciones,
    method: 'POST',
    body: {
      topic: payload.topic || 'resistance training biomechanics rehabilitation',
      persist: true,
      ...payload,
    },
  });
}

export function listarEstudiosInvestigacion(query = {}, opciones = {}) {
  return solicitarApi('/api/v1/super-admin/research', {
    ...opciones,
    method: 'GET',
    query,
  });
}

export function actualizarEstudioInvestigacion(studyId, payload = {}, opciones = {}) {
  return solicitarApi(`/api/v1/super-admin/research/${encodeURIComponent(studyId)}`, {
    ...opciones,
    method: 'PATCH',
    body: payload,
  });
}

export function subirFuenteMemoriaAgentica({ file, url, rawText, title, pathologyTags, muscleGroups } = {}, opciones = {}) {
  if (file) {
    const formData = new FormData();
    formData.append('file', file);
    if (title) formData.append('title', title);
    if (pathologyTags) formData.append('pathologyTags', pathologyTags);
    if (muscleGroups) formData.append('muscleGroups', muscleGroups);
    return solicitarApi('/api/v1/super-admin/research/upload', {
      ...opciones,
      method: 'POST',
      body: formData,
    });
  }
  return solicitarApi('/api/v1/super-admin/research/upload', {
    ...opciones,
    method: 'POST',
    body: {
      url: url || undefined,
      rawText: rawText || undefined,
      title: title || undefined,
      pathologyTags: pathologyTags || undefined,
      muscleGroups: muscleGroups || undefined,
    },
  });
}

export function consultarChatMemoriaAgentica({ question, sourceIds } = {}, opciones = {}) {
  return solicitarApi('/api/v1/super-admin/research/chat', {
    ...opciones,
    method: 'POST',
    body: {
      question,
      ...(Array.isArray(sourceIds) && sourceIds.length > 0 ? { sourceIds } : {}),
    },
  });
}

export function listarProspectosIa(query = {}, opciones = {}) {
  return solicitarApi('/api/v1/super-admin/prospects', {
    ...opciones,
    method: 'GET',
    query,
  });
}

export function descubrirProspectosIa(payload = {}, opciones = {}) {
  return solicitarApi('/api/v1/super-admin/prospects/discover', {
    ...opciones,
    method: 'POST',
    body: payload,
  });
}

export function actualizarProspectoIa(prospectId, payload = {}, opciones = {}) {
  return solicitarApi(`/api/v1/super-admin/prospects/${encodeURIComponent(prospectId)}`, {
    ...opciones,
    method: 'PATCH',
    body: payload,
  });
}

export function crearTenantSuperAdmin(payload = {}, opciones = {}) {
  return solicitarApi('/api/v1/super-admin/tenants', {
    ...opciones,
    method: 'POST',
    body: payload,
  });
}

export function reenviarInvitacionTenant(tenantId, opciones = {}) {
  return solicitarApi(`/api/v1/super-admin/tenants/${encodeURIComponent(tenantId)}/resend-invite`, {
    ...opciones,
    method: 'POST',
  });
}

export function archivarTenantSuperAdmin(tenantId, opciones = {}) {
  return solicitarApi(`/api/v1/super-admin/tenants/${encodeURIComponent(tenantId)}`, {
    ...opciones,
    method: 'DELETE',
  });
}

export function listarEjerciciosGlobalesSuperAdmin(query = {}, opciones = {}) {
  return solicitarApi('/api/v1/super-admin/exercises', {
    ...opciones,
    method: 'GET',
    query,
  });
}

export function crearEjercicioGlobalSuperAdmin(payload = {}, opciones = {}) {
  return solicitarApi('/api/v1/super-admin/exercises', {
    ...opciones,
    method: 'POST',
    body: payload,
  });
}

export function actualizarEjercicioGlobalSuperAdmin(exerciseId, payload = {}, opciones = {}) {
  return solicitarApi(`/api/v1/super-admin/exercises/${encodeURIComponent(exerciseId)}`, {
    ...opciones,
    method: 'PATCH',
    body: payload,
  });
}
