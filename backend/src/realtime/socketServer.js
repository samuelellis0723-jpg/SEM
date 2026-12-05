const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { Server } = require('socket.io');

const { env } = require('../config/env');
const { JWT_ALGORITHM, getAccessSecret } = require('../middlewares/auth');

const VALID_MICRO_STAMPS = new Set([
  'technique_mastered',
  'posture_corrected',
  'persisting_discomfort',
]);

function createInMemoryRealtimeState() {
  const queueCalls = new Map();
  const trainerShifts = new Map();
  const messages = [];

  return {
    queueCalls,
    trainerShifts,
    messages,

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

    async claimCallAtomic({ callId, tenantId, trainerUserId }) {
      const call = queueCalls.get(callId);
      if (!call || call.tenantId !== tenantId) {
        return { ok: false, code: 'NO_ENCONTRADO', message: 'Llamado no encontrado.' };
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

    async releaseCall({ callId, tenantId, trainerUserId, targetTrainerId }) {
      const call = queueCalls.get(callId);
      if (!call || call.tenantId !== tenantId) {
        return { ok: false, code: 'NO_ENCONTRADO', message: 'Llamado no encontrado.' };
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

    async completeCall({ callId, tenantId, trainerUserId, microStamp }) {
      const call = queueCalls.get(callId);
      if (!call || call.tenantId !== tenantId) {
        return { ok: false, code: 'NO_ENCONTRADO', message: 'Llamado no encontrado.' };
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

    async recordChatMessage({ tenantId, branchId, roomId, senderUserId, messageType, bodyText, audioStoragePath, handoffCallId }) {
      // Lista blanca estricta: jamás permite adjuntar notas privadas ni fotos antes/después en traspasos.
      const msg = {
        id: crypto.randomUUID(),
        tenantId,
        branchId,
        roomId,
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

function attachSocketServer(httpServer, { config = env, state = createInMemoryRealtimeState() } = {}) {
  const io = new Server(httpServer, {
    cors: {
      origin: config.FRONTEND_ORIGINS || ['http://localhost:5173'],
      credentials: true,
    },
  });

  // Handshake autenticado obligatoriamente mediante JWT (algoritmo HS256).
  io.use((socket, next) => {
    const authToken =
      socket.handshake?.auth?.token ||
      (typeof socket.handshake?.headers?.authorization === 'string' &&
      socket.handshake.headers.authorization.startsWith('Bearer ')
        ? socket.handshake.headers.authorization.slice(7).trim()
        : null);

    if (!authToken) {
      return next(new Error('NO_AUTENTICADO'));
    }

    try {
      const decoded = jwt.verify(authToken, getAccessSecret(config), {
        algorithms: [JWT_ALGORITHM],
      });
      socket.data.auth = {
        userId: decoded.sub,
        tenantId: decoded.activeTenantId || decoded.tenantId || null,
        branchId: decoded.activeBranchId || decoded.branchId || null,
        role: decoded.role || null,
        scope: decoded.scope || 'user',
      };
      return next();
    } catch {
      return next(new Error('TOKEN_INVALIDO'));
    }
  });

  io.on('connection', (socket) => {
    const auth = socket.data.auth;
    if (auth.tenantId && auth.branchId) {
      socket.join(`tenant:${auth.tenantId}:branch:${auth.branchId}`);
    }
    if (auth.userId) {
      socket.join(`user:${auth.userId}`);
    }

    const branchRoom = () => `tenant:${auth.tenantId}:branch:${auth.branchId}`;

    socket.on('queue:call_trainer', async (payload = {}, ack) => {
      try {
        const call = await state.enqueueCall({
          tenantId: auth.tenantId,
          branchId: payload.branchId || auth.branchId,
          clientProfileId: payload.clientProfileId || auth.userId,
          clientName: payload.clientName,
          activeExerciseName: payload.activeExerciseName,
          machineZone: payload.machineZone,
        });
        io.to(branchRoom()).emit('queue:updated', { action: 'enqueued', call });
        if (typeof ack === 'function') ack({ ok: true, call });
      } catch (err) {
        if (typeof ack === 'function') ack({ ok: false, message: err.message });
      }
    });

    socket.on('queue:claim', async (payload = {}, ack) => {
      if (auth.role !== 'trainer') {
        if (typeof ack === 'function') ack({ ok: false, code: 'SIN_PERMISO' });
        return;
      }
      const res = await state.claimCallAtomic({
        callId: payload.callId,
        tenantId: auth.tenantId,
        trainerUserId: auth.userId,
      });
      if (res.ok) {
        io.to(branchRoom()).emit('queue:updated', { action: 'claimed', call: res.call });
      }
      if (typeof ack === 'function') ack(res);
    });

    socket.on('queue:release', async (payload = {}, ack) => {
      if (auth.role !== 'trainer') {
        if (typeof ack === 'function') ack({ ok: false, code: 'SIN_PERMISO' });
        return;
      }
      const res = await state.releaseCall({
        callId: payload.callId,
        tenantId: auth.tenantId,
        trainerUserId: auth.userId,
        targetTrainerId: payload.targetTrainerId || null,
      });
      if (res.ok) {
        io.to(branchRoom()).emit('queue:updated', { action: 'released', call: res.call });
      }
      if (typeof ack === 'function') ack(res);
    });

    socket.on('queue:complete', async (payload = {}, ack) => {
      if (auth.role !== 'trainer') {
        if (typeof ack === 'function') ack({ ok: false, code: 'SIN_PERMISO' });
        return;
      }
      const res = await state.completeCall({
        callId: payload.callId,
        tenantId: auth.tenantId,
        trainerUserId: auth.userId,
        microStamp: payload.microStamp || null,
      });
      if (res.ok) {
        io.to(branchRoom()).emit('queue:updated', { action: 'completed', call: res.call });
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

    socket.on('chat:send', async (payload = {}, ack) => {
      const msg = await state.recordChatMessage({
        tenantId: auth.tenantId,
        branchId: auth.branchId,
        roomId: payload.roomId || branchRoom(),
        senderUserId: auth.userId,
        messageType: payload.messageType || 'text',
        bodyText: payload.bodyText,
        audioStoragePath: payload.audioStoragePath,
        handoffCallId: payload.handoffCallId,
      });
      io.to(branchRoom()).emit('chat:message', msg);
      if (typeof ack === 'function') ack({ ok: true, message: msg });
    });
  });

  return { io, state };
}

module.exports = {
  VALID_MICRO_STAMPS,
  createInMemoryRealtimeState,
  attachSocketServer,
};
