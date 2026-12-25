import { useEffect } from 'react';

/**
 * The page can be seen and used before its scripts run. What somebody typed or chose in a field in that time is passed
 * to `apply` when they do. `rendered` is the value the field came with.
 */
export function useEarlyInput(field, rendered, apply) {
  useEffect(() => {
    // Not at once: Next.js follows changes of the address only after the first effects have run.
    const timer = setTimeout(() => {
      if (field.current && field.current.value !== rendered) apply(field.current.value);
    });
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only the moment the scripts start matters
  }, []);
}
