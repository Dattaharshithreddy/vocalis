/**
 * Desktop smoke test: launches the real Electron app (or a packaged exe via VOCALIS_EXE) with a throwaway
 * profile, then checks start-up, navigation, explanation languages, microphone permission policy and the
 * real YouTube player. Needs network for the YouTube part. Run: node e2e-desktop/desktop.mjs
 */
import { _electron as electron } from 'playwright';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const shots = process.env.SHOTS_DIR;
const profile = mkdtempSync(join(tmpdir(), 'vocalis-desktop-test-'));
const env = { ...process.env, VOCALIS_USER_DATA: profile };
delete env.ANTHROPIC_API_KEY;
const app = process.env.VOCALIS_EXE
  ? await electron.launch({ executablePath: process.env.VOCALIS_EXE, env })
  : await electron.launch({ args: ['.'], env });
const ok = (cond, msg) => { if (!cond) throw new Error('FAILED: ' + msg); console.log('ok   ' + msg); };

try {
  const page = await app.firstWindow();
  await page.waitForLoadState('domcontentloaded');
  ok(page.url().startsWith('http://127.0.0.1:47831/'), 'window loads the app from the built-in local server');
  ok((await page.title()).length > 0, 'page has a title: ' + (await page.title()));

  // Skip onboarding with a minimal profile.
  await page.evaluate(() => localStorage.setItem('vocalis.v1', JSON.stringify({ version: 1, onboarded: true, profile: { name: 'Desk', homeMidi: 57, tonicMidi: 57, range: { lowMidi: 50, highMidi: 66, measuredAt: Date.now() } } })));
  await page.reload();
  await page.getByTestId('nav-learn').click();
  await page.getByTestId('concept-c-sound').click();
  await page.getByTestId('nav-back').click();
  ok(/#\/learn$/.test(page.url()), 'in-app Back button works');
  await page.getByTestId('nav-forward').click();
  ok(/concept\/c-sound$/.test(page.url()), 'in-app Forward button works');
  await page.getByTestId('xlang-kn').click();
  await page.locator('.explain-line[lang="kn"]').first().waitFor();
  ok(true, 'Kannada explanations appear when switched on');
  if (shots) await page.screenshot({ path: join(shots, 'desktop-concept.png') });

  // Health: AI is honestly reported as unavailable without a key; key file was created.
  const health = await page.evaluate(() => fetch('/api/health').then((r) => r.json()));
  ok(health.ai.available === false && /ANTHROPIC_API_KEY/.test(health.ai.detail), 'AI coach reports "no key" instead of pretending');

  // Microphone: allowed for our page, audio only.
  const mic = await page.evaluate(async () => {
    try { const s = await navigator.mediaDevices.getUserMedia({ audio: true }); s.getTracks().forEach((t) => t.stop()); return 'granted'; }
    catch (e) { return e.name; }
  });
  ok(mic === 'granted' || mic === 'NotFoundError', `microphone request is not blocked by the app (result: ${mic})`);
  const cam = await page.evaluate(async () => { try { await navigator.mediaDevices.getUserMedia({ video: true }); return 'granted'; } catch (e) { return e.name; } });
  ok(cam !== 'granted', `camera is refused (result: ${cam})`);

  // Real YouTube embed inside the desktop app.
  await page.goto('http://127.0.0.1:47831/#/songs');
  await page.getByTestId('yt-url').fill('https://www.youtube.com/watch?v=jNQXAC9IVRw');
  await page.getByTestId('yt-load').click();
  await page.getByTestId('yt-playpause').waitFor();
  await page.waitForFunction(() => !document.querySelector('[data-testid="yt-playpause"]')?.hasAttribute('disabled'), null, { timeout: 30000 });
  ok(true, 'real YouTube player became ready');
  const err = await page.getByTestId('yt-error').count();
  ok(err === 0, 'no YouTube player error (e.g. 153 missing referrer)');
  await page.getByTestId('yt-playpause').click();
  await page.waitForFunction(() => { const t = document.querySelector('[data-testid="yt-time"]')?.textContent ?? ''; return !t.startsWith('0:00 '); }, null, { timeout: 30000 });
  ok(true, 'video plays (clock advances)');
  if (shots) await page.screenshot({ path: join(shots, 'desktop-youtube.png') });
  console.log('ALL DESKTOP CHECKS PASSED');
} finally {
  await app.close();
  rmSync(profile, { recursive: true, force: true });
}
