/**
 * Puente de eventos en tiempo real HTTP → Socket.io.
 *
 * Los controladores/servicios REST (cola FIFO, check-in de recepción, etc.)
 * persisten primero en PostgreSQL y después publican aquí el cambio para que
 * los paneles conectados se actualicen sin recargar.
 *
 * - Si el servidor Socket.io no está montado (tests, scripts, `enableSocket:false`)
 *   todas las funciones son no-op: la API REST nunca falla por culpa del tiempo real.
 * - Privacidad: los eventos operativos viajan SOLO a salas de personal
 *   (`…:staff`, `…:admin`) y a la sala privada del usuario afectado (`user:<id>`).
 *   Un cliente jamás recibe los llamados ni las presencias de otros clientes.
 */

const STAFF_ROLES = Object.freeze([
  'trainer',
  'company_admin',
  'branch_manager',
  'receptionist',
]);

let ioInstance = null;

function setRealtimeServer(io) {
  ioInstance = io || null;
}

function clearRealtimeServer() {
  ioInstance = null;
}

function hasRealtimeServer() {
  return ioInstance !== null;
}

function branchRoom(tenantId, branchId) {
  return `tenant:${tenantId}:branch:${branchId}`;
}

function branchStaffRoom(tenantId, branchId) {
  return `${branchRoom(tenantId, branchId)}:staff`;
}

function tenantAdminRoom(tenantId) {
  return `tenant:${tenantId}:admin`;
}

function userRoom(userId) {
  return `user:${userId}`;
}

/**
 * Devuelve las salas a las que debe unirse un socket según su identidad.
 * Los clientes y el kiosco NO se unen a salas de personal.
 */
function resolveSocketRooms(auth = {}) {
  const rooms = [];
  if (auth.userId) {
    rooms.push(userRoom(auth.userId));
  }
  if (auth.tenantId && auth.branchId) {
    rooms.push(branchRoom(auth.tenantId, auth.branchId));
  }
  const isStaff = auth.scope !== 'kiosk:reception' && STAFF_ROLES.includes(auth.role);
  if (isStaff && auth.tenantId) {
    if (auth.branchId) {
      rooms.push(branchStaffRoom(auth.tenantId, auth.branchId));
    }
    if (auth.role === 'company_admin') {
      rooms.push(tenantAdminRoom(auth.tenantId));
    }
  }
  return rooms;
}

function emitToRooms(rooms, event, payload) {
  if (!ioInstance || !Array.isArray(rooms) || rooms.length === 0) {
    return false;
  }
  try {
    let target = ioInstance;
    for (const room of rooms) {
      target = target.to(room);
    }
    target.emit(event, payload);
    return true;
  } catch {
    // El tiempo real es un canal de mejora progresiva: jamás rompe la petición REST.
    return false;
  }
}

/**
 * Publica un cambio en la cola FIFO de llamados al entrenador.
 * @param {{ tenantId: string, branchId: string|null, action: string, call: object, clientUserId?: string|null }} params
 */
function publishQueueUpdate({ tenantId, branchId, action, call, clientUserId = null }) {
  if (!tenantId) return false;
  const rooms = [];
  if (branchId) rooms.push(branchStaffRoom(tenantId, branchId));
  rooms.push(tenantAdminRoom(tenantId));
  if (clientUserId) rooms.push(userRoom(clientUserId));
  return emitToRooms(rooms, 'queue:updated', { action, call });
}

/**
 * Publica un cambio de presencia en sala (check-in / check-out).
 * @param {{ tenantId: string, branchId: string|null, action: string, presence: object }} params
 */
function publishFloorUpdate({ tenantId, branchId, action, presence }) {
  if (!tenantId) return false;
  const rooms = [];
  if (branchId) rooms.push(branchStaffRoom(tenantId, branchId));
  rooms.push(tenantAdminRoom(tenantId));
  return emitToRooms(rooms, 'floor:updated', { action, presence });
}

function publishAbsenceNotice({ tenantId, branchId, absence }) {
  if (!tenantId) return false;
  const rooms = [tenantAdminRoom(tenantId)];
  if (branchId) rooms.push(branchStaffRoom(tenantId, branchId));
  return emitToRooms(rooms, 'client:absence_notice', { absence });
}

/**
 * Publica cambios del Buzón de máquinas (nuevo reporte, +1 o cambio de estado).
 * @param {{ tenantId: string, branchId: string|null, action: string, report: object }} params
 */
function publishMachineReportUpdate({ tenantId, branchId, action, report }) {
  if (!tenantId) return false;
  const rooms = [tenantAdminRoom(tenantId)];
  if (branchId) rooms.push(branchStaffRoom(tenantId, branchId));
  return emitToRooms(rooms, 'machines:updated', { action, report });
}

/**
 * Publica eventos/promociones publicados por la empresa.
 * Los clientes están suscritos a la sala de su sede, por lo que reciben el aviso
 * sin recargar (los eventos de "todas las sedes" llegan a la sala de administración).
 * @param {{ tenantId: string, branchId: string|null, action: string, event: object }} params
 */
function publishEventUpdate({ tenantId, branchId, action, event }) {
  if (!tenantId) return false;
  const rooms = [tenantAdminRoom(tenantId)];
  if (branchId) rooms.push(branchRoom(tenantId, branchId));
  return emitToRooms(rooms, 'events:updated', { action, event });
}

module.exports = {
  STAFF_ROLES,
  setRealtimeServer,
  clearRealtimeServer,
  hasRealtimeServer,
  branchRoom,
  branchStaffRoom,
  tenantAdminRoom,
  userRoom,
  resolveSocketRooms,
  emitToRooms,
  publishQueueUpdate,
  publishFloorUpdate,
  publishAbsenceNotice,
  publishMachineReportUpdate,
  publishEventUpdate,
};
