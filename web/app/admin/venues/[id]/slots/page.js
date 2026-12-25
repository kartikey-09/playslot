import { AdminSlotsPage } from '../../../../../src/admin/AdminSlotsPage';

/** The page adds the venue's name to the title once the browser has read it. */
export const metadata = { title: 'Manage slots' };

export default async function Page({ params }) {
  const { id } = await params;
  return <AdminSlotsPage id={id} />;
}
