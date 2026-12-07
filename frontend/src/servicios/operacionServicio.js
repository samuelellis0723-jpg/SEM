import { solicitarApi } from './apiCliente.js';

export function listarSedes(opciones = {}) {
  return solicitarApi('/api/v1/company/branches', { ...opciones, method: 'GET' });
}

export function listarSedesEmpresa(opciones = {}) {
  return listarSedes(opciones);
}

export function crearSede(payload, opciones = {}) {
  return solicitarApi('/api/v1/company/branches', { ...opciones, method: 'POST', body: payload });
}

export function actualizarSede(branchId, payload, opciones = {}) {
  return solicitarApi(`/api/v1/company/branches/${encodeURIComponent(branchId)}`, {
    ...opciones,
    method: 'PATCH',
    body: payload,
  });
}

export function configurarPinRecepcion(branchId, pin, opciones = {}) {
  return solicitarApi(`/api/v1/company/branches/${encodeURIComponent(branchId)}/reception-pin`, {
    ...opciones,
    method: 'PUT',
    body: { pin },
  });
}

export function listarPersonal(query = {}, opciones = {}) {
  return solicitarApi('/api/v1/company/staff', { ...opciones, method: 'GET', query });
}

export function listarPersonalEmpresa(opciones = {}) {
  return solicitarApi('/api/v1/company/staff', { ...opciones, method: 'GET' });
}

export function crearPersonal(payload, opciones = {}) {
  return solicitarApi('/api/v1/company/staff', { ...opciones, method: 'POST', body: payload });
}

export function reasignarCartera(payload, opciones = {}) {
  return solicitarApi('/api/v1/company/portfolios/reassign', {
    ...opciones,
    method: 'POST',
    body: payload,
  });
}

export function previsualizarImportacionMiembros(archivo, branchId, opciones = {}) {
  const formData = new FormData();
  formData.append('file', archivo);
  if (branchId) {
    formData.append('branchId', branchId);
  }
  return solicitarApi('/api/v1/company/members/import/preview', {
    ...opciones,
    method: 'POST',
    body: formData,
  });
}

export function confirmarImportacionMiembros(payload, opciones = {}) {
  return solicitarApi('/api/v1/company/members/import/commit', {
    ...opciones,
    method: 'POST',
    body: payload,
  });
}

export function listarMiembros(query = {}, opciones = {}) {
  return solicitarApi('/api/v1/company/members', { ...opciones, method: 'GET', query });
}

export function listarMiembrosEmpresa(query = {}, opciones = {}) {
  return solicitarApi('/api/v1/company/members', { ...opciones, method: 'GET', query });
}

export function crearMiembro(payload, opciones = {}) {
  return solicitarApi('/api/v1/company/members', { ...opciones, method: 'POST', body: payload });
}

export function registrarMiembroEmpresa(payload, opciones = {}) {
  return solicitarApi('/api/v1/company/members', { ...opciones, method: 'POST', body: payload });
}

export function actualizarDiasGracia(payload, opciones = {}) {
  return solicitarApi('/api/v1/company/settings/grace-days', {
    ...opciones,
    method: 'PATCH',
    body: payload,
  });
}

/**
 * Control de pagos 100 % manual (SIN IA).
 */
export function listarPagos(query = {}, opciones = {}) {
  return solicitarApi('/api/v1/company/payments', { ...opciones, method: 'GET', query });
}

export function registrarPagoManual(memberId, payload, opciones = {}) {
  return solicitarApi(`/api/v1/company/members/${encodeURIComponent(memberId)}/payments`, {
    ...opciones,
    method: 'POST',
    body: payload,
  });
}

export function escanearQrEntrada({ qrToken, branchId }, opciones = {}) {
  return solicitarApi('/api/v1/reception/access/scan-qr', {
    ...opciones,
    method: 'POST',
    body: { qrToken, branchId },
  });
}

export function registrarEntradaCedula({ cedula, branchId }, opciones = {}) {
  return solicitarApi('/api/v1/reception/access/check-in-cedula', {
    ...opciones,
    method: 'POST',
    body: { cedula, branchId },
  });
}

export function autorizarPasePorHoy(memberId, payload, opciones = {}) {
  return solicitarApi(`/api/v1/reception/members/${encodeURIComponent(memberId)}/day-pass`, {
    ...opciones,
    method: 'POST',
    body: payload,
  });
}

export function registrarSalidaRecepcion(presenceSessionId, opciones = {}) {
  return solicitarApi('/api/v1/reception/access/check-out', {
    ...opciones,
    method: 'POST',
    body: { presenceSessionId },
  });
}

export function obtenerAnaliticaSaturacion(query = {}, opciones = {}) {
  return solicitarApi('/api/v1/company/analytics/saturation', {
    ...opciones,
    method: 'GET',
    query,
  });
}

export function obtenerAnaliticaRetencion(query = {}, opciones = {}) {
  return solicitarApi('/api/v1/company/analytics/retention', {
    ...opciones,
    method: 'GET',
    query,
  });
}

export function listarMaquinas(query = {}, opciones = {}) {
  return solicitarApi('/api/v1/company/machines', { ...opciones, method: 'GET', query });
}

export function listarReportesMaquinas(query = {}, opciones = {}) {
  return solicitarApi('/api/v1/company/machine-reports', { ...opciones, method: 'GET', query });
}

export function actualizarEstadoReporteMaquina(reportId, payload, opciones = {}) {
  return solicitarApi(`/api/v1/company/machine-reports/${encodeURIComponent(reportId)}/status`, {
    ...opciones,
    method: 'PATCH',
    body: payload,
  });
}

export function listarFeedbackEmpresa(query = {}, opciones = {}) {
  return solicitarApi('/api/v1/company/feedback', { ...opciones, method: 'GET', query });
}

export function actualizarEstadoFeedback(feedbackId, payload, opciones = {}) {
  return solicitarApi(`/api/v1/company/feedback/${encodeURIComponent(feedbackId)}/status`, {
    ...opciones,
    method: 'PATCH',
    body: payload,
  });
}

export function listarEventosEmpresa(query = {}, opciones = {}) {
  return solicitarApi('/api/v1/company/events', { ...opciones, method: 'GET', query });
}

export function crearEventoEmpresa(payload, opciones = {}) {
  return solicitarApi('/api/v1/company/events', { ...opciones, method: 'POST', body: payload });
}

export function eliminarEventoEmpresa(eventId, opciones = {}) {
  return solicitarApi(`/api/v1/company/events/${encodeURIComponent(eventId)}`, {
    ...opciones,
    method: 'DELETE',
  });
}
