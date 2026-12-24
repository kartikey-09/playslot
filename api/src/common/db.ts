import { Inject, Injectable, Logger, type OnApplicationShutdown } from '@nestjs/common';
import pg from 'pg';
import type { Config } from '../config.js';
import { ApiError } from './errors.js';

export const CONFIG = Symbol('config');

export type Row = pg.QueryResultRow;
/** The pool, or the one connection of a transaction. */
export type Queryable = { query<T extends Row>(sql: string, values?: unknown[]): Promise<T[]> };

const MAX_ATTEMPTS = 3;

@Injectable()
export class Db implements Queryable, OnApplicationShutdown {
  private readonly pool: pg.Pool;

  constructor(@Inject(CONFIG) config: Config) {
    this.pool = new pg.Pool({
      connectionString: config.databaseUrl,
      max: 10,
      connectionTimeoutMillis: 5_000,
      statement_timeout: 10_000,
      // Also covers a server that no longer answers, which cannot apply its own timeout.
      query_timeout: config.queryTimeoutMs,
      idle_in_transaction_session_timeout: 10_000,
    });
    // Without a listener, a dropped idle connection would stop the process.
    this.pool.on('error', (error) => new Logger('db').error({ message: error.message }));
  }

  async query<T extends Row>(sql: string, values: unknown[] = []): Promise<T[]> {
    return (await this.pool.query<T>(sql, values)).rows;
  }

  /** Runs `work` in a transaction. The whole transaction runs again after a deadlock or a clash of generated codes. */
  async transaction<T>(work: (tx: Queryable) => Promise<T>): Promise<T> {
    for (let attempt = 1; ; attempt++) {
      try {
        return await this.runOnce(work);
      } catch (error) {
        if (attempt === MAX_ATTEMPTS || !isRetryable(error)) throw error;
      }
    }
  }

  private async runOnce<T>(work: (tx: Queryable) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    let broken: Error | undefined;
    // The pool listens only while a connection is idle. Unheard, a connection lost here would stop the process.
    const onError = (error: Error) => (broken = error);
    client.on('error', onError);
    try {
      await client.query('BEGIN');
      const result = await work({ query: async <R extends Row>(sql: string, values?: unknown[]) => (await client.query<R>(sql, values)).rows });
      await client.query('COMMIT');
      return result;
    } catch (error) {
      if (error instanceof ApiError || error instanceof pg.DatabaseError) {
        await client.query('ROLLBACK').catch(onError);
      } else {
        // The connection may be stuck. Closing it rolls back too, without waiting for an answer.
        onError(error as Error);
      }
      throw error;
    } finally {
      client.off('error', onError);
      client.release(broken);
    }
  }

  async onApplicationShutdown() {
    await this.pool.end();
  }
}

const isRetryable = (error: unknown) =>
  isPgError(error, '40P01') || isPgError(error, '40001') || isPgError(error, '23505', 'reservations_code_key');

export const isPgError = (error: unknown, code: string, constraint?: string): boolean =>
  error instanceof pg.DatabaseError &&
  error.code === code &&
  (constraint === undefined || error.constraint === constraint);

export const containsPattern = (text: string) => `%${text.replace(/[\\%_]/g, '\\$&')}%`;
