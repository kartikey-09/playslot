import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  server: {
    host: '127.0.0.1',
    port: 5180,
    strictPort: true,
    proxy: { '/api': { target: 'http://127.0.0.1:3100', changeOrigin: false } },
  },
  // The page's CSP allows fonts from its own origin only, so they must not become data: URIs.
  build: { assetsInlineLimit: 0 },
  // A zone far from India, so a helper that uses the machine's zone fails its test.
  test: { env: { TZ: 'America/Los_Angeles' } },
});
