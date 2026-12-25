'use client';

import { usePageTitle } from '../ui/usePageTitle';

/** Also covers a tab left open over a release, when an old file is gone: a reload gets the new one. */
export function CrashPage() {
  usePageTitle('Something went wrong');
  return (
    <div className="page state">
      <h1>This page stopped working</h1>
      <p>Reload it to carry on. Bookings you already made are safe.</p>
      <button className="button" onClick={() => window.location.reload()}>
        Reload page
      </button>
    </div>
  );
}
