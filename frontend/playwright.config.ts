import { defineConfig, devices } from '@playwright/test'

const baseURL = 'http://127.0.0.1:5197'

export default defineConfig({
  testDir: 'tests',
  testMatch: '**/*.spec.ts',
  workers: 2,
  fullyParallel: true,
  reporter: 'list',
  timeout: 35_000,
  expect: { timeout: 6_000 },
  use: { baseURL, trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  projects: [
    {
      name: 'desktop',
      use: { browserName: 'chromium', viewport: { width: 1440, height: 900 }, colorScheme: 'dark' },
    },
    {
      name: 'mobile',
      use: { ...devices['iPhone 15'], browserName: 'webkit', colorScheme: 'light' },
    },
  ],
  webServer: {
    command: 'npm run preview -- --host 127.0.0.1 --port 5197 --strictPort',
    url: baseURL,
    reuseExistingServer: false,
    timeout: 20_000,
    env: { AUTH_API_TARGET: '' },
  },
})
