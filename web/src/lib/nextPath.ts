const HERE = 'http://playslot.invalid';

/** Where to go after sign in. Anything that is not a path on this site becomes the home page. */
export function safeNextPath(next: string | null): string {
  if (!next?.startsWith('/')) return '/';
  let url: URL;
  try {
    url = new URL(next, HERE);
  } catch {
    return '/';
  }
  // The parser drops tabs, reads "\" as "/" and resolves "/.//", so check what it made of the text, not the text.
  if (url.origin !== HERE || url.pathname.startsWith('//')) return '/';
  if (/^\/(login|register)\/?$/.test(url.pathname)) return '/';
  return url.pathname + url.search + url.hash;
}

export function loginPath(next: string): string {
  return `/login?next=${encodeURIComponent(next)}`;
}
