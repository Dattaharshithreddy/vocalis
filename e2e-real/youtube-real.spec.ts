/**
 * REAL YouTube test: loads the actual IFrame Player API and oEmbed endpoint over the network and plays
 * a real, embeddable public video. Not part of the default suite because it depends on the network,
 * on YouTube, and on headless-browser media policies. Run with: npm run test:e2e:real
 */
import { expect, test } from '@playwright/test';

const VIDEO = 'jNQXAC9IVRw'; // "Me at the zoo" (19 s), embeddable

test('real YouTube: embed, metadata, playback clock and section repeat', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('vocalis.v1', JSON.stringify({ version: 1, onboarded: true, profile: { name: 'Tester', homeMidi: 57, range: { lowMidi: 50, highMidi: 66, measuredAt: Date.now() } } }));
  });
  await page.goto('/#/songs');
  await page.getByTestId('yt-url').fill(`https://www.youtube.com/watch?v=${VIDEO}`);
  await page.getByTestId('yt-load').click();
  await expect(page.locator('iframe[src*="youtube-nocookie.com/embed/' + VIDEO + '"]')).toBeAttached({ timeout: 30_000 });
  await expect(page.getByRole('heading', { name: /Me at the zoo/i })).toBeVisible({ timeout: 20_000 }); // real oEmbed
  await expect(page.getByTestId('yt-playpause')).toBeEnabled({ timeout: 30_000 }); // onReady fired
  await page.getByTestId('yt-playpause').click();
  const t = async () => Number((await page.getByTestId('yt-time').textContent())!.split('/')[0].trim().split(':').reduce((a, p) => a * 60 + Number(p), 0));
  await expect.poll(t, { timeout: 30_000 }).toBeGreaterThan(1); // the real player clock advances
  await page.getByTestId('sec-start').fill('0:03');
  await page.getByTestId('sec-end').fill('0:05');
  await page.getByTestId('play-section').click();
  await expect(page.getByTestId('loop-count')).toContainText(/Repeats: [1-9]/, { timeout: 30_000 });
  const now = await t();
  expect(now).toBeGreaterThanOrEqual(2.5);
  expect(now).toBeLessThanOrEqual(5.6);
});
