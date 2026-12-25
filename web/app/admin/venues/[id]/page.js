import { AdminVenuePage } from '../../../../src/admin/AdminVenuePage';

/** The page adds the venue's name to the title once the browser has read it. */
export const metadata = { title: 'Edit venue' };

export default async function Page({ params }) {
  const { id } = await params;
  return <AdminVenuePage id={id} />;
}
