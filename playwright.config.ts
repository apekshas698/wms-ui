import { defineConfig, devices } from '@playwright/test'

/**
 * End-to-end suite. The UI and API must ALREADY be running (the evaluator
 * starts both; locally see README "Running the tests"). There is deliberately
 * no `webServer` block.
 *
 * Env:
 *   UI_BASE_URL / BASE_URL   UI under test     (default http://127.0.0.1:5173)
 *   API_BASE_URL             API for setup/verification calls (default http://127.0.0.1:8000)
 *   EVAL_*_USERNAME/PASSWORD demo credentials (required)
 *   PLAYWRIGHT_JSON_OUTPUT_FILE  full JSON report path (default test-results/results.json)
 */
const baseURL = process.env.UI_BASE_URL || process.env.BASE_URL || 'http://127.0.0.1:5173'

export default defineConfig({
  testDir: './e2e',
  // Tests share one warehouse; running them serially keeps assertions on
  // global counts deterministic.
  fullyParallel: false,
  workers: 1,
  retries: 0,
  forbidOnly: true,
  timeout: 45_000,
  expect: { timeout: 10_000 },
  globalSetup: './e2e/global-setup.ts',
  reporter: [
    ['list'],
    ['json', { outputFile: process.env.PLAYWRIGHT_JSON_OUTPUT_FILE || 'test-results/results.json' }],
  ],
  use: {
    baseURL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
})
