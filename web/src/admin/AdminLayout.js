import { NavLink } from '../ui/Link';

export function AdminLayout({ children }) {
  return (
    <div className="page admin">
      <nav className="tabs" aria-label="Admin">
        <NavLink href="/admin/venues">Venues</NavLink>
        <NavLink href="/admin/bookings">Bookings</NavLink>
      </nav>
      {children}
    </div>
  );
}
