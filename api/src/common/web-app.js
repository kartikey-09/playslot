import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';
import { createRequire } from 'node:module';
import { join, posix, resolve } from 'node:path';
import { ApiError } from './errors.js';

const digest = (text) => createHash('sha256').update(text).digest();

/** Starts the Next.js app in `folder`. It is loaded from there, because the API does not depend on it. */
export async function startWebApp(folder, port) {
  const dir = resolve(folder);
  const key = randomUUID();
  // Pages rendered here call the API over HTTP. Next.js reads both when it starts.
  process.env.INTERNAL_KEY = key;
  process.env.API_URL = `http://127.0.0.1:${port}/api`;
  const next = createRequire(join(dir, 'package.json'))('next');
  const web = next({ dev: false, dir });
  await web.prepare();
  const keyDigest = digest(key);
  return {
    isKey: (value) => timingSafeEqual(digest(value), keyDigest),
    handle: web.getRequestHandler(),
    close: () => web.close(),
  };
}

/** Marks requests from our own pages. The header is removed, so that it cannot be shown or passed on. */
export const markInternal = (web) => (req, _res, next) => {
  const value = req.headers['x-internal-key'];
  delete req.headers['x-internal-key'];
  req.isInternal = Boolean(web) && typeof value === 'string' && web.isKey(value);
  next();
};

/** The path as Next.js will read it: `/_next/static/../%69mage` is `/_next/image`. */
function realPath(req) {
  try {
    return posix.normalize(decodeURIComponent(req.path).replaceAll('\\', '/')).replace(/^\/+/, '/');
  } catch {
    throw new ApiError('VALIDATION', 'The request could not be read.');
  }
}

export const limitPages = (limit) => (req, res, next) =>
  realPath(req).startsWith('/_next/static/') ? next() : limit(req, res, next);

export const webPages = (web) => (req, res) => {
  // Image optimisation is not used, and would let anyone make this server fetch and resize files.
  if (realPath(req).toLowerCase().startsWith('/_next/image')) throw new ApiError('NOT_FOUND', 'Not found.');
  // Next.js takes the nonce for its scripts from this request header.
  req.headers['content-security-policy'] = res.getHeader('content-security-policy');
  return web.handle(req, res);
};
