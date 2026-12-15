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
  return solicitarApi('/api/v1/company/staff/reassign-portfolio', {
    ...opciones,
    method: 'POST',
    body: payload,
  });
}

export function previsualizarImportacionMiembros(datos, branchId, opciones = {}) {
  const body = { ...datos };
  if (branchId) body.branchId = branchId;
  return solicitarApi('/api/v1/company/members/import/preview', {
    ...opciones,
    method: 'POST',
    body,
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

export function asignarEntrenadorMiembro(memberId, trainerId, opciones = {}) {
  return solicitarApi(`/api/v1/company/members/${encodeURIComponent(memberId)}/trainer`, {
    ...opciones,
    method: 'PATCH',
    body: { trainerId: trainerId || null },
  });
}

export function actualizarMiembro(memberId, payload, opciones = {}) {
  return solicitarApi(`/api/v1/company/members/${encodeURIComponent(memberId)}`, {
    ...opciones,
    method: 'PATCH',
    body: payload,
  });
}

export function eliminarMiembro(memberId, opciones = {}) {
  return solicitarApi(`/api/v1/company/members/${encodeURIComponent(memberId)}`, {
    ...opciones,
    method: 'DELETE',
  });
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

export function registrarPagoManual(payload, opciones = {}) {
  return solicitarApi('/api/v1/company/payments', {
    ...opciones,
    method: 'POST',
    body: payload,
  });
}

export function anularPagoManual(paymentId, payload = {}, opciones = {}) {
  return solicitarApi(`/api/v1/company/payments/${encodeURIComponent(paymentId)}/void`, {
    ...opciones,
    method: 'PATCH',
    body: payload,
  });
}

export function registrarCheckInRecepcion(payload, opciones = {}) {
  return solicitarApi('/api/v1/reception/check-in', {
    ...opciones,
    method: 'POST',
    body: payload,
  });
}

export function escanearQrEntrada({ qrToken, branchId }, opciones = {}) {
  const body = { method: 'qr_hmac', qrToken };
  if (branchId) body.branchId = branchId;
  return registrarCheckInRecepcion(body, opciones);
}

export function registrarEntradaCedula({ cedula, branchId }, opciones = {}) {
  const body = { method: 'national_id', nationalId: cedula };
  if (branchId) body.branchId = branchId;
  return registrarCheckInRecepcion(body, opciones);
}

export function registrarEntradaEscanerEntrenador(
  { clientProfileId, nationalId, branchId },
  opciones = {},
) {
  const body = { method: 'trainer_scanner' };
  if (clientProfileId) body.clientProfileId = clientProfileId;
  if (nationalId) body.nationalId = nationalId;
  if (branchId) body.branchId = branchId;
  return registrarCheckInRecepcion(body, opciones);
}

export function autorizarPasePorHoy(clientProfileId, payload = {}, opciones = {}) {
  return solicitarApi('/api/v1/reception/day-pass', {
    ...opciones,
    method: 'POST',
    body: { clientProfileId, ...payload },
  });
}

export function registrarPagoManualRecepcion(payload, opciones = {}) {
  return solicitarApi('/api/v1/reception/manual-payment', {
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
  return solicitarApi('/api/v1/company/machines/reports', { ...opciones, method: 'GET', query });
}

export function actualizarEstadoReporteMaquina(reportId, payload, opciones = {}) {
  return solicitarApi(`/api/v1/company/machines/reports/${encodeURIComponent(reportId)}/status`, {
    ...opciones,
    method: 'PATCH',
    body: payload,
  });
}

export function listarFeedbackEmpresa(query = {}, opciones = {}) {
  return solicitarApi('/api/v1/company/inbox/anonymous', {
    ...opciones,
    method: 'GET',
    query,
  });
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
