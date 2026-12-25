import { isLeaving } from './Link';

export function addressWith(pathname, params) {
  const search = params.toString();
  return pathname + (search && `?${search}`);
}

/** Path and query of the page on the screen. Not for rendering: the server has no window. */
export function currentAddress() {
  return window.location.pathname + window.location.search;
}

/** Next.js follows changes made with the browser's own history, without asking the server for the page again. */
export function replaceAddress(address) {
  if (!isLeaving()) window.history.replaceState(null, '', address);
}

/** Changes one filter in the address and goes back to the first page. */
export function setFilter(name, value) {
  // Read the live address: the rendered one can be a moment old, and a filter set in that moment would get lost.
  const next = new URLSearchParams(window.location.search);
  if (value) next.set(name, value);
  else next.delete(name);
  next.delete('page');
  replaceAddress(addressWith(window.location.pathname, next));
}
