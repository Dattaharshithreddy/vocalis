import { expect, test, type Page } from '@playwright/test';

/** Start as a returning learner whose measured home note is `homeMidi` (57 = A3, the note the fake mic sings). */
async function seed(page: Page, homeMidi: number) {
  await page.addInitScript((home) => {
    if (localStorage.getItem('vocalis.v1')) return; // keep data across reloads within a test
    localStorage.setItem('vocalis.v1', JSON.stringify({
      version: 1, onboarded: true,
      profile: { name: 'Tester', homeMidi: home, range: { lowMidi: home - 7, highMidi: home + 9, measuredAt: Date.now() } },
    }));
  }, homeMidi);
}

const score = async (page: Page) => Number((await page.locator('[data-testid=result] svg.ring').getAttribute('aria-label'))?.match(/Score (\d+)/)?.[1] ?? NaN);

async function recordTake(page: Page) {
  await page.getByTestId('record').click();
  await expect(page.getByTestId('result')).toBeVisible({ timeout: 60_000 });
}

test('onboarding: questions, microphone, range check, then progress survives a reload', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /singing teacher/i })).toBeVisible();
  await page.getByTestId('name').fill('Asha');
  await page.getByTestId('ob-next').click();
  await page.getByRole('button', { name: 'Complete beginner' }).click();
  await page.getByRole('button', { name: 'Telugu film songs' }).click();
  await page.getByRole('button', { name: '10 min' }).click();
  await page.getByTestId('ob-next').click();
  await page.getByTestId('ob-next').click(); // start the baseline check
  await expect(page.getByText('Baseline check 1 of 5')).toBeVisible();
  await expect(page.getByTestId('assess-next')).toBeDisabled();
  await recordTake(page); // real mic pipeline, fed by the fake device
  await expect(page.getByTestId('result-headline')).toHaveText('Comfortable notes recorded');
  await page.getByTestId('assess-next').click();
  for (let i = 0; i < 4; i++) await page.getByTestId('skip-step').click();
  await expect(page.getByText(/Comfortable notes:.*A3/)).toBeVisible(); // measured, not assumed
  await page.getByTestId('finish-onboarding').click();
  await expect(page.getByText(/Good (morning|afternoon|evening), Asha/)).toBeVisible();
  await expect(page.getByRole('heading', { name: /stage 1: Foundations/ })).toBeVisible(); // absolute beginner starts at the start
  await expect(page.getByTestId('start-practice')).toBeVisible();

  await page.reload(); // "application restart"
  await expect(page.getByTestId('start-practice')).toBeVisible();
  await page.getByTestId('nav-progress').click();
  await expect(page.getByText('exercises completed')).toBeVisible();
  await expect(page.getByRole('cell', { name: 'Find your comfortable notes' })).toBeVisible();
});

test('skipping the check assumes nothing: the first pitch exercise asks for a range check', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('ob-next').click();
  await page.getByTestId('ob-next').click();
  await page.getByTestId('skip-assessment').click();
  await page.getByTestId('start-practice').click();
  await expect(page.getByRole('heading', { name: 'Find your comfortable notes' })).toBeVisible();
});

test('practice: reference tone, live pitch, accurate take passes, retry is compared, history persists', async ({ page }) => {
  await seed(page, 57);
  await page.goto('/#/studio');
  await page.getByRole('button', { name: /Pitch matching/ }).click();
  await expect(page.getByTestId('target-label')).toContainText('A3');
  await expect(page.getByTestId('target-label')).toContainText('220.0 Hz');

  await page.getByTestId('listen').click(); // real Web Audio playback
  await expect(page.getByTestId('listen')).toContainText('Playing');

  await page.getByTestId('record').click();
  await expect(page.getByTestId('live-note')).toHaveText('A3', { timeout: 30_000 }); // live detection of the sung note
  await expect(page.getByTestId('result')).toBeVisible({ timeout: 60_000 });
  const first = await score(page);
  expect(first).toBeGreaterThanOrEqual(80);
  await expect(page.getByTestId('result')).toContainText('Passed');
  await expect(page.getByTestId('result')).toContainText('Your target was A3');
  await expect(page.getByTestId('playback')).toHaveAttribute('src', /^blob:/); // the take can be replayed

  await recordTake(page); // "Try again"
  await expect(page.getByTestId('result')).toContainText('Compared with your previous try');

  await page.reload();
  await page.getByTestId('nav-progress').click();
  await expect(page.getByRole('cell', { name: 'Match your home note' })).toHaveCount(2);
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('vocalis.v1')!));
  expect(stored.attempts).toHaveLength(2);
  expect(stored.skills.pitch.attempts).toBe(2);
  expect(JSON.stringify(stored)).not.toContain('blob:'); // no audio persisted
});

test('practice: a wrong note is measured as wrong and does not pass', async ({ page }) => {
  await seed(page, 60); // target C4, but the "singer" produces A3 — three semitones flat
  await page.goto('/#/studio');
  await page.getByRole('button', { name: /Pitch matching/ }).click();
  await expect(page.getByTestId('target-label')).toContainText('C4');
  await recordTake(page);
  await expect(page.getByTestId('result')).toContainText('Not yet passing');
  await expect(page.getByTestId('result-headline')).toHaveText('Below the target note');
  await expect(page.getByTestId('result')).toContainText('closer to A3');
  expect(await score(page)).toBeLessThan(40);
});

test('microphone permission denied is explained and the app keeps working', async ({ page }) => {
  await seed(page, 57);
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('Permission denied', 'NotAllowedError'));
  });
  await page.goto('/#/studio');
  await page.getByRole('button', { name: /Pitch matching/ }).click();
  await page.getByTestId('record').click();
  await expect(page.getByTestId('mic-error')).toContainText('Microphone access was blocked');
  await expect(page.getByTestId('record')).toBeEnabled(); // can retry after fixing the permission
  await page.getByTestId('listen').click();
  await expect(page.getByTestId('listen')).toContainText('Playing');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('vocalis.v1')!).attempts ?? [])).toHaveLength(0);
});

test('no microphone / unsupported browser are handled', async ({ page }) => {
  await seed(page, 57);
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('none', 'NotFoundError'));
  });
  await page.goto('/#/studio');
  await page.getByRole('button', { name: /Pitch matching/ }).click();
  await page.getByTestId('record').click();
  await expect(page.getByTestId('mic-error')).toContainText('No microphone was found');
  await page.evaluate(() => Object.defineProperty(navigator, 'mediaDevices', { value: undefined, configurable: true }));
  await page.getByTestId('record').click();
  await expect(page.getByTestId('mic-error')).toContainText('does not support microphone capture');
});

test('lessons, songs, coach and settings work end to end', async ({ page }) => {
  await seed(page, 57);
  await page.goto('/#/learn');
  await page.getByTestId('tab-beginner').click();
  await page.getByTestId('lesson-b02').click();
  await expect(page.getByRole('heading', { name: 'Matching a single note' })).toBeVisible();
  await expect(page.getByText('0/3 passed')).toBeVisible();
  await recordTake(page); // lesson exercise through the real pipeline
  await expect(page.getByText('1/3 passed')).toBeVisible();

  await page.getByTestId('nav-songs').click();
  await page.getByTestId('swara-input').fill("S R G P\nP G R S");
  await page.getByTestId('rights').check();
  await page.getByTestId('add-swara').click();
  await expect(page.getByTestId('phrase-1')).toBeVisible();
  await expect(page.getByTestId('target-label')).toContainText('S R G P');
  await page.goto('/#/songs/vennela-paata');
  await expect(page.getByRole('heading', { name: /Vennela Paata/, level: 1 })).toBeVisible();

  await page.getByTestId('nav-coach').click();
  await page.getByTestId('coach-input').fill('My throat hurts when I sing');
  await page.getByTestId('coach-send').click();
  await expect(page.locator('.msg.coach').last()).toContainText('Please stop singing for now');
  await page.getByTestId('share-history').check();
  await page.getByRole('button', { name: 'Explain my last take' }).click();
  await expect(page.locator('.msg.coach').last()).toContainText('Match your home note');

  await page.getByTestId('nav-settings').click();
  await page.getByTestId('theme-light').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
});

test('zero-to-master: concept lesson with demo and quiz, ear game, journey advances', async ({ page }) => {
  await seed(page, 57);
  await page.goto('/#/home');
  await page.getByTestId('home-next').click(); // journey starts at concept 1
  await expect(page.getByRole('heading', { name: 'What is sound?', level: 1 })).toBeVisible();
  await page.getByRole('button', { name: /Play: Low \(110 Hz\)/ }).click();
  await page.getByTestId('q0-o0').click(); // wrong
  await expect(page.getByText('Not quite')).toBeVisible();
  await page.getByTestId('q0-o1').click();
  await page.getByTestId('q1-o0').click();
  await expect(page.getByText('Concept learned')).toBeVisible();
  await page.getByTestId('concept-next').click();
  await expect(page.getByRole('heading', { name: 'Pitch: high and low', level: 1 })).toBeVisible();

  await page.goto('/#/learn/ear/higher-lower');
  await page.getByTestId('ear-start').click();
  for (let i = 0; i < 10; i++) {
    await page.getByTestId('ear-opt-0').click();
    await page.getByTestId('ear-next').click();
  }
  await expect(page.locator('.big-score')).toBeVisible();
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('vocalis.v1')!));
  expect(stored.concepts['c-sound'].done).toBe(true);
  expect(stored.ear['higher-lower'].plays).toBe(1);

  await page.goto('/#/learn');
  await expect(page.locator('.jstage').first()).toContainText('1/');
  await page.getByTestId('tab-mastery').click();
  await expect(page.getByTestId('lesson-m01')).toBeVisible();
});

test('phone-sized layout: navigation reachable and no sideways scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await seed(page, 57);
  for (const route of ['home', 'learn', 'learn/b04', 'learn/concept/c-indian', 'learn/ear/intervals-all', 'studio', 'songs', 'songs/twinkle', 'progress', 'coach', 'settings']) {
    await page.goto(`/#/${route}`);
    await expect(page.getByTestId('nav-studio')).toBeInViewport();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, `horizontal overflow on ${route}`).toBeLessThanOrEqual(1);
  }
  await page.goto('/#/studio');
  const box = await page.getByTestId('record').boundingBox();
  expect(box!.height).toBeGreaterThanOrEqual(48); // large touch target
});
