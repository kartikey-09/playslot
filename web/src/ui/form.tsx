import { useEffect, useId, useRef, type InputHTMLAttributes, type ReactNode } from 'react';
import { ApiError } from '../api/client';

function fieldError(error: unknown, name: string): string | undefined {
  return error instanceof ApiError ? error.fields[name] : undefined;
}

type FieldProps = {
  label: string;
  name: string;
  hint?: string;
  /** The error of the last request. The part about this field is shown below it. */
  error?: unknown;
  rows?: number;
} & InputHTMLAttributes<HTMLInputElement>;

export function Field({ label, name, hint, error, rows, ...input }: FieldProps) {
  const id = useId();
  const message = fieldError(error, name);
  const described = [hint && `${id}-hint`, message && `${id}-error`].filter(Boolean).join(' ') || undefined;
  const shared = { id, name, 'aria-invalid': message ? true : undefined, 'aria-describedby': described };
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {rows ? (
        <textarea {...shared} rows={rows} defaultValue={input.defaultValue} maxLength={input.maxLength} />
      ) : (
        <input type="text" {...input} {...shared} />
      )}
      {hint && (
        <p className="field-hint" id={`${id}-hint`}>
          {hint}
        </p>
      )}
      {message && (
        <p className="field-error" id={`${id}-error`}>
          {message}
        </p>
      )}
    </div>
  );
}

/**
 * The message of a failed request, plus any field errors that no input of the form shows.
 * It also moves focus to the first input that is wrong.
 */
export function FormError({ error, shown = [] }: { error: unknown; shown?: string[] }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (error) box.current?.closest('form')?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [error]);

  const fields = error instanceof ApiError ? Object.entries(error.fields) : [];
  const others = fields.filter(([name]) => !shown.includes(name));
  const onlyInputs = fields.length > 0 && others.length === 0;
  return (
    <div ref={box} role="alert">
      {error instanceof Error && (
        <Notice kind="error">
          {onlyInputs ? 'Check the marked fields and try again.' : error.message}
          {others.length > 0 && (
            <ul>
              {others.map(([name, message]) => (
                <li key={name}>{message}</li>
              ))}
            </ul>
          )}
        </Notice>
      )}
    </div>
  );
}

export function Notice({ kind, children }: { kind: 'error' | 'warning' | 'good'; children: ReactNode }) {
  return <div className={`notice notice-${kind}`}>{children}</div>;
}

export function readForm(form: HTMLFormElement) {
  const data = new FormData(form);
  const raw = (name: string) => String(data.get(name) ?? '');
  return { raw, text: (name: string) => raw(name).trim() };
}
