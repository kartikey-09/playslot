import { useMutation } from '@tanstack/react-query';
import { Suspense, useEffect, useRef } from 'react';
import { Link, NavLink, Outlet, ScrollRestoration, useLocation } from 'react-router';
import { api } from '../api/client';
import { hasAccount, useMe } from '../auth/session';
import { loginPath } from '../lib/nextPath';
import { Loading } from '../ui/states';
import './layout.css';

export function Layout() {
  const { pathname } = useLocation();
  const main = useRef<HTMLElement>(null);
  const firstPath = useRef(pathname);

  // A new screen replaces the old one without a page load, so move focus for keyboard and screen reader users.
  useEffect(() => {
    if (firstPath.current === pathname) return;
    firstPath.current = '';
    main.current?.focus({ preventScroll: true });
  }, [pathname]);

  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <Header />
      <main id="main" ref={main} tabIndex={-1}>
        <Suspense fallback={<Loading label="Loading page" />}>
          <Outlet />
        </Suspense>
      </main>
      <ScrollRestoration />
    </>
  );
}

function Header() {
  const { pathname, search } = useLocation();
  const me = useMe();
  const user = me.data?.user;
  const isSignedIn = hasAccount(user);
  // A full load, so nothing this account has seen stays in memory for the next person on this device.
  const logout = useMutation({ mutationFn: api.logout, onSuccess: () => window.location.assign('/') });
  const onAuthPage = pathname === '/login' || pathname === '/register';

  return (
    <header className="site-header">
      <div className="site-header-inner">
        <Link to="/" className="wordmark" aria-label="PlaySlot, home">
          <svg viewBox="0 0 24 26" aria-hidden="true">
            <path className="wordmark-slot" d="M12 2h10v11H12z" />
            <path className="wordmark-lines" d="M2 2h20v22H2zM2 13h20M12 2v22" />
          </svg>
          <span>PlaySlot</span>
        </Link>
        <nav aria-label="Main">
          <NavLink to="/bookings">My bookings</NavLink>
          {user?.role === 'ADMIN' && <NavLink to="/admin">Admin</NavLink>}
          {isSignedIn && (
            <button onClick={() => logout.mutate()} disabled={logout.isPending} title={`Signed in as ${user.name}`}>
              Sign out
            </button>
          )}
          {!isSignedIn && !me.isPending && !onAuthPage && <Link to={loginPath(pathname + search)}>Sign in</Link>}
        </nav>
      </div>
      {logout.isError && (
        <p className="site-header-error" role="alert">
          You are still signed in. {logout.error.message}
        </p>
      )}
    </header>
  );
}
