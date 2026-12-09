const { withTenantTransaction } = require('../db/pool');
const { getTenantDbContext } = require('../middlewares/auth');
const { ErrorAplicacion, ERROR_CODES } = require('../utils/errors');

function createPgChatRepository() {
  return {
    async listUserRooms(ctx) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows } = await client.query(
          `SELECT c.id, c.tenant_id, c.conversation_type, c.title, c.created_at, c.updated_at,
                  (SELECT m.body_text
                     FROM public.chat_messages m
                    WHERE m.conversation_id = c.id AND m.deleted_at IS NULL
                    ORDER BY m.created_at DESC
                    LIMIT 1) AS last_message,
                  (SELECT m.created_at
                     FROM public.chat_messages m
                    WHERE m.conversation_id = c.id AND m.deleted_at IS NULL
                    ORDER BY m.created_at DESC
                    LIMIT 1) AS last_message_at
             FROM public.chat_conversations c
             JOIN public.chat_participants p ON p.conversation_id = c.id
            WHERE c.tenant_id = $1
              AND p.user_id = $2
            ORDER BY COALESCE(last_message_at, c.updated_at) DESC
            LIMIT 50`,
          [ctx.tenantId, ctx.userId]
        );
        return rows;
      });
    },

    async isParticipant(ctx, roomId) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows } = await client.query(
          `SELECT 1
             FROM public.chat_participants p
             JOIN public.chat_conversations c ON c.id = p.conversation_id
            WHERE p.conversation_id = $1
              AND p.user_id = $2
              AND c.tenant_id = $3
            LIMIT 1`,
          [roomId, ctx.userId, ctx.tenantId]
        );
        return rows.length > 0;
      });
    },

    async listRoomMessages(ctx, roomId, limit = 100) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows } = await client.query(
          `SELECT m.id, m.conversation_id, m.sender_user_id, m.message_type,
                  m.body_text, m.audio_storage_path, m.audio_duration_sec, m.created_at,
                  u.full_name AS sender_name
             FROM public.chat_messages m
             LEFT JOIN public.users u ON u.id = m.sender_user_id
            WHERE m.conversation_id = $1
              AND m.tenant_id = $2
              AND m.deleted_at IS NULL
            ORDER BY m.created_at ASC
            LIMIT $3`,
          [roomId, ctx.tenantId, limit]
        );
        return rows;
      });
    },

    async insertMessage(ctx, { roomId, messageType = 'text', bodyText, audioStoragePath = null, audioDurationSec = null }) {
      return withTenantTransaction(ctx, async (client) => {
        const { rows } = await client.query(
          `INSERT INTO public.chat_messages
             (tenant_id, conversation_id, sender_user_id, message_type, body_text, audio_storage_path, audio_duration_sec)
           VALUES ($1, $2, $3, $4, $5, $6, $7)
           RETURNING id, tenant_id, conversation_id, sender_user_id, message_type,
                     body_text, audio_storage_path, audio_duration_sec, created_at`,
          [ctx.tenantId, roomId, ctx.userId, messageType, bodyText || null, audioStoragePath, audioDurationSec]
        );
        await client.query(
          `UPDATE public.chat_conversations SET updated_at = now() WHERE id = $1`,
          [roomId]
        );
        return rows[0];
      });
    },
  };
}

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
