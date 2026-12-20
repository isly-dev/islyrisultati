import { defineConfig, devices } from '@playwright/test';

// Chiavi dimostrative del Supabase locale: pubbliche e uguali per tutti.
// Passate qui hanno la precedenza su .env.local: i test non toccano mai un progetto vero.
const env = {
  NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:54321',
  NEXT_PUBLIC_SUPABASE_ANON_KEY: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0',
  SUPABASE_SERVICE_ROLE_KEY: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU',
  FOOTBALL_DATA_URL: 'http://127.0.0.1:3199',
  FOOTBALL_DATA_TOKEN: 'finto',
  ESPN_URL: 'http://127.0.0.1:3199/espn',
  CRON_SECRET: 'e2e',
  APP_URL: 'http://localhost:3000',
  RESEND_API_KEY: '',
  VAPID_PRIVATE_KEY: '',
  ADMIN_EMAILS: 'admin@isly.test',
};
Object.assign(process.env, env);

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 120_000,
  expect: { timeout: 10_000 },
  workers: 1,
  use: {
    baseURL: 'http://localhost:3000',
    ...devices['Pixel 7'],
    channel: 'chrome', // il Chrome installato: Playwright non ha più Chromium per macOS 12
    locale: 'it-IT',
    timezoneId: 'Europe/Rome',
    trace: 'retain-on-failure',
  },
  webServer: [
    { command: 'tsx tests/e2e/football-data.ts', url: 'http://127.0.0.1:3199/competitions/SA/matches' },
    { command: 'npm run build && npm start', url: 'http://localhost:3000/login', timeout: 180_000, env },
  ],
});
