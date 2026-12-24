import { Link, Navigate, useSearchParams } from 'react-router';
import type { Page } from '../api/types';
import { lastPage, parsePage } from '../lib/pages';

/** Reads the page number of the current screen from the address. */
export function usePageNumber(): number {
  const [params] = useSearchParams();
  return parsePage(params.get('page'));
}

/** `result` may still be the page shown before, while the wanted one loads. */
export function Pager({ page, result }: { page: number; result: Page<unknown> }) {
  const [params] = useSearchParams();
  const last = lastPage(result.total, result.pageSize);

  const toPage = (target: number) => {
    const next = new URLSearchParams(params);
    if (target === 1) next.delete('page');
    else next.set('page', String(target));
    return { search: next.toString() };
  };
  // The page is gone, for example after its only booking was cancelled, or the address was never right.
  if (result.page === page && page > last) return <Navigate to={toPage(last)} replace />;
  if (last === 1) return null;
  return (
    <nav className="pager" aria-label="Pages">
      {page > 1 && (
        <Link className="button button-plain" to={toPage(page - 1)}>
          Previous
        </Link>
      )}
      <span>
        Page {page} of {last}
      </span>
      {page < last && (
        <Link className="button button-plain" to={toPage(page + 1)}>
          Next
        </Link>
      )}
    </nav>
  );
}
