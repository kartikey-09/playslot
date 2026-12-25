import '@fontsource-variable/archivo/wdth.css';
import '../src/styles.css';
import '../src/auth/auth.css';
import '../src/bookings/bookings.css';
import '../src/ui/court-art.css';
import '../src/booking/booking.css';
import '../src/ui/dialog.css';
import '../src/venues/discover.css';
import '../src/ui/slots.css';
import '../src/venues/venue.css';
import '../src/shell/layout.css';
import '../src/admin/admin.css';
import { connection } from 'next/server';
import { indiaDate } from '../src/lib/dates';
import { Layout } from '../src/shell/Layout';
import { Providers } from '../src/shell/Providers';

export const metadata = {
  title: { default: 'PlaySlot', template: '%s | PlaySlot' },
  description: 'Find a sports court in your city, see which slots are free and book one. Pay at the venue.',
  icons: { icon: { url: '/favicon.svg', type: 'image/svg+xml' } },
};

export const viewport = { themeColor: '#0e5a41' };

export default async function RootLayout({ children }) {
  // Pages rendered at build time have no nonce, and the content security policy would block their scripts.
  await connection();
  return (
    <html lang="en">
      <body>
        <Providers today={indiaDate(new Date())}>
          <Layout>{children}</Layout>
        </Providers>
      </body>
    </html>
  );
}
