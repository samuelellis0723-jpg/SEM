const http = require('http');

const { app } = require('./app');
const { env } = require('./config/env');
const { closePool } = require('./db/pool');
const { attachSocketServer } = require('./realtime/socketServer');
const {
  runPresenceTtlCleanupJob,
  runAbsenceDay21AlertJob,
  runCycleEndingAlertJob,
  runGraceMembershipReminderJob,
  runScientificEvidenceSyncJob,
} = require('./jobs/cronJobs');

function formatProcessErrorLog(event, error) {
  return JSON.stringify({
    event,
    service: 'sem-backend',
    name: error instanceof Error ? error.name : 'UnknownError',
    message: error instanceof Error ? error.message : String(error),
  });
}

function startNativeScheduler() {
  if (env.IS_TEST) return () => {};

  const presenceTimer = setInterval(() => {
    runPresenceTtlCleanupJob().catch((err) =>
      console.error(formatProcessErrorLog('cron_presence_error', err))
    );
  }, 30 * 60 * 1000); // Cada 30 min

  const dailyTimer = setInterval(() => {
    runAbsenceDay21AlertJob().catch(() => {});
    runCycleEndingAlertJob().catch(() => {});
    runGraceMembershipReminderJob().catch(() => {});
  }, 24 * 60 * 60 * 1000); // Cada 24 h

  const weeklyResearchTimer = setInterval(() => {
    runScientificEvidenceSyncJob().catch(() => {});
  }, 7 * 24 * 60 * 60 * 1000); // Cada 7 días

  [presenceTimer, dailyTimer, weeklyResearchTimer].forEach((t) => {
    if (typeof t.unref === 'function') t.unref();
  });

  return () => {
    clearInterval(presenceTimer);
    clearInterval(dailyTimer);
    clearInterval(weeklyResearchTimer);
  };
}

function startServer(port = env.PORT, { enableSocket = true } = {}) {
  const server = http.createServer(app);
  const realtime = enableSocket ? attachSocketServer(server, { config: env }) : null;
  const stopScheduler = startNativeScheduler();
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

    if (typeof stopScheduler === 'function') {
      stopScheduler();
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
