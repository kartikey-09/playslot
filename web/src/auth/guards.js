'use client';

import { usePathname, useSearchParams } from 'next/navigation';
import { loginPath } from '../lib/nextPath';
import { addressWith } from '../ui/address';
import { Link } from '../ui/Link';
import { Redirect } from '../ui/Redirect';
import { ErrorState, Loading } from '../ui/states';
import { hasAccount, useMe } from './session';

/** This only chooses what to show. The server checks every request itself. */
export function RequireAdmin({ children }) {
  const me = useMe();
  const pathname = usePathname();
  const params = useSearchParams();
  if (!me.data) {
    if (me.isError) return <ErrorState error={me.error} onRetry={() => me.refetch()} />;
    return <Loading label="Checking your account" />;
  }
  const { user } = me.data;
  if (!hasAccount(user)) return <Redirect to={loginPath(addressWith(pathname, params))} />;
  if (user.role === 'ADMIN') return children;
  return (
    <div className="page state">
      <h1>This area is for venue admins</h1>
      <p>You are signed in as a player. Sign out and use an admin account to manage venues.</p>
      <Link className="button" href="/">
        Find a court
      </Link>
    </div>
  );
}
