import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import type { User } from '../api/types';
import { safeNextPath } from '../lib/nextPath';
import { Loading } from '../ui/states';
import { usePageTitle } from '../ui/usePageTitle';
import './auth.css';
import { hasAccount, useMe } from './session';

type AuthPageProps = {
  title: string;
  children: (page: { search: string; guest: User | undefined }) => ReactNode;
};

/** The frame of sign in and register. As soon as somebody is signed in, it sends them to where they were. */
export function AuthPage({ title, children }: AuthPageProps) {
  usePageTitle(title);
  const { search } = useLocation();
  const params = new URLSearchParams(search);
  const next = safeNextPath(params.get('next'));
  const me = useMe();
  const user = me.data?.user;

  if (hasAccount(user)) return <Navigate to={next} replace />;
  if (me.isPending) return <Loading label="Checking your account" />;

  const pickedSlot = next.startsWith('/venues/') && next.includes('start=');
  return (
    <div className="page auth">
      <h1>{title}</h1>
      {pickedSlot && <p className="auth-reason">Then you go straight back to the slot you picked.</p>}
      {user && <p className="auth-reason">Bookings you made as a guest in this browser move to your account.</p>}
      {children({ search, guest: user ?? undefined })}
    </div>
  );
}
