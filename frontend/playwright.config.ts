import { defineConfig, devices } from '@playwright/test';

const backendDatabaseUri = process.env.E2E_MONGODB_URI ?? 'mongodb://127.0.0.1:27017/fintrack_e2e';
const databaseName = new URL(backendDatabaseUri).pathname.split('/').filter(Boolean)[0] ?? '';
if (!/(test|e2e)/i.test(databaseName)) {
  throw new Error('E2E_MONGODB_URI must use a test/e2e database name');
}

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: 'http://localhost:4200',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    ...devices['Desktop Chrome']
  },
  webServer: [
    {
      command: 'npm run dev',
      cwd: '../backend',
      url: 'http://localhost:3000/api/health',
      reuseExistingServer: false,
      timeout: 120_000,
      env: {
        NODE_ENV: 'test',
        MONGODB_URI: backendDatabaseUri,
        PORT: '3000',
        SESSION_SECRET: 'playwright-test-session-secret-with-at-least-32-characters',
        CORS_ORIGINS: 'http://localhost:4200',
        SESSION_COOKIE_SECURE: 'false',
        SESSION_COOKIE_SAME_SITE: 'lax'
      }
    },
    {
      command: 'npm start -- --host 127.0.0.1',
      url: 'http://localhost:4200',
      reuseExistingServer: !process.env.CI,
      timeout: 120_000
    }
  ]
});
