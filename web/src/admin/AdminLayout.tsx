import { NavLink, Outlet } from 'react-router';
import './admin.css';

export default function AdminLayout() {
  return (
    <div className="page admin">
      <nav className="tabs" aria-label="Admin">
        <NavLink to="/admin/venues">Venues</NavLink>
        <NavLink to="/admin/bookings">Bookings</NavLink>
      </nav>
      <Outlet />
    </div>
  );
}
