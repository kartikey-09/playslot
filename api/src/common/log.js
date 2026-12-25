const writer = (level, stream) => (message, context) =>
  stream.write(`${JSON.stringify({ level, pid: process.pid, timestamp: Date.now(), message, context })}\n`);

/** One JSON object per line. `message` is text or an object, `context` names the part of the app. */
export const jsonLogger = {
  log: writer('log', process.stdout),
  warn: writer('warn', process.stdout),
  error: writer('error', process.stderr),
};

const nothing = () => {};
export const silentLogger = { log: nothing, warn: nothing, error: nothing };
