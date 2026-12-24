import { lazy } from 'react';
import { createBrowserRouter, Navigate } from 'react-router';
import { RequireAdmin } from '../auth/guards';
import { LoginPage } from '../auth/LoginPage';
import { RegisterPage } from '../auth/RegisterPage';
import { MyBookingsPage } from '../bookings/MyBookingsPage';
import { DiscoverPage } from '../venues/DiscoverPage';
import { VenuePage } from '../venues/VenuePage';
import { CrashPage, NotFoundPage } from './fallbackPages';
import { Layout } from './Layout';

const AdminLayout = lazy(() => import('../admin/AdminLayout'));
const AdminVenuesPage = lazy(() => import('../admin/AdminVenuesPage'));
const AdminNewVenuePage = lazy(() => import('../admin/AdminNewVenuePage'));
const AdminVenuePage = lazy(() => import('../admin/AdminVenuePage'));
const AdminSlotsPage = lazy(() => import('../admin/AdminSlotsPage'));
const AdminBookingsPage = lazy(() => import('../admin/AdminBookingsPage'));

export const router = createBrowserRouter([
  {
    element: <Layout />,
    errorElement: <CrashPage />,
    children: [
      { path: '/', element: <DiscoverPage /> },
      { path: '/venues/:id', element: <VenuePage /> },
      { path: '/login', element: <LoginPage /> },
      { path: '/register', element: <RegisterPage /> },
      { path: '/bookings', element: <MyBookingsPage /> },
      {
        path: '/admin',
        element: <RequireAdmin />,
        children: [
          {
            element: <AdminLayout />,
            children: [
              { index: true, element: <Navigate to="/admin/venues" replace /> },
              { path: 'venues', element: <AdminVenuesPage /> },
              { path: 'venues/new', element: <AdminNewVenuePage /> },
              { path: 'venues/:id', element: <AdminVenuePage /> },
              { path: 'venues/:id/slots', element: <AdminSlotsPage /> },
              { path: 'bookings', element: <AdminBookingsPage /> },
            ],
          },
        ],
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);
