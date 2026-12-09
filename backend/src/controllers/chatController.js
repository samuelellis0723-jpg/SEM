const { defaultChatService } = require('../services/chatService');

function createChatController(chatService = defaultChatService) {
  return {
    async listRooms(req, res, next) {
      try {
        const result = await chatService.listRooms({ auth: req.auth });
        res.status(200).json({ dato: result });
      } catch (err) {
        next(err);
      }
    },

    async listMessages(req, res, next) {
      try {
        const result = await chatService.listMessages({
          auth: req.auth,
          roomId: req.params.roomId,
        });
        res.status(200).json({ dato: result });
      } catch (err) {
        next(err);
      }
    },

    async sendMessage(req, res, next) {
      try {
        const result = await chatService.sendMessage({
          auth: req.auth,
          roomId: req.params.roomId,
          bodyText: req.body.bodyText ?? req.body.text ?? req.body.message,
          messageType: req.body.messageType || 'text',
          audioStoragePath: req.body.audioStoragePath,
          audioDurationSec: req.body.audioDurationSec,
        });
        res.status(201).json({ dato: result });
      } catch (err) {
        next(err);
      }
    },
  };
}

module.exports = {
  createChatController,
};
