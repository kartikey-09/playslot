import { useMutation } from '@tanstack/react-query';
import type { SubmitEvent } from 'react';
import { Link } from 'react-router';
import { api } from '../api/client';
import { Field, FormError, readForm } from '../ui/form';
import { AuthPage } from './AuthPage';
import { useStartSession } from './session';

export function LoginPage() {
  const login = useMutation({ mutationFn: api.login, onSuccess: useStartSession() });

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = readForm(event.currentTarget);
    login.mutate({ email: form.text('email'), password: form.raw('password') });
  }

  return (
    <AuthPage title="Sign in">
      {({ search }) => (
        <>
          <form className="form" onSubmit={submit}>
            <Field label="Email" name="email" type="email" autoComplete="email" required error={login.error} />
            <Field
              label="Password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
              error={login.error}
            />
            <FormError error={login.error} shown={['email', 'password']} />
            <button className="button" disabled={login.isPending}>
              {login.isPending ? 'Signing in…' : 'Sign in'}
            </button>
          </form>
          <p className="auth-switch">
            New here? <Link to={`/register${search}`}>Create an account</Link>
          </p>
        </>
      )}
    </AuthPage>
  );
}
