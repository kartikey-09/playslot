'use client';

import { useMutation } from '@tanstack/react-query';
import { usePathname, useSearchParams } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { api } from '../api/client';
import { hasAccount, useMe } from '../auth/session';
import { loginPath } from '../lib/nextPath';
import { addressWith } from '../ui/address';
import { Link, NavLink } from '../ui/Link';

export function Layout({ children }) {
  const pathname = usePathname();
  const main = useRef(null);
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
        {children}
      </main>
    </>
  );
}

function Header() {
  const pathname = usePathname();
  const search = useSearchParams();
  const me = useMe();
  const user = me.data?.user;
  const isSignedIn = hasAccount(user);
  // A full load, so nothing this account has seen stays in memory for the next person on this device.
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  const logout = useMutation({ mutationFn: api.logout, onSuccess: () => window.location.assign('/') });
  const onAuthPage = pathname === '/login' || pathname === '/register';

  return (
    <header className="site-header">
      <div className="site-header-inner">
        <Link href="/" className="wordmark" aria-label="PlaySlot, home">
          <svg viewBox="0 0 24 26" aria-hidden="true">
            <path className="wordmark-slot" d="M12 2h10v11H12z" />
            <path className="wordmark-lines" d="M2 2h20v22H2zM2 13h20M12 2v22" />
          </svg>
          <span>PlaySlot</span>
        </Link>
        <nav aria-label="Main">
          <NavLink href="/bookings">My bookings</NavLink>
          {user?.role === 'ADMIN' && <NavLink href="/admin">Admin</NavLink>}
          {isSignedIn && (
            <button onClick={() => logout.mutate()} disabled={logout.isPending} title={`Signed in as ${user.name}`}>
              Sign out
            </button>
          )}
          {!isSignedIn && !me.isPending && !onAuthPage && (
            <Link href={loginPath(addressWith(pathname, search))}>Sign in</Link>
          )}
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
