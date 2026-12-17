import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: 'tests',
  testMatch: '**/*.live.ts',
  outputDir: 'test-results/live',
  workers: 1,
  reporter: 'list',
  timeout: 45_000,
  expect: { timeout: 9_000 },
  use: {
    baseURL: 'http://localhost:5173',
    // This suite handles real cookies and short-lived codes. Do not record or upload them.
    trace: 'off',
    screenshot: 'off',
    video: 'off',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'webkit', use: { ...devices['iPhone 15'] } },
  ],
})
