import { defineConfig } from '@playwright/test';

/**
 * Real-network YouTube checks (see e2e-real/). Kept apart from the deterministic suite.
 * REAL_TARGET=prod runs them against the production server (`npm start`, after `npm run build`),
 * which sends the production security headers (CSP, Referrer-Policy) that YouTube's player depends on.
 */
const prod = process.env.REAL_TARGET === 'prod';
const base = prod ? 'http://localhost:8787' : 'http://localhost:5173';

export default defineConfig({
  testDir: 'e2e-real',
  timeout: 120_000,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: base,
    channel: process.env.PW_CHANNEL ?? 'msedge',
    launchOptions: { args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio'] },
  },
  webServer: { command: prod ? 'npm start' : 'npm run dev:web', url: prod ? `${base}/api/health` : base, reuseExistingServer: true, timeout: 120_000 },
});
