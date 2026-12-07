const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { Server } = require('socket.io');

const { env } = require('../config/env');
const {
  JWT_ALGORITHM,
  KIOSK_SCOPE,
  getAccessSecret,
  isKioskJtiRevoked,
} = require('../middlewares/auth');
const {
  branchStaffRoom,
  clearRealtimeServer,
  resolveSocketRooms,
  setRealtimeServer,
  tenantAdminRoom,
  userRoom,
} = require('./broadcaster');

const ACCESS_COOKIE_NAME = 'sem_access';

const VALID_MICRO_STAMPS = new Set([
  'technique_mastered',
  'posture_corrected',
  'persisting_discomfort',
]);

function createInMemoryRealtimeState() {
  const queueCalls = new Map();
  const trainerShifts = new Map();
  const conversations = new Map();
  const messages = [];

  return {
    queueCalls,
    trainerShifts,
    conversations,
    messages,

    registerConversation({ conversationId, tenantId, participantUserIds = [] }) {
      conversations.set(conversationId, {
        tenantId,
        participantIds: new Set(participantUserIds),
      });
    },

    async isConversationParticipant({ tenantId, userId, conversationId }) {
      const conv = conversations.get(conversationId);
      if (!conv || conv.tenantId !== tenantId) {
        return false;
      }
      return conv.participantIds.has(userId);
    },

    async enqueueCall({ tenantId, branchId, clientProfileId, clientName, activeExerciseName, machineZone }) {
      const call = {
        id: crypto.randomUUID(),
        tenantId,
        branchId,
        clientProfileId,
        clientName: clientName || 'Cliente',
        activeExerciseName: activeExerciseName || null,
        machineZone: machineZone || null,
        status: 'waiting',
        claimedByTrainerId: null,
        resolvedByTrainerId: null,
        microStamp: null,
        createdAt: new Date().toISOString(),
      };
      queueCalls.set(call.id, call);
      return call;
    },

    async claimCallAtomic({ callId, tenantId, branchId, trainerUserId }) {
      const call = queueCalls.get(callId);
      if (!call || call.tenantId !== tenantId) {
        return { ok: false, code: 'NO_ENCONTRADO', message: 'Llamado no encontrado.' };
      }
      if (branchId && call.branchId !== branchId) {
        return { ok: false, code: 'SIN_PERMISO', message: 'El llamado pertenece a otra sede.' };
      }
      if (call.status !== 'waiting') {
        return {
          ok: false,
          code: 'CONFLICTO_ESTADO',
          message: 'Este llamado ya fue tomado por otro entrenador o finalizado.',
          claimedByTrainerId: call.claimedByTrainerId,
        };
      }
      call.status = 'claimed';
      call.claimedByTrainerId = trainerUserId;
      call.claimedAt = new Date().toISOString();
      return { ok: true, call };
    },

    async releaseCall({ callId, tenantId, branchId, trainerUserId, targetTrainerId }) {
      const call = queueCalls.get(callId);
      if (!call || call.tenantId !== tenantId) {
        return { ok: false, code: 'NO_ENCONTRADO', message: 'Llamado no encontrado.' };
      }
      if (branchId && call.branchId !== branchId) {
        return { ok: false, code: 'SIN_PERMISO', message: 'El llamado pertenece a otra sede.' };
      }
      if (call.status !== 'claimed' || call.claimedByTrainerId !== trainerUserId) {
        return { ok: false, code: 'CONFLICTO_ESTADO', message: 'Solo quien tomó el llamado puede liberarlo.' };
      }
      if (targetTrainerId) {
        call.claimedByTrainerId = targetTrainerId;
      } else {
        call.status = 'waiting';
        call.claimedByTrainerId = null;
      }
      return { ok: true, call };
    },

    async completeCall({ callId, tenantId, branchId, trainerUserId, microStamp }) {
      const call = queueCalls.get(callId);
      if (!call || call.tenantId !== tenantId) {
        return { ok: false, code: 'NO_ENCONTRADO', message: 'Llamado no encontrado.' };
      }
      if (branchId && call.branchId !== branchId) {
        return { ok: false, code: 'SIN_PERMISO', message: 'El llamado pertenece a otra sede.' };
      }
      if (call.status === 'done' || call.status === 'cancelled') {
        return { ok: false, code: 'CONFLICTO_ESTADO', message: 'El llamado ya estaba cerrado.' };
      }
      call.status = 'done';
      call.resolvedByTrainerId = trainerUserId;
      call.resolvedAt = new Date().toISOString();
      call.microStamp = microStamp && VALID_MICRO_STAMPS.has(microStamp) ? microStamp : null;
      return { ok: true, call };
    },

    async updateTrainerShift({ tenantId, branchId, trainerUserId, shiftStatus }) {
      const key = `${tenantId}:${trainerUserId}`;
      const record = {
        tenantId,
        branchId,
        trainerUserId,
        shiftStatus,
        updatedAt: new Date().toISOString(),
      };
      trainerShifts.set(key, record);
      return record;
    },

    async recordChatMessage({
      tenantId,
      branchId,
      conversationId,
      roomId,
      senderUserId,
      messageType,
      bodyText,
      audioStoragePath,
      handoffCallId,
    }) {
      // Lista blanca estricta: jamás permite adjuntar notas privadas ni fotos antes/después en traspasos.
      const msg = {
        id: crypto.randomUUID(),
        tenantId,
        branchId,
        conversationId: conversationId || null,
        roomId: roomId || (conversationId ? `conversation:${conversationId}` : null),
        senderUserId,
        messageType: ['text', 'voice_note', 'call_handoff'].includes(messageType) ? messageType : 'text',
        bodyText: bodyText || null,
        audioStoragePath: messageType === 'voice_note' ? audioStoragePath || null : null,
        handoffCallId: messageType === 'call_handoff' ? handoffCallId || null : null,
        createdAt: new Date().toISOString(),
      };
      messages.push(msg);
      return msg;
    },
  };
}

function isValidChatAudioPath(audioStoragePath, { tenantId, userId, conversationId }) {
  if (typeof audioStoragePath !== 'string') {
    return false;
  }
  const cleaned = audioStoragePath.trim();
  if (
    cleaned.length === 0 ||
    cleaned.startsWith('/') ||
    cleaned.includes('..') ||
    cleaned.includes('\\') ||
    /^[a-z]+:\/\//i.test(cleaned)
  ) {
    return false;
  }

  const allowedPrefixes = [
    `${tenantId}/${userId}/`,
    `${tenantId}/chat/${userId}/`,
    `${tenantId}/${conversationId}/${userId}/`,
  ];
  return allowedPrefixes.some((prefix) => cleaned.startsWith(prefix));
}


/**
 * Parser mínimo de la cabecera `Cookie` (sin dependencias): el navegador envía la
 * cookie httpOnly `sem_access` en el handshake de Socket.io cuando el cliente usa
 * `withCredentials: true`, y JavaScript nunca necesita leer el token.
 */
function parseCookieHeader(header) {
  const cookies = {};
  if (typeof header !== 'string' || header.length === 0) {
    return cookies;
  }
  for (const part of header.split(';')) {
    const separator = part.indexOf('=');
    if (separator < 0) continue;
    const name = part.slice(0, separator).trim();
    if (!name) continue;
    let value = part.slice(separator + 1).trim();
    if (value.length >= 2 && value.startsWith('"') && value.endsWith('"')) {
      value = value.slice(1, -1);
    }
    try {
      cookies[name] = decodeURIComponent(value);
    } catch {
      cookies[name] = value;
    }
  }
  return cookies;
}

/**
 * Extrae el JWT de acceso del handshake: `auth.token` explícito, cabecera
 * `Authorization: Bearer` o cookie httpOnly `sem_access` (sesión web/PWA).
 */
function extractSocketToken(handshake = {}) {
  const explicit = handshake.auth?.token;
  if (typeof explicit === 'string' && explicit.trim().length > 0) {
    return explicit.trim();
  }
  const header = handshake.headers?.authorization;
  if (typeof header === 'string' && header.startsWith('Bearer ')) {
    const bearer = header.slice(7).trim();
    if (bearer.length > 0) return bearer;
  }
  const cookies = parseCookieHeader(handshake.headers?.cookie);
  const fromCookie = cookies[ACCESS_COOKIE_NAME];
  return typeof fromCookie === 'string' && fromCookie.length > 0 ? fromCookie : null;
}

function attachSocketServer(
  httpServer,
  { config = env, state = createInMemoryRealtimeState(), authorizeConversation = null } = {}
) {
  const io = new Server(httpServer, {
    cors: {
      origin: config.FRONTEND_ORIGINS || ['http://localhost:5173'],
      credentials: true,
    },
  });

  setRealtimeServer(io);
  const originalClose = io.close.bind(io);
  io.close = (...args) => {
    clearRealtimeServer(io);
    return originalClose(...args);
  };

  // Handshake autenticado obligatoriamente mediante JWT (algoritmo HS256).
  // El token llega por `auth.token`, `Authorization: Bearer` o la cookie httpOnly `sem_access`.
  io.use((socket, next) => {
    const authToken = extractSocketToken(socket.handshake);

    if (!authToken) {
      return next(new Error('NO_AUTENTICADO'));
    }

    try {
      const decoded = jwt.verify(authToken, getAccessSecret(config), {
        algorithms: [JWT_ALGORITHM],
      });

      if (decoded.scope === KIOSK_SCOPE && isKioskJtiRevoked(decoded.jti)) {
        return next(new Error('SESION_REVOCADA'));
      }

      socket.data.auth = {
        userId: decoded.sub,
        tenantId: decoded.activeTenantId || decoded.tenantId || null,
        branchId: decoded.activeBranchId || decoded.branchId || null,
        clientProfileId: decoded.clientProfileId || null,
        role: decoded.role || null,
        scope: decoded.scope || 'user',
        jti: decoded.jti || null,
      };
      return next();
    } catch {
      return next(new Error('TOKEN_INVALIDO'));
    }
  });

  async function checkConversationMembership(auth, conversationId) {
    if (typeof authorizeConversation === 'function') {
      return Boolean(await authorizeConversation({ auth, conversationId }));
    }
    if (typeof state.isConversationParticipant === 'function') {
      return Boolean(
        await state.isConversationParticipant({
          tenantId: auth.tenantId,
          userId: auth.userId,
          conversationId,
        })
      );
    }
    return false;
  }

  io.on('connection', (socket) => {
    const auth = socket.data.auth;
    for (const room of resolveSocketRooms(auth)) {
      socket.join(room);
    }

    // Los eventos operativos de la cola viajan solo al personal de la sede (y a administración),
    // jamás a todos los sockets de la sede: un cliente no debe ver los llamados de otros clientes.
    const emitQueueUpdate = (payload, { clientUserId = null } = {}) => {
      let target = io.to(branchStaffRoom(auth.tenantId, auth.branchId)).to(tenantAdminRoom(auth.tenantId));
      if (clientUserId) {
        target = target.to(userRoom(clientUserId));
      }
      target.emit('queue:updated', payload);
    };
    const branchRoom = () => `tenant:${auth.tenantId}:branch:${auth.branchId}`;

    socket.on('queue:call_trainer', async (payload = {}, ack) => {
      try {
        if (!auth.tenantId || !auth.branchId || !auth.userId) {
          if (typeof ack === 'function') {
            ack({ ok: false, code: 'SIN_PERMISO', message: 'Sesión sin tenant o sucursal activa.' });
          }
          return;
        }
        const call = await state.enqueueCall({
          tenantId: auth.tenantId,
          branchId: auth.branchId,
          clientProfileId: auth.clientProfileId || auth.userId,
          clientName: payload.clientName,
          activeExerciseName: payload.activeExerciseName,
          machineZone: payload.machineZone,
        });
        emitQueueUpdate({ action: 'enqueued', call }, { clientUserId: auth.userId });
        if (typeof ack === 'function') ack({ ok: true, call });
      } catch (err) {
        if (typeof ack === 'function') ack({ ok: false, message: err.message });
      }
    });

    socket.on('queue:claim', async (payload = {}, ack) => {
      if (auth.role !== 'trainer' || !auth.branchId) {
        if (typeof ack === 'function') ack({ ok: false, code: 'SIN_PERMISO' });
        return;
      }
      const res = await state.claimCallAtomic({
        callId: payload.callId,
        tenantId: auth.tenantId,
        branchId: auth.branchId,
        trainerUserId: auth.userId,
      });
      if (res.ok) {
        emitQueueUpdate({ action: 'claimed', call: res.call });
      }
      if (typeof ack === 'function') ack(res);
    });

    socket.on('queue:release', async (payload = {}, ack) => {
      if (auth.role !== 'trainer' || !auth.branchId) {
        if (typeof ack === 'function') ack({ ok: false, code: 'SIN_PERMISO' });
        return;
      }
      const res = await state.releaseCall({
        callId: payload.callId,
        tenantId: auth.tenantId,
        branchId: auth.branchId,
        trainerUserId: auth.userId,
        targetTrainerId: payload.targetTrainerId || null,
      });
      if (res.ok) {
        emitQueueUpdate({ action: 'released', call: res.call });
      }
      if (typeof ack === 'function') ack(res);
    });

    socket.on('queue:complete', async (payload = {}, ack) => {
      if (auth.role !== 'trainer' || !auth.branchId) {
        if (typeof ack === 'function') ack({ ok: false, code: 'SIN_PERMISO' });
        return;
      }
      const res = await state.completeCall({
        callId: payload.callId,
        tenantId: auth.tenantId,
        branchId: auth.branchId,
        trainerUserId: auth.userId,
        microStamp: payload.microStamp || null,
      });
      if (res.ok) {
        emitQueueUpdate({ action: 'completed', call: res.call });
      }
      if (typeof ack === 'function') ack(res);
    });

    socket.on('presence:trainer_shift', async (payload = {}, ack) => {
      if (auth.role !== 'trainer') {
        if (typeof ack === 'function') ack({ ok: false, code: 'SIN_PERMISO' });
        return;
      }
      const shift = await state.updateTrainerShift({
        tenantId: auth.tenantId,
        branchId: auth.branchId,
        trainerUserId: auth.userId,
        shiftStatus: payload.shiftStatus || 'on_duty',
      });
      io.to(branchRoom()).emit('presence:updated', shift);
      if (typeof ack === 'function') ack({ ok: true, shift });
    });

    socket.on('chat:join', async (payload = {}, ack) => {
      if (auth.scope === KIOSK_SCOPE) {
        if (typeof ack === 'function') {
          ack({ ok: false, code: 'SIN_PERMISO', message: 'El Modo Recepción no puede acceder al chat.' });
        }
        return;
      }
      const conversationId =
        typeof payload.conversationId === 'string' ? payload.conversationId.trim() : '';
      if (!conversationId) {
        if (typeof ack === 'function') {
          ack({ ok: false, code: 'VALIDACION_FALLIDA', message: 'conversationId es obligatorio.' });
        }
        return;
      }
      const allowed = await checkConversationMembership(auth, conversationId);
      if (!allowed) {
        if (typeof ack === 'function') {
          ack({ ok: false, code: 'SIN_PERMISO', message: 'No eres participante de esta conversación.' });
        }
        return;
      }
      const conversationRoom = `conversation:${conversationId}`;
      socket.join(conversationRoom);
      if (typeof ack === 'function') ack({ ok: true, room: conversationRoom });
    });

    socket.on('chat:send', async (payload = {}, ack) => {
      if (auth.scope === KIOSK_SCOPE) {
        if (typeof ack === 'function') {
          ack({
            ok: false,
            code: 'SIN_PERMISO',
            message: 'El Modo Recepción (kiosk:reception) no puede enviar mensajes de chat.',
          });
        }
        return;
      }

      const conversationId =
        typeof payload.conversationId === 'string' ? payload.conversationId.trim() : '';
      if (!conversationId) {
        if (typeof ack === 'function') {
          ack({ ok: false, code: 'VALIDACION_FALLIDA', message: 'conversationId es obligatorio.' });
        }
        return;
      }

      const isParticipant = await checkConversationMembership(auth, conversationId);
      if (!isParticipant) {
        if (typeof ack === 'function') {
          ack({
            ok: false,
            code: 'SIN_PERMISO',
            message: 'No eres participante autorizado de esta conversación.',
          });
        }
        return;
      }

      if (payload.audioStoragePath !== undefined && payload.audioStoragePath !== null && payload.audioStoragePath !== '') {
        const validAudio = isValidChatAudioPath(payload.audioStoragePath, {
          tenantId: auth.tenantId,
          userId: auth.userId,
          conversationId,
        });
        if (!validAudio) {
          if (typeof ack === 'function') {
            ack({
              ok: false,
              code: 'SIN_PERMISO',
              message: 'La ruta de audio no pertenece al tenant o usuario autorizado.',
            });
          }
          return;
        }
      }

      const conversationRoom = `conversation:${conversationId}`;
      const msg = await state.recordChatMessage({
        tenantId: auth.tenantId,
        branchId: auth.branchId,
        conversationId,
        roomId: conversationRoom,
        senderUserId: auth.userId,
        messageType: payload.messageType || 'text',
        bodyText: payload.bodyText,
        audioStoragePath: payload.audioStoragePath,
        handoffCallId: payload.handoffCallId,
      });
      io.to(conversationRoom).emit('chat:message', msg);
      if (typeof ack === 'function') ack({ ok: true, message: msg });
    });
  });

  return { io, state };
}

module.exports = {
  VALID_MICRO_STAMPS,
  isValidChatAudioPath,
  createInMemoryRealtimeState,
  attachSocketServer,
};
