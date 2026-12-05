const http = require('http');

const { app } = require('./app');
const { env } = require('./config/env');
const { attachSocketServer } = require('./realtime/socketServer');

function startServer(port = env.PORT, { enableSocket = true } = {}) {
  const server = http.createServer(app);
  const realtime = enableSocket ? attachSocketServer(server, { config: env }) : null;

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

  const shutdown = (signal) => {
    console.info(JSON.stringify({ event: 'server_shutdown', signal }));
    if (realtime && realtime.io) {
      realtime.io.close();
    }
    server.close((err) => {
      if (err) {
        console.error('Error al cerrar el servidor HTTP:', err);
        process.exit(1);
      }
      process.exit(0);
    });
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));

  return server;
}

if (require.main === module) {
  startServer();
}

module.exports = {
  startServer,
};
