import { solicitarApi } from './apiCliente.js';

export function iniciarSesion({ identifier, password }, opciones = {}) {
  return solicitarApi('/api/v1/auth/login', {
    ...opciones,
    method: 'POST',
    body: { identifier, password },
    reintentarRefresh: false,
  });
}

export function cerrarSesion({ allDevices = false } = {}, opciones = {}) {
  return solicitarApi('/api/v1/auth/logout', {
    ...opciones,
    method: 'POST',
    body: { allDevices },
    reintentarRefresh: false,
  });
}

export function obtenerSesionActual(opciones = {}) {
  return solicitarApi('/api/v1/auth/me', {
    ...opciones,
    method: 'GET',
  });
}

export function cambiarEntorno({ tenantId, branchId }, opciones = {}) {
  return solicitarApi('/api/v1/auth/switch-workspace', {
    ...opciones,
    method: 'POST',
    body: { tenantId, branchId },
  });
}

export function consultarInvitacion(token, opciones = {}) {
  return solicitarApi(`/api/v1/auth/invitations/${encodeURIComponent(token)}`, {
    ...opciones,
    method: 'GET',
    reintentarRefresh: false,
  });
}

export function activarInvitacion(token, payload, opciones = {}) {
  return solicitarApi(`/api/v1/auth/invitations/${encodeURIComponent(token)}/activate`, {
    ...opciones,
    method: 'POST',
    body: payload,
    reintentarRefresh: false,
  });
}

export function actualizarPreferencias(payload, opciones = {}) {
  return solicitarApi('/api/v1/auth/me/preferences', {
    ...opciones,
    method: 'PATCH',
    body: payload,
  });
}

export function desbloquearPinRecepcion({ branchId, pin }, opciones = {}) {
  return solicitarApi('/api/v1/auth/kiosk/unlock', {
    ...opciones,
    method: 'POST',
    body: { branchId, pin },
    reintentarRefresh: false,
  });
}

export function bloquearPinRecepcion(opciones = {}) {
  return solicitarApi('/api/v1/auth/kiosk/lock', {
    ...opciones,
    method: 'POST',
  });
}

export function solicitarRecuperacionContrasena(email, opciones = {}) {
  return solicitarApi('/api/v1/auth/forgot-password', {
    ...opciones,
    method: 'POST',
    body: { email },
    reintentarRefresh: false,
  });
}

export function restablecerContrasena({ token, newPassword }, opciones = {}) {
  return solicitarApi('/api/v1/auth/reset-password', {
    ...opciones,
    method: 'POST',
    body: { token, newPassword },
    reintentarRefresh: false,
  });
}

export function eliminarCuentaPropia({ password, reason }, opciones = {}) {
  return solicitarApi('/api/v1/auth/account/delete', {
    ...opciones,
    method: 'POST',
    body: { password, reason: reason || undefined },
    reintentarRefresh: false,
  });
}
