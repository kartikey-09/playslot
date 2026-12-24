import { ConsoleLogger } from '@nestjs/common';
import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { prepareDatabase } from './startup/prepare-database.js';

/** Below the 10 seconds that Docker waits before it kills the process. */
const SHUTDOWN_LIMIT_MS = 5_000;

const logger = new ConsoleLogger({ json: true });

/** Nest closes the server and the pool. This ends the process when a stuck request or database keeps them open. */
function limitShutdown() {
  setTimeout(() => {
    logger.error('Shutdown took too long, stopping now', 'main');
    process.exit(1);
  }, SHUTDOWN_LIMIT_MS).unref();
}

try {
  const config = loadConfig(process.env);
  await prepareDatabase(config, logger);
  const app = await createApp(config, logger);
  // `once`: Nest sends the signal again when it has finished, and then it must end the process.
  process.once('SIGTERM', limitShutdown);
  process.once('SIGINT', limitShutdown);
  await app.listen(config.port);
  logger.log(`Listening on port ${config.port}`, 'main');
} catch (error) {
  logger.error((error as Error).message, 'main');
  process.exit(1);
}
