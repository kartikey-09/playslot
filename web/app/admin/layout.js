import { AdminLayout } from '../../src/admin/AdminLayout';
import { RequireAdmin } from '../../src/auth/guards';

export default function Layout({ children }) {
  return (
    <RequireAdmin>
      <AdminLayout>{children}</AdminLayout>
    </RequireAdmin>
  );
}
