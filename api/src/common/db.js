import pg from 'pg';
import { ApiError } from './errors.js';

const MAX_ATTEMPTS = 3;

/** `query` answers the rows. `transaction` hands out an object with the same `query`, bound to one connection. */
export function createDb(config, logger) {
  const pool = new pg.Pool({
    connectionString: config.databaseUrl,
    max: 10,
    connectionTimeoutMillis: 5_000,
    statement_timeout: 10_000,
    // Also covers a server that no longer answers, which cannot apply its own timeout.
    query_timeout: config.queryTimeoutMs,
    idle_in_transaction_session_timeout: 10_000,
  });
  // Without a listener, a dropped idle connection would stop the process.
  pool.on('error', (error) => logger.error({ message: error.message }, 'db'));

  return {
    query: async (sql, values = []) => (await pool.query(sql, values)).rows,

    /** Runs `work` in a transaction. The whole transaction runs again after a deadlock or a clash of generated codes. */
    async transaction(work) {
      for (let attempt = 1; ; attempt++) {
        try {
          return await runOnce(pool, work);
        } catch (error) {
          if (attempt === MAX_ATTEMPTS || !isRetryable(error)) throw error;
        }
      }
    },

    close: () => pool.end(),
  };
}

async function runOnce(pool, work) {
  const client = await pool.connect();
  let broken;
  // The pool listens only while a connection is idle. Unheard, a connection lost here would stop the process.
  const onError = (error) => (broken = error);
  client.on('error', onError);
  try {
    await client.query('BEGIN');
    const result = await work({ query: async (sql, values) => (await client.query(sql, values)).rows });
    await client.query('COMMIT');
    return result;
  } catch (error) {
    if (error instanceof ApiError || error instanceof pg.DatabaseError) {
      await client.query('ROLLBACK').catch(onError);
    } else {
      // The connection may be stuck. Closing it rolls back too, without waiting for an answer.
      onError(error);
    }
    throw error;
  } finally {
    client.off('error', onError);
    client.release(broken);
  }
}

const isRetryable = (error) =>
  isPgError(error, '40P01') || isPgError(error, '40001') || isPgError(error, '23505', 'reservations_code_key');

export const isPgError = (error, code, constraint) =>
  error instanceof pg.DatabaseError &&
  error.code === code &&
  (constraint === undefined || error.constraint === constraint);

export const containsPattern = (text) => `%${text.replace(/[\\%_]/g, '\\$&')}%`;
