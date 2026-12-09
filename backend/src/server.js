const http = require('http');

const { app } = require('./app');
const { env } = require('./config/env');
const { closePool } = require('./db/pool');
const { attachSocketServer } = require('./realtime/socketServer');

function formatProcessErrorLog(event, error) {
  return JSON.stringify({
    event,
    service: 'sem-backend',
    name: error instanceof Error ? error.name : 'UnknownError',
    message: error instanceof Error ? error.message : String(error),
  });
}

function startServer(port = env.PORT, { enableSocket = true } = {}) {
  const server = http.createServer(app);
  const realtime = enableSocket ? attachSocketServer(server, { config: env }) : null;
  let shuttingDown = false;

  server.listen(port, () => {
    console.info(
      JSON.stringify({
        event: 'server_started',
        service: 'sem-backend',
        port,
        nodeEnv: env.NODE_ENV,
        mockAiMode: env.MOCK_AI_MODE,
        socketEnabled: Boolean(realtime),
      })
    );
  });

  const shutdown = (signal, exitCode = 0) => {
    if (shuttingDown) return;
    shuttingDown = true;

    console.info(JSON.stringify({ event: 'server_shutdown', signal, exitCode }));

    const forceExitTimer = setTimeout(() => {
      process.exit(exitCode);
    }, 5000);
    if (typeof forceExitTimer.unref === 'function') {
      forceExitTimer.unref();
    }

    if (realtime && realtime.io) {
      realtime.io.close();
    }

    server.close(async (err) => {
      try {
        await closePool();
      } catch {
        // Ignorar error de cierre de pool durante apagado
      }
      if (err) {
        console.error(formatProcessErrorLog('server_close_error', err));
        process.exit(1);
      }
      process.exit(exitCode);
    });
  };

  process.on('SIGTERM', () => shutdown('SIGTERM', 0));
  process.on('SIGINT', () => shutdown('SIGINT', 0));
  process.on('unhandledRejection', (reason) => {
    console.error(formatProcessErrorLog('unhandled_rejection', reason));
    shutdown('unhandledRejection', 1);
  });
  process.on('uncaughtException', (err) => {
    console.error(formatProcessErrorLog('uncaught_exception', err));
    shutdown('uncaughtException', 1);
  });

  return server;
}

if (require.main === module) {
  startServer();
}

module.exports = {
  startServer,
  formatProcessErrorLog,
};
