import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { hasCode } from '../api/client';

export function Loading({ label }: { label: string }) {
  return (
    <div className="page state" role="status">
      <span className="loading-court" aria-hidden="true" />
      <p>{label}…</p>
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: Error; onRetry: () => void }) {
  if (hasCode(error, 'NOT_FOUND')) {
    return (
      <div className="page state" role="alert">
        <h1>We could not find this</h1>
        <p>It may have been removed, or the link is wrong.</p>
        <Link className="button" to="/">
          Find a court
        </Link>
      </div>
    );
  }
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

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="state">
      <h2>{title}</h2>
      {children}
    </div>
  );
}
