import { Link, Navigate, Outlet, useLocation } from 'react-router';
import { loginPath } from '../lib/nextPath';
import { ErrorState, Loading } from '../ui/states';
import { hasAccount, useMe } from './session';

/** This only chooses what to show. The server checks every request itself. */
export function RequireAdmin() {
  const me = useMe();
  const { pathname, search } = useLocation();
  if (!me.data) {
    if (me.isError) return <ErrorState error={me.error} onRetry={() => me.refetch()} />;
    return <Loading label="Checking your account" />;
  }
  const { user } = me.data;
  if (!hasAccount(user)) return <Navigate to={loginPath(pathname + search)} replace />;
  if (user.role === 'ADMIN') return <Outlet />;
  return (
    <div className="page state">
      <h1>This area is for venue admins</h1>
      <p>You are signed in as a player. Sign out and use an admin account to manage venues.</p>
      <Link className="button" to="/">
        Find a court
      </Link>
    </div>
  );
}
