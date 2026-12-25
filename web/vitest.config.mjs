import { defineConfig } from 'vitest/config';

// A zone far from India, so a helper that uses the machine's zone fails its test.
export default defineConfig({ test: { env: { TZ: 'America/Los_Angeles' } } });
