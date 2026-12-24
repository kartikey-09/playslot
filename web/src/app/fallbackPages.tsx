import { Link } from 'react-router';
import { usePageTitle } from '../ui/usePageTitle';

export function NotFoundPage() {
  usePageTitle('Page not found');
  return (
    <div className="page state">
      <h1>We could not find that page</h1>
      <p>The address may be old or mistyped.</p>
      <Link className="button" to="/">
        Find a court
      </Link>
    </div>
  );
}

/** Also covers a tab left open over a release, when an old admin file is gone: a reload gets the new one. */
export function CrashPage() {
  usePageTitle('Something went wrong');
  return (
    <main className="page state">
      <h1>This page stopped working</h1>
      <p>Reload it to carry on. Bookings you already made are safe.</p>
      <button className="button" onClick={() => window.location.reload()}>
        Reload page
      </button>
    </main>
  );
}
