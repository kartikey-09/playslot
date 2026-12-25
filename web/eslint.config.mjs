import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';

export default defineConfig([
  ...nextVitals,
  globalIgnores(['.next/**']),
  // Photos come from any address an admin enters, and the image optimiser is off.
  { rules: { '@next/next/no-img-element': 'off' } },
  // Without types, these find the names that do not exist or are not used any more.
  {
    rules: {
      'no-undef': 'error',
      'no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      'react/jsx-uses-vars': 'error',
    },
  },
]);
