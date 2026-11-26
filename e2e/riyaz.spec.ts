import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('vocalis.v1')) {
      localStorage.setItem('vocalis.v1', JSON.stringify({ version: 1, onboarded: true, profile: { name: 'Tester', homeMidi: 57, tonicMidi: 50, range: { lowMidi: 45, highMidi: 62, measuredAt: Date.now() } } }));
    }
  });
});

test('Riyaz room: tanpura plays and stops, tala keeper counts Adi tala, warm-up guides, tuner listens', async ({ page }) => {
  await page.goto('/#/riyaz');
  await expect(page.getByRole('heading', { name: 'Riyaz room' })).toBeVisible();
  await page.getByTestId('tanpura-toggle').click();
  await expect(page.getByTestId('tanpura-toggle')).toContainText('Stop');
  await page.getByTestId('tanpura-toggle').click();
  await expect(page.getByTestId('tanpura-toggle')).toContainText('Start');
  await page.getByTestId('tala-start').click();
  await expect(page.getByTestId('tala-now')).toContainText(/^\d: /);
  await page.getByTestId('warmup-start').click();
  await expect(page.getByTestId('warmup')).toContainText('Step 1 of 6');
  await page.getByTestId('tuner-start').click();
  await expect(page.getByTestId('tuner-swara')).toBeVisible();
});

test('Carnatic path, weekly plan, reminder and coach-server settings are reachable', async ({ page }) => {
  await page.goto('/#/home');
  await expect(page.getByTestId('week-plan')).toBeVisible();
  await page.goto('/#/learn');
  await page.getByTestId('tab-carnatic').click();
  await expect(page.getByTestId('lesson-c02')).toContainText('Sarali varisai 1–4');
  await page.getByTestId('lesson-c06').click();
  await expect(page.getByRole('heading', { name: /Mohanam, Shankarabharanam, Kalyani/ })).toBeVisible();
  await page.goto('/#/settings');
  await page.getByTestId('reminder-on').check();
  await expect(page.getByTestId('reminder-time')).toHaveValue('19:00');
  await page.getByTestId('coach-server-addr').fill('http://example.com');
  await page.getByTestId('coach-server-save').click();
  await expect(page.getByTestId('coach-server')).toContainText('https://');
  await page.getByTestId('gamaka-tolerant').check();
  const st = await page.evaluate(() => JSON.parse(localStorage.getItem('vocalis.v1')!).settings);
  expect(st.gamakaTolerant).toBe(true);
  expect(st.reminderTime).toBe('19:00');
  expect(st.coachServer ?? null).toBeNull();
});

test('gamaka check, delay calibration and sync key setup are present and safe', async ({ page }) => {
  await page.goto('/#/riyaz');
  await expect(page.getByTestId('gamaka-card')).toBeVisible();
  await expect(page.getByTestId('gamaka-rec-me')).toBeDisabled(); // nothing to compare with until the teacher's phrase is recorded
  await page.goto('/#/settings');
  await expect(page.getByTestId('latency-card')).toContainText('not measured');
  await page.getByTestId('sync-new').click();
  await expect(page.getByTestId('sync-key')).toContainText('•');
  await expect(page.getByTestId('sync-msg')).toBeVisible(); // no server configured here: an honest error, not a fake success
  const st = await page.evaluate(() => JSON.parse(localStorage.getItem('vocalis.v1')!).settings);
  expect(st.syncKey).toMatch(/^[A-Z2-9]{5}(-[A-Z2-9]{5}){5}$/);
});
