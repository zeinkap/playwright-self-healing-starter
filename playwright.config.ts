import { defineConfig, devices } from '@playwright/test';

const port = Number(process.env.PORT ?? 4173);
const hasStripeKey = Boolean(process.env.STRIPE_SECRET_KEY);
const executablePath = process.env.CHROMIUM_PATH || undefined;

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 2 : undefined,
  timeout: 20_000,
  expect: { timeout: 5_000 },
  reporter: [['list'], ['html', { open: 'never' }], ['json', { outputFile: 'results/report.json' }]],
  use: {
    baseURL: `http://localhost:${port}`,
    actionTimeout: 5_000,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'ui',
      testMatch: ['ui/**/*.spec.ts', 'seed.spec.ts'],
      use: { ...devices['Desktop Chrome'], launchOptions: { executablePath } },
    },
    { name: 'api', testMatch: 'api/**/*.spec.ts' },
    // Only exists when a Stripe test key is present, so a missing key never looks like a pass.
    ...(hasStripeKey ? [{ name: 'stripe', testMatch: 'stripe/**/*.spec.ts', fullyParallel: false }] : []),
  ],
  webServer: {
    command: 'node app/server.mjs',
    url: `http://localhost:${port}/health`,
    reuseExistingServer: !process.env.CI,
    env: { NODE_ENV: 'test', PAYMENTS: 'mock', PORT: String(port) },
  },
});
