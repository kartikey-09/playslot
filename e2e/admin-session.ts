import { request, type FullConfig } from '@playwright/test';

export const ADMIN = {
  email: process.env.ADMIN_EMAIL ?? 'admin@playslot.test',
  password: process.env.ADMIN_PASSWORD ?? 'play-slot-admin',
};
export const ADMIN_SESSION = 'test-results/admin-session.json';

/** Signs in once per run, because the app limits logins per minute. */
export default async function signInAsAdmin(config: FullConfig) {
  const context = await request.newContext({ baseURL: config.projects[0]!.use.baseURL });
  const response = await context.post('/api/auth/login', { data: ADMIN });
  if (!response.ok()) throw new Error(`Admin sign-in failed: ${await response.text()}`);
  await context.storageState({ path: ADMIN_SESSION });
  await context.dispose();
}
