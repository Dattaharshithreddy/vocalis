import { defineConfig } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * End-to-end tests drive a real browser whose microphone is replaced by a WAV file:
 * a voice-like A3 (220 Hz) held for 2.6 s followed by 1.4 s of silence, looping.
 * The app's real capture, pitch detection, scoring and persistence all run unmodified.
 */
const FIXTURE = resolve('e2e/fixtures/a3-voice.wav');

function writeFixture() {
  const sr = 48000, toneSec = 2.6, gapSec = 1.4;
  const n = Math.round((toneSec + gapSec) * sr);
  const pcm = Buffer.alloc(n * 2);
  const harm = [1, 0.5, 0.3, 0.15];
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    let v = 0;
    if (t < toneSec) {
      const env = Math.min(1, t / 0.03, (toneSec - t) / 0.05);
      for (let k = 0; k < harm.length; k++) v += harm[k] * Math.sin(2 * Math.PI * 220 * (k + 1) * t);
      v = (v / 1.95) * 0.5 * env;
    }
    pcm.writeInt16LE(Math.round(v * 32767), i * 2);
  }
  const head = Buffer.alloc(44);
  head.write('RIFF', 0); head.writeUInt32LE(36 + pcm.length, 4); head.write('WAVEfmt ', 8);
  head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(1, 22);
  head.writeUInt32LE(sr, 24); head.writeUInt32LE(sr * 2, 28); head.writeUInt16LE(2, 32); head.writeUInt16LE(16, 34);
  head.write('data', 36); head.writeUInt32LE(pcm.length, 40);
  mkdirSync(resolve('e2e/fixtures'), { recursive: true });
  writeFileSync(FIXTURE, Buffer.concat([head, pcm]));
}
writeFixture();

/** E2E_TARGET=prod runs against the production server (built app + real CSP) instead of the dev server. */
const prod = process.env.E2E_TARGET === 'prod';

export default defineConfig({
  testDir: 'e2e',
  timeout: 120_000,
  expect: { timeout: 30_000 },
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: prod ? 'http://localhost:8787' : 'http://localhost:5173',
    permissions: ['microphone'],
    launchOptions: {
      args: [
        '--use-fake-device-for-media-stream',
        '--use-fake-ui-for-media-stream',
        `--use-file-for-fake-audio-capture=${FIXTURE}`,
        '--autoplay-policy=no-user-gesture-required',
      ],
    },
  },
  // Runs every test in the installed Microsoft Edge and Google Chrome. PW_CHANNEL=msedge (or chrome) runs just one.
  // The fake-microphone flags are Chromium-only, so Firefox/Safari are not automated here.
  projects: (process.env.PW_CHANNEL ? [process.env.PW_CHANNEL] : ['msedge', 'chrome']).map((channel) => ({ name: channel, use: { channel } })),
  webServer: [
    ...(prod ? [] : [{ command: 'npm run dev:web', url: 'http://localhost:5173', reuseExistingServer: true, timeout: 120_000 }]),
    { command: 'npm run start', url: 'http://localhost:8787/api/health', reuseExistingServer: true, timeout: 120_000 },
  ],
});
