const { Router } = require('express');
const { z } = require('zod');

const { validate } = require('../middlewares/validate');
const { authenticate, requireRoles } = require('../middlewares/auth');
const { createChatController } = require('../controllers/chatController');

const uuidLike = z
  .string()
  .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, 'UUID inválido');

const roomIdParamSchema = z.object({ roomId: uuidLike });

const sendMessageBodySchema = z.object({
  bodyText: z.string().trim().max(4000).optional(),
  text: z.string().trim().max(4000).optional(),
  message: z.string().trim().max(4000).optional(),
  messageType: z.enum(['text', 'audio']).optional().default('text'),
  audioStoragePath: z.string().trim().max(500).optional().nullable(),
  audioDurationSec: z.coerce.number().int().min(1).max(600).optional().nullable(),
});

function createChatRouter({ chatService } = {}) {
  const router = Router();
  const controller = createChatController(chatService);

  router.use(authenticate, requireRoles('trainer', 'client', 'company_admin', 'branch_manager'));

  router.get('/rooms', controller.listRooms);
  router.get('/rooms/:roomId/messages', validate({ params: roomIdParamSchema }), controller.listMessages);
  router.post(
    '/rooms/:roomId/messages',
    validate({ params: roomIdParamSchema, body: sendMessageBodySchema }),
    controller.sendMessage
  );

  return router;
}

module.exports = {
  createChatRouter,
};
