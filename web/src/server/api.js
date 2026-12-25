import 'server-only';
import { publicReads, request } from '../api/client';

const TIMEOUT_MS = 5_000;

/** For rendering pages. The key tells our own API not to count these requests as one very busy visitor. */
export const serverApi = publicReads((path) => {
  const key = process.env.INTERNAL_KEY;
  return request(path, {
    base: process.env.API_URL ?? 'http://127.0.0.1:3100/api',
    headers: key ? { 'x-internal-key': key } : undefined,
    timeoutMs: TIMEOUT_MS,
  });
});
