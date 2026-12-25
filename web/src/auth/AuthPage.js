import { useSearchParams } from 'next/navigation';
import { safeNextPath } from '../lib/nextPath';
import { Redirect } from '../ui/Redirect';
import { Loading } from '../ui/states';
import { hasAccount, useMe } from './session';

/** The frame of sign in and register. As soon as somebody is signed in, it sends them to where they were. */
export function AuthPage({ title, children }) {
  const params = useSearchParams();
  const next = safeNextPath(params.get('next'));
  const me = useMe();
  const user = me.data?.user;

  if (hasAccount(user)) return <Redirect to={next} />;
  if (me.isPending) return <Loading label="Checking your account" />;

  const pickedSlot = next.startsWith('/venues/') && next.includes('start=');
  return (
    <div className="page auth">
      <h1>{title}</h1>
      {pickedSlot && <p className="auth-reason">Then you go straight back to the slot you picked.</p>}
      {user && <p className="auth-reason">Bookings you made as a guest in this browser move to your account.</p>}
      {children({ search: params.size > 0 ? `?${params}` : '', guest: user ?? undefined })}
    </div>
  );
}
