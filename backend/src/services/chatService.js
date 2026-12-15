const { withTenantTransaction } = require('../db/pool');
const { getTenantDbContext } = require('../middlewares/auth');
const { ErrorAplicacion, ERROR_CODES } = require('../utils/errors');

const { createPgChatRepository } = require('../models/chatModel');

function createChatService({ repo = createPgChatRepository() } = {}) {
  async function listRooms({ auth }) {
    const items = await repo.listUserRooms(getTenantDbContext(auth));
    return { items };
  }

  async function listMessages({ auth, roomId }) {
    const ctx = getTenantDbContext(auth);
    const allowed = await repo.isParticipant(ctx, roomId);
    if (!allowed) {
      throw new ErrorAplicacion({
        statusCode: 403,
        codigo: ERROR_CODES.SIN_PERMISO,
        mensaje: 'No eres participante de esta conversación.',
      });
    }
    const items = await repo.listRoomMessages(ctx, roomId);
    return { items };
  }

  async function sendMessage({ auth, roomId, bodyText, text, message, messageType = 'text', audioStoragePath, audioDurationSec }) {
    const ctx = getTenantDbContext(auth);
    const allowed = await repo.isParticipant(ctx, roomId);
    if (!allowed) {
      throw new ErrorAplicacion({
        statusCode: 403,
        codigo: ERROR_CODES.SIN_PERMISO,
        mensaje: 'No eres participante de esta conversación.',
      });
    }
    const content = String(bodyText ?? text ?? message ?? '').trim();
    if (messageType === 'text' && !content) {
      throw new ErrorAplicacion({
        statusCode: 422,
        codigo: ERROR_CODES.VALIDACION_FALLIDA,
        mensaje: 'El mensaje de texto no puede estar vacío.',
      });
    }
    return repo.insertMessage(ctx, {
      roomId,
      messageType,
      bodyText: content || null,
      audioStoragePath: audioStoragePath || null,
      audioDurationSec: audioDurationSec ?? null,
    });
  }

  return {
    listRooms,
    listMessages,
    sendMessage,
  };
}

const defaultChatService = createChatService();

module.exports = {
  createPgChatRepository,
  createChatService,
  defaultChatService,
};
