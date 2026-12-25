import { Link } from '../ui/Link';

export function NotFoundPage() {
  return (
    <div className="page state">
      <h1>We could not find that page</h1>
      <p>The address may be old or mistyped.</p>
      <Link className="button" href="/">
        Find a court
      </Link>
    </div>
  );
}
