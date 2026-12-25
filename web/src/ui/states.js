import { hasCode } from '../api/client';
import { Link } from './Link';

export function Loading({ label }) {
  return (
    <div className="page state" role="status">
      <span className="loading-court" aria-hidden="true" />
      <p>{label}…</p>
    </div>
  );
}

export function NothingHere() {
  return (
    <div className="page state" role="alert">
      <h1>We could not find this</h1>
      <p>It may have been removed, or the link is wrong.</p>
      <Link className="button" href="/">
        Find a court
      </Link>
    </div>
  );
}

export function ErrorState({ error, onRetry }) {
  if (hasCode(error, 'NOT_FOUND')) return <NothingHere />;
  return (
    <div className="page state" role="alert">
      <h2>This did not load</h2>
      <p>{error.message}</p>
      <button className="button" onClick={onRetry}>
        Try again
      </button>
    </div>
  );
}

export function Empty({ title, children }) {
  return (
    <div className="state">
      <h2>{title}</h2>
      {children}
    </div>
  );
}
