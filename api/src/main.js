import { createApp } from './app.js';
import { jsonLogger as logger } from './common/log.js';
import { loadConfig } from './config.js';
import { prepareDatabase } from './startup/prepare-database.js';

/** Below the 10 seconds that Docker waits before it kills the process. */
const SHUTDOWN_LIMIT_MS = 5_000;
const SIGNALS = ['SIGTERM', 'SIGINT', 'SIGHUP', 'SIGQUIT'];

function stopOnSignal(app) {
  let stopping = false;
  const stop = async (signal) => {
    if (stopping) return;
    stopping = true;
    // A stuck request or database can keep the server or the pool open.
    setTimeout(() => {
      logger.error('Shutdown took too long, stopping now', 'main');
      process.exit(1);
    }, SHUTDOWN_LIMIT_MS).unref();
    await app.close();
    // Without our handlers the signal ends the process, so its exit status names the signal.
    process.removeAllListeners(signal);
    process.kill(process.pid, signal);
  };
  for (const signal of SIGNALS) process.on(signal, () => void stop(signal).catch(fail));
}

function fail(error) {
  logger.error(error.message, 'main');
  process.exit(1);
}

try {
  const config = loadConfig(process.env);
  await prepareDatabase(config, logger);
  const app = await createApp(config, logger);
  stopOnSignal(app);
  await app.listen(config.port);
  logger.log(`Listening on port ${config.port}`, 'main');
} catch (error) {
  fail(error);
}
