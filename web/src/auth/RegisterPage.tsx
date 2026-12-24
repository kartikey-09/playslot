import { useMutation } from '@tanstack/react-query';
import type { SubmitEvent } from 'react';
import { Link } from 'react-router';
import { api } from '../api/client';
import { Field, FormError, readForm } from '../ui/form';
import { AuthPage } from './AuthPage';
import { useStartSession } from './session';

export function RegisterPage() {
  const register = useMutation({ mutationFn: api.register, onSuccess: useStartSession() });

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = readForm(event.currentTarget);
    register.mutate({
      name: form.text('name'),
      email: form.text('email'),
      phone: form.text('phone'),
      password: form.raw('password'),
    });
  }

  return (
    <AuthPage title="Create an account">
      {({ search, guest }) => (
        <>
          <form className="form" onSubmit={submit}>
            <Field
              label="Name"
              name="name"
              autoComplete="name"
              defaultValue={guest?.name}
              required
              minLength={2}
              maxLength={80}
              error={register.error}
            />
            <Field
              label="Email"
              name="email"
              type="email"
              autoComplete="email"
              defaultValue={guest?.email}
              required
              maxLength={254}
              error={register.error}
            />
            <Field
              label="Mobile number"
              name="phone"
              type="tel"
              autoComplete="tel"
              defaultValue={guest?.phone}
              required
              hint="The venue calls this number if something changes."
              error={register.error}
            />
            <Field
              label="Password"
              name="password"
              type="password"
              autoComplete="new-password"
              required
              minLength={8}
              maxLength={128}
              hint="At least 8 characters."
              error={register.error}
            />
            <FormError error={register.error} shown={['name', 'email', 'phone', 'password']} />
            <button className="button" disabled={register.isPending}>
              {register.isPending ? 'Creating account…' : 'Create account'}
            </button>
          </form>
          <p className="auth-switch">
            Already have an account? <Link to={`/login${search}`}>Sign in</Link>
          </p>
        </>
      )}
    </AuthPage>
  );
}
