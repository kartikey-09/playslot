import { useNavigate } from 'react-router';

/** Changes one filter in the address and goes back to the first page. */
export function useSetFilter() {
  const navigate = useNavigate();
  return (name: string, value: string) => {
    // Read the live address: the rendered one can be a moment old, and a filter set in that moment would get lost.
    const next = new URLSearchParams(window.location.search);
    if (value) next.set(name, value);
    else next.delete(name);
    next.delete('page');
    void navigate({ search: next.toString() }, { replace: true, preventScrollReset: true });
  };
}
