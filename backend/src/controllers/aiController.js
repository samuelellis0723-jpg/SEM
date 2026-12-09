const { defaultRoutineService } = require('../services/routineService');

function createAiController(routineService = defaultRoutineService) {
  return {
    async generateRoutine(req, res, next) {
      try {
        const result = await routineService.generateAiRoutine({
          auth: req.auth,
          payload: req.body,
        });
        res.status(201).json({ dato: result });
      } catch (err) {
        next(err);
      }
    },

    async copilotChat(req, res, next) {
      try {
        const result = await routineService.copilotChat({
          auth: req.auth,
          payload: req.body,
        });

        const wantsSse =
          req.body.stream === true ||
          String(req.get('accept') || '').includes('text/event-stream');

        if (wantsSse) {
          res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
          res.setHeader('Cache-Control', 'no-cache, no-transform');
          res.setHeader('X-Accel-Buffering', 'no');
          res.status(200);
          res.write(`event: meta\ndata: ${JSON.stringify({ mode: result.mode, model: result.telemetry?.model })}\n\n`);
          res.write(`event: delta\ndata: ${JSON.stringify({ text: result.reply })}\n\n`);
          res.write(`event: diff_proposal\ndata: ${JSON.stringify(result)}\n\n`);
          res.write(`event: done\ndata: ${JSON.stringify({ ok: true })}\n\n`);
          res.end();
          return;
        }

        res.status(200).json({ dato: result });
      } catch (err) {
        next(err);
      }
    },

    async readaptRoutine(req, res, next) {
      try {
        const result = await routineService.readaptAiRoutine({
          auth: req.auth,
          payload: req.body,
        });
        res.status(201).json({ dato: result });
      } catch (err) {
        next(err);
      }
    },

    async importExcelRoutine(req, res, next) {
      try {
        const result = await routineService.importExcelRoutine({
          auth: req.auth,
          payload: req.body,
        });
        res.status(200).json({ dato: result });
      } catch (err) {
        next(err);
      }
    },

    async extractInBody(req, res, next) {
      try {
        const result = await routineService.extractInBodyAi({
          auth: req.auth,
          payload: req.body,
        });
        res.status(200).json({ dato: result });
      } catch (err) {
        next(err);
      }
    },

    async extractBrandPdf(req, res, next) {
      try {
        const result = await routineService.extractBrandPdfAi({
          auth: req.auth,
          payload: req.body,
        });
        res.status(200).json({ dato: result });
      } catch (err) {
        next(err);
      }
    },
  };
}

module.exports = {
  createAiController,
};
