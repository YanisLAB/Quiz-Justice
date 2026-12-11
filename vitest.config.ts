import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: [
      'shared/**/*.test.ts',
      'server/**/*.test.ts',
      'scripts/**/*.test.ts',
      'client/src/utils/**/*.test.ts',
      'tests/unit/**/*.test.ts',
    ],
    environment: 'node',
  },
});
