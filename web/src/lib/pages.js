/** Far beyond any real list, and small enough for the API to answer with an empty page and the true total. */
const LARGEST_PAGE = 1000;

/** The page number in an address. Text that is not a page number means the first page. */
export function parsePage(text) {
  const page = Number(text);
  return Number.isInteger(page) && page > 0 ? Math.min(page, LARGEST_PAGE) : 1;
}

export function lastPage(total, pageSize) {
  return Math.max(1, Math.ceil(total / pageSize));
}
