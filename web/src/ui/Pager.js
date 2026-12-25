import { usePathname, useSearchParams } from 'next/navigation';
import { lastPage, parsePage } from '../lib/pages';
import { addressWith } from './address';
import { QueryLink } from './Link';
import { Redirect } from './Redirect';

/** Reads the page number of the current screen from the address. */
export function usePageNumber() {
  const params = useSearchParams();
  return parsePage(params.get('page'));
}

/** `result` may still be the page shown before, while the wanted one loads. */
export function Pager({ page, result }) {
  const params = useSearchParams();
  const pathname = usePathname();
  const last = lastPage(result.total, result.pageSize);

  const toPage = (target) => {
    const next = new URLSearchParams(params);
    if (target === 1) next.delete('page');
    else next.set('page', String(target));
    return addressWith(pathname, next);
  };
  // The page is gone, for example after its only booking was cancelled, or the address was never right.
  if (result.page === page && page > last) return <Redirect to={toPage(last)} />;
  if (last === 1) return null;
  return (
    <nav className="pager" aria-label="Pages">
      {page > 1 && (
        <QueryLink className="button button-plain" href={toPage(page - 1)}>
          Previous
        </QueryLink>
      )}
      <span>
        Page {page} of {last}
      </span>
      {page < last && (
        <QueryLink className="button button-plain" href={toPage(page + 1)}>
          Next
        </QueryLink>
      )}
    </nav>
  );
}
