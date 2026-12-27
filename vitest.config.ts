import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    setupFiles: ['fake-indexeddb/auto'],
    // Temporary: the skeleton has no tests yet. Removed in T-120.
    passWithNoTests: true,
  },
});
