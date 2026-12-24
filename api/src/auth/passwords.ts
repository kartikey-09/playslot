import { randomBytes, scrypt, type ScryptOptions, timingSafeEqual } from 'node:crypto';

const OPTIONS: ScryptOptions = { N: 2 ** 15, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
const KEY_BYTES = 32;

function derive(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) =>
    scrypt(password, salt, KEY_BYTES, OPTIONS, (error, key) => (error ? reject(error) : resolve(key))),
  );
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  return `${salt.toString('base64')}:${(await derive(password, salt)).toString('base64')}`;
}

const NO_USER_HASH = `${randomBytes(16).toString('base64')}:${randomBytes(KEY_BYTES).toString('base64')}`;

/** Without a stored hash it still does the full work, so timing does not show whether the email exists. */
export async function verifyPassword(password: string, stored: string = NO_USER_HASH): Promise<boolean> {
  const [salt, key] = stored.split(':').map((part) => Buffer.from(part, 'base64'));
  return timingSafeEqual(await derive(password, salt!), key!);
}
