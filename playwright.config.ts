import { defineConfig, devices } from '@playwright/test';
import { E2E_URL } from './tests/e2e/support/env';

export default defineConfig({
  testDir: 'tests/e2e',
  // One server and one fake Gemini for every test: they run one after the other.
  workers: 1,
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  globalSetup: './tests/e2e/support/global-setup.ts',
  use: {
    ...devices['Desktop Chrome'],
    baseURL: E2E_URL,
    locale: 'fr-FR',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
});
