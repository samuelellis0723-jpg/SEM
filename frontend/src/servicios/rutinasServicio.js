import { solicitarApi } from './apiCliente.js';

// === CLIENTE (PWA) ===

export function obtenerInicioCliente(opciones = {}) {
  return solicitarApi('/api/v1/client/home', { ...opciones, method: 'GET' });
}

export function obtenerEntrenoHoyCliente(query = {}, opciones = {}) {
  return solicitarApi('/api/v1/client/workouts/today', { ...opciones, method: 'GET', query });
}

export function iniciarSesionEntrenoCliente(payload, opciones = {}) {
  return solicitarApi('/api/v1/client/workouts/sessions/start', {
    ...opciones,
    method: 'POST',
    body: payload,
  });
}

export function reordenarEjerciciosSesionCliente(sessionId, orderedItemIds, opciones = {}) {
  return solicitarApi(`/api/v1/client/workouts/sessions/${encodeURIComponent(sessionId)}/order`, {
    ...opciones,
    method: 'PATCH',
    body: { orderedItemIds },
  });
}

export function actualizarEjercicioActivoCliente(sessionId, payload, opciones = {}) {
  return solicitarApi(
    `/api/v1/client/workouts/sessions/${encodeURIComponent(sessionId)}/active-exercise`,
    {
      ...opciones,
      method: 'PATCH',
      body: payload,
    },
  );
}

export function registrarSeriesCliente(sessionId, logs, opciones = {}) {
  return solicitarApi(`/api/v1/client/workouts/sessions/${encodeURIComponent(sessionId)}/sets`, {
    ...opciones,
    method: 'POST',
    body: { logs },
  });
}

export function finalizarSesionCliente(sessionId, payload, opciones = {}) {
  return solicitarApi(`/api/v1/client/workouts/sessions/${encodeURIComponent(sessionId)}/finish`, {
    ...opciones,
    method: 'POST',
    body: payload,
  });
}

export function llamarEntrenadorCliente(payload, opciones = {}) {
  return solicitarApi('/api/v1/client/trainer-calls', {
    ...opciones,
    method: 'POST',
    body: payload,
  });
}

export function obtenerLlamadoActivoCliente(opciones = {}) {
  return solicitarApi('/api/v1/client/trainer-calls/active', { ...opciones, method: 'GET' });
}

export function cancelarLlamadoCliente(callId, opciones = {}) {
  return solicitarApi(`/api/v1/client/trainer-calls/${encodeURIComponent(callId)}`, {
    ...opciones,
    method: 'DELETE',
  });
}

export function obtenerQrEntradaCliente(opciones = {}) {
  return solicitarApi('/api/v1/client/qr/entry', { ...opciones, method: 'GET' });
}

export function listarEventosCliente(query = {}, opciones = {}) {
  return solicitarApi('/api/v1/client/events', { ...opciones, method: 'GET', query });
}

export function reservarCupoEventoCliente(eventId, reserved = true, opciones = {}) {
  return solicitarApi(`/api/v1/client/events/${encodeURIComponent(eventId)}/rsvp`, {
    ...opciones,
    method: 'POST',
    body: { reserved: Boolean(reserved) },
  });
}

export function obtenerProgresoCliente(opciones = {}) {
  return solicitarApi('/api/v1/client/progress', { ...opciones, method: 'GET' });
}

export function reportarAusenciaCliente(payload, opciones = {}) {
  return solicitarApi('/api/v1/client/absences', { ...opciones, method: 'POST', body: payload });
}

export function actualizarConsentimientoPortabilidad(consent, opciones = {}) {
  return solicitarApi('/api/v1/client/portability-consent', {
    ...opciones,
    method: 'PATCH',
    body: { consent: Boolean(consent) },
  });
}

export function sincronizarSesionOfflineCliente(payload, opciones = {}) {
  return solicitarApi('/api/v1/client/sessions/sync', {
    ...opciones,
    method: 'POST',
    body: payload,
  });
}

export function reportarMaquinaCliente(payload = {}, opciones = {}) {
  const {
    machineKey,
    machineName,
    machineId,
    description,
    issueDescription,
    relatedExerciseIds,
    branchId,
  } = payload;
  const body = {
    machineKey: String(machineKey || machineId || 'general').trim().toLowerCase(),
    machineName: machineName || 'Reporte general de máquina',
    description: description ?? issueDescription ?? '',
  };
  if (branchId && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(branchId))) {
    body.branchId = branchId;
  }
  if (Array.isArray(relatedExerciseIds) && relatedExerciseIds.length > 0) {
    body.relatedExerciseIds = relatedExerciseIds;
  }
  return solicitarApi('/api/v1/company/machines/reports', {
    ...opciones,
    method: 'POST',
    body,
  });
}

export function enviarFeedbackEmpresaCliente(payload = {}, opciones = {}) {
  const { category = 'service_comment', isAnonymous = false, subject, message } = payload;
  return solicitarApi('/api/v1/company/inbox', {
    ...opciones,
    method: 'POST',
    body: {
      category,
      isAnonymous,
      subject: subject || undefined,
      message,
    },
  });
}

// === ENTRENADOR (MODO ESTUDIO + MODO PISO) ===

export function obtenerPisoEnVivoEntrenador(query = {}, opciones = {}) {
  return solicitarApi('/api/v1/trainer/floor/live', { ...opciones, method: 'GET', query });
}

export function listarColaFifoEntrenador(query = {}, opciones = {}) {
  return solicitarApi('/api/v1/trainer/queue', { ...opciones, method: 'GET', query });
}

export function tomarLlamadoFifo(callId, opciones = {}) {
  return solicitarApi(`/api/v1/trainer/queue/${encodeURIComponent(callId)}/claim`, {
    ...opciones,
    method: 'POST',
  });
}

export function liberarLlamadoFifo(callId, payload = {}, opciones = {}) {
  return solicitarApi(`/api/v1/trainer/queue/${encodeURIComponent(callId)}/release`, {
    ...opciones,
    method: 'POST',
    body: payload,
  });
}

export function completarLlamadoFifo(callId, payload = {}, opciones = {}) {
  return solicitarApi(`/api/v1/trainer/queue/${encodeURIComponent(callId)}/complete`, {
    ...opciones,
    method: 'POST',
    body: payload,
  });
}

export function registrarSelloLlamadoFifo(callId, biomechanicalStamp, opciones = {}) {
  return solicitarApi(`/api/v1/trainer/queue/${encodeURIComponent(callId)}/stamp`, {
    ...opciones,
    method: 'POST',
    body: { biomechanicalStamp },
  });
}

export function listarClientesEntrenador(query = {}, opciones = {}) {
  return solicitarApi('/api/v1/trainer/clients', { ...opciones, method: 'GET', query });
}

export function crearClienteEntrenador(payload, opciones = {}) {
  return solicitarApi('/api/v1/trainer/clients', {
    ...opciones,
    method: 'POST',
    body: payload,
  });
}

export function actualizarClienteEntrenador(clientId, payload, opciones = {}) {
  return solicitarApi(`/api/v1/trainer/clients/${encodeURIComponent(clientId)}`, {
    ...opciones,
    method: 'PATCH',
    body: payload,
  });
}

export function eliminarClienteEntrenador(clientId, opciones = {}) {
  return solicitarApi(`/api/v1/trainer/clients/${encodeURIComponent(clientId)}`, {
    ...opciones,
    method: 'DELETE',
  });
}

export function obtenerFichaClienteEntrenador(clientId, opciones = {}) {
  return solicitarApi(`/api/v1/trainer/clients/${encodeURIComponent(clientId)}/profile`, {
    ...opciones,
    method: 'GET',
  });
}

export function listarNotasPrivadasCliente(clientId, opciones = {}) {
  return solicitarApi(`/api/v1/trainer/clients/${encodeURIComponent(clientId)}/private-notes`, {
    ...opciones,
    method: 'GET',
  });
}

export function crearNotaPrivadaCliente(clientId, content, opciones = {}) {
  const { inputMethod = 'text', ...restOpciones } = opciones || {};
  return solicitarApi(`/api/v1/trainer/clients/${encodeURIComponent(clientId)}/private-notes`, {
    ...restOpciones,
    method: 'POST',
    body: {
      content,
      noteText: content,
      inputMethod,
    },
  });
}

export function guardarTestsFisicosCliente(clientId, payload, opciones = {}) {
  return solicitarApi(`/api/v1/trainer/clients/${encodeURIComponent(clientId)}/physical-tests`, {
    ...opciones,
    method: 'POST',
    body: payload,
  });
}

export function guardarAntropometriaCliente(clientId, payload, opciones = {}) {
  return solicitarApi(`/api/v1/trainer/clients/${encodeURIComponent(clientId)}/anthropometry`, {
    ...opciones,
    method: 'POST',
    body: payload,
  });
}

export function listarInBodyCliente(clientId, opciones = {}) {
  return solicitarApi(`/api/v1/trainer/clients/${encodeURIComponent(clientId)}/inbody`, {
    ...opciones,
    method: 'GET',
  });
}

export function registrarInBodyCliente(clientId, payload, opciones = {}) {
  return solicitarApi(`/api/v1/trainer/clients/${encodeURIComponent(clientId)}/inbody`, {
    ...opciones,
    method: 'POST',
    body: payload,
  });
}

export function buscarEjerciciosCatalogo(query = {}, opciones = {}) {
  return solicitarApi('/api/v1/exercises', { ...opciones, method: 'GET', query });
}

export function crearEjercicioPrivadoEntrenador(payload, opciones = {}) {
  const body = {
    ...payload,
    primaryMuscleGroup: payload?.primaryMuscleGroup || payload?.primaryMuscle || 'General',
    movementPattern: payload?.movementPattern || 'isolation',
    equipmentType: payload?.equipmentType || 'bodyweight',
  };
  return solicitarApi('/api/v1/trainer/exercises/private', {
    ...opciones,
    method: 'POST',
    body,
  });
}

export function crearMesocicloEntrenador(payload, opciones = {}) {
  return solicitarApi('/api/v1/trainer/mesocycles', {
    ...opciones,
    method: 'POST',
    body: payload,
  });
}

export function obtenerMesocicloDetalle(mesocycleId, opciones = {}) {
  return solicitarApi(`/api/v1/trainer/mesocycles/${encodeURIComponent(mesocycleId)}`, {
    ...opciones,
    method: 'GET',
  });
}

export function crearDiaEnSemana(mesocycleId, weekId, payload, opciones = {}) {
  return solicitarApi(
    `/api/v1/trainer/mesocycles/${encodeURIComponent(mesocycleId)}/weeks/${encodeURIComponent(weekId)}/days`,
    {
      ...opciones,
      method: 'POST',
      body: payload,
    },
  );
}

export function actualizarDiaMesociclo(mesocycleId, dayId, payload, opciones = {}) {
  return solicitarApi(
    `/api/v1/trainer/mesocycles/${encodeURIComponent(mesocycleId)}/days/${encodeURIComponent(dayId)}`,
    {
      ...opciones,
      method: 'PATCH',
      body: payload,
    },
  );
}

export function aprobarMesociclo(mesocycleId, payload = {}, opciones = {}) {
  return solicitarApi(`/api/v1/trainer/mesocycles/${encodeURIComponent(mesocycleId)}/approve`, {
    ...opciones,
    method: 'POST',
    body: payload,
  });
}

export function descartarMesociclo(mesocycleId, payload = {}, opciones = {}) {
  return solicitarApi(`/api/v1/trainer/mesocycles/${encodeURIComponent(mesocycleId)}/discard`, {
    ...opciones,
    method: 'POST',
    body: payload,
  });
}

export function consultarCopilotoIa(mesocycleId, payload, opciones = {}) {
  return solicitarApi('/api/v1/ai/copilot/chat', {
    ...opciones,
    method: 'POST',
    body: { ...payload, mesocycleId },
  });
}

export function generarRutinaInicialIa(payload, opciones = {}) {
  return solicitarApi('/api/v1/ai/routines/generate', {
    ...opciones,
    method: 'POST',
    body: payload,
  });
}

export function generarReadaptacionIa(payload, opciones = {}) {
  return solicitarApi('/api/v1/ai/routines/readapt', {
    ...opciones,
    method: 'POST',
    body: { triggeredByTrainerClick: true, ...payload },
  });
}

export function importarRutinaExcelIa(payload, opciones = {}) {
  return solicitarApi('/api/v1/ai/routines/import-excel', {
    ...opciones,
    method: 'POST',
    body: payload,
  });
}

export function extraerInBodyIa(payload, opciones = {}) {
  return solicitarApi('/api/v1/ai/inbody/extract', {
    ...opciones,
    method: 'POST',
    body: typeof payload === 'string' ? { rawText: payload } : payload,
  });
}

export function consultarRagBiomecanico(payload, opciones = {}) {
  return solicitarApi('/api/v1/ai/rag/biomechanics', {
    ...opciones,
    method: 'POST',
    body: payload,
  });
}

export function obtenerResumenRetencionIa(payload = {}, opciones = {}) {
  return solicitarApi('/api/v1/ai/analytics/retention-brief', {
    ...opciones,
    method: 'POST',
    body: payload,
  });
}

export function listarBandejaIaEntrenador(query = {}, opciones = {}) {
  return solicitarApi('/api/v1/trainer/inbox', { ...opciones, method: 'GET', query });
}

export function listarCitasEntrenador(query = {}, opciones = {}) {
  return solicitarApi('/api/v1/trainer/appointments', { ...opciones, method: 'GET', query });
}

export function crearCitaEntrenador(payload, opciones = {}) {
  return solicitarApi('/api/v1/trainer/appointments', {
    ...opciones,
    method: 'POST',
    body: payload,
  });
}

export function listarSalasChat(opciones = {}) {
  return solicitarApi('/api/v1/chat/rooms', { ...opciones, method: 'GET' });
}

export function listarMensajesChat(roomId, opciones = {}) {
  return solicitarApi(`/api/v1/chat/rooms/${encodeURIComponent(roomId)}/messages`, {
    ...opciones,
    method: 'GET',
  });
}

export function enviarMensajeChat(roomId, payload, opciones = {}) {
  return solicitarApi(`/api/v1/chat/rooms/${encodeURIComponent(roomId)}/messages`, {
    ...opciones,
    method: 'POST',
    body: payload,
  });
}

/**
 * Pagos de entrenador independiente — 100 % manual SIN IA.
 */
export function registrarPagoClienteIndependiente(clientId, payload, opciones = {}) {
  return solicitarApi(`/api/v1/trainer/clients/${encodeURIComponent(clientId)}/payments`, {
    ...opciones,
    method: 'POST',
    body: payload,
  });
}
