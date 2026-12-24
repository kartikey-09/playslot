/**
 * One key per attempt to book a slot, kept outside the panel. After a lost answer the player may close the panel and
 * open it again: the same key then returns the booking that was already made instead of an error.
 */
const keys = new Map<string, string>();

export function attemptKey(courtId: string, startAt: string): string {
  const attempt = `${courtId} ${startAt}`;
  let key = keys.get(attempt);
  if (!key) {
    key = newUuid();
    keys.set(attempt, key);
  }
  return key;
}

/** True when a request to book this slot was sent and no booking has come back. */
export function hasOpenAttempt(courtId: string, startAt: string): boolean {
  return keys.has(`${courtId} ${startAt}`);
}

/**
 * Call it when the server answered with a booking, and not on errors: a lost answer can be followed by a clear refusal
 * such as "sign in again", and the next retry still has to find the first booking.
 */
export function endAttempt(courtId: string, startAt: string) {
  keys.delete(`${courtId} ${startAt}`);
}

/** `crypto.randomUUID` is missing on plain http pages, for example a phone testing against a laptop's address. */
function newUuid(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
}
