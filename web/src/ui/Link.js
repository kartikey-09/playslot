'use client';

import NextLink, { useLinkStatus } from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect } from 'react';

/** How many followed links are still waiting for their page. */
let waiting = 0;

/**
 * True after a link was followed and before its page is here. The old page still runs in that time, but it must not
 * change the address any more: that would cancel the navigation and hold the player back.
 */
export function isLeaving() {
  return waiting > 0;
}

function LinkStatus() {
  const { pending } = useLinkStatus();
  useEffect(() => {
    if (!pending) return;
    waiting++;
    return () => {
      waiting--;
    };
  }, [pending]);
  return pending && <span className="page-wait" aria-hidden="true" />;
}

/** Every page is rendered per request, so loading it before somebody asks for it would only cost requests. */
export function Link({ children, ...props }) {
  return (
    <NextLink prefetch={false} {...props}>
      {children}
      <LinkStatus />
    </NextLink>
  );
}

/** A link that is marked while its section of the site is open. */
export function NavLink({ href, children }) {
  const pathname = usePathname();
  const isOpen = pathname === href || pathname.startsWith(`${href}/`);
  return (
    <Link href={href} className={isOpen ? 'active' : undefined} aria-current={isOpen ? 'page' : undefined}>
      {children}
    </Link>
  );
}

/**
 * A link to the same page with other query parameters. The browser asks the API for the new data itself, so the page is
 * not rendered on the server again.
 */
export function QueryLink({ href, replace = false, scroll = true, ...props }) {
  return (
    <NextLink
      {...props}
      href={href}
      prefetch={false}
      onNavigate={(event) => {
        event.preventDefault();
        if (replace) window.history.replaceState(null, '', href);
        else window.history.pushState(null, '', href);
        if (scroll) window.scrollTo(0, 0);
      }}
    />
  );
}
