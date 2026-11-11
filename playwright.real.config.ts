import { defineConfig } from '@playwright/test';

/** Real-network YouTube checks (see e2e-real/). Kept apart from the deterministic suite. */
export default defineConfig({
  testDir: 'e2e-real',
  timeout: 120_000,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:5173',
    channel: process.env.PW_CHANNEL ?? 'msedge',
    launchOptions: { args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio'] },
  },
  webServer: { command: 'npm run dev:web', url: 'http://localhost:5173', reuseExistingServer: true, timeout: 120_000 },
});
