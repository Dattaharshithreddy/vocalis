/**
 * Song Learning Studio browser tests with a MOCKED YouTube IFrame API (see fixtures/fake-youtube-api.js).
 * These verify Vocalis's own behaviour deterministically. Real YouTube playback is tested separately
 * in e2e-real/ (npm run test:e2e:real) because it depends on the network and on YouTube.
 */
import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const FAKE_API = readFileSync(resolve('e2e/fixtures/fake-youtube-api.js'), 'utf8');
const PNG_1PX = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');
const ID = 'dQw4w9WgXcQ';

async function setup(page: Page, opts: { apiFails?: boolean; denyMic?: boolean } = {}) {
  await page.route('https://www.youtube.com/iframe_api', (r) => (opts.apiFails ? r.abort() : r.fulfill({ contentType: 'text/javascript', body: FAKE_API })));
  await page.route(/https:\/\/www\.youtube\.com\/oembed.*/, (r) => {
    const u = decodeURIComponent(r.request().url());
    if (u.includes('EMBEDBLOCK1')) return r.fulfill({ status: 401, body: 'Unauthorized' });
    if (u.includes('GONEVIDEO11')) return r.fulfill({ status: 404, body: 'Not Found' });
    return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ title: 'Test Telugu Song (official audio)', author_name: 'Test Channel' }) });
  });
  await page.route(/https:\/\/i\.ytimg\.com\/.*/, (r) => r.fulfill({ contentType: 'image/png', body: PNG_1PX }));
  await page.addInitScript((deny) => {
    if (!localStorage.getItem('vocalis.v1')) {
      localStorage.setItem('vocalis.v1', JSON.stringify({ version: 1, onboarded: true, profile: { name: 'Tester', homeMidi: 57, tonicMidi: 57, range: { lowMidi: 50, highMidi: 66, measuredAt: Date.now() } } }));
    }
    if (deny) navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('denied', 'NotAllowedError'));
  }, !!opts.denyMic);
}

async function openSong(page: Page, url: string, name = '') {
  await page.goto('/#/songs');
  if (name) await page.getByTestId('yt-name').fill(name);
  await page.getByTestId('yt-url').fill(url);
  await page.getByTestId('yt-load').click();
}
const calls = (page: Page) => page.evaluate(() => (window as unknown as { __yt: { calls: unknown[][] } }).__yt.calls);
const time = async (page: Page) => Number((await page.getByTestId('yt-time').textContent())!.split('/')[0].trim().split(':').reduce((a, p) => a * 60 + Number(p), 0));

async function makeSection(page: Page, label: string, start: string, end: string) {
  await page.getByTestId('sec-label').fill(label);
  await page.getByTestId('sec-start').fill(start);
  await page.getByTestId('sec-end').fill(end);
  await page.getByTestId('save-section').click();
  await expect(page.getByTestId(`section-${label}`)).toBeVisible();
}

test('invalid and unsupported links are rejected with a clear reason', async ({ page }) => {
  await setup(page);
  await page.goto('/#/songs');
  await expect(page.getByTestId('learn-any')).toBeVisible();
  for (const [u, msg] of [['https://vimeo.com/123', /not a YouTube link/], ['https://www.youtube.com/@channel', /channel link/], ['https://youtu.be/short', /not valid/]] as const) {
    await page.getByTestId('yt-url').fill(u);
    await page.getByTestId('yt-load').click();
    await expect(page.getByTestId('yt-url-error')).toContainText(msg);
  }
  await expect(page).toHaveURL(/#\/songs$/);
});

test('paste a link → embedded player with metadata → play/pause, seek, speed, and the player options are privacy-friendly', async ({ page }) => {
  await setup(page);
  await openSong(page, `https://youtu.be/${ID}?si=share123`);
  await expect(page).toHaveURL(/#\/songs\/yt\//);
  await expect(page.locator('.fake-yt')).toBeVisible();
  await expect(page.getByRole('heading', { name: /Test Telugu Song/ })).toBeVisible(); // from (mocked) oEmbed
  await expect(page.getByText('Title from YouTube')).toBeVisible();
  const create = (await calls(page)).find((c) => c[0] === 'create')!;
  expect(create[1]).toBe(ID);
  expect(JSON.parse(create[2] as string)).toMatchObject({ playsinline: 1, autoplay: 0, rel: 0 });
  expect(create[3]).toContain('youtube-nocookie.com');
  expect((await calls(page)).some((c) => c[0] === 'play')).toBe(false); // no autoplay

  await page.getByTestId('yt-playpause').click();
  await expect.poll(() => time(page)).toBeGreaterThan(0.3);
  await page.getByTestId('yt-playpause').click(); // pause
  await expect(page.getByTestId('yt-playpause')).toContainText('Play');
  await page.getByRole('button', { name: 'Forward 5 seconds' }).click();
  expect((await calls(page)).filter((c) => c[0] === 'seek').length).toBeGreaterThan(0);
  await page.getByTestId('yt-rate').selectOption('0.75');
  expect((await calls(page)).some((c) => c[0] === 'rate' && c[1] === 0.75)).toBe(true);
});

test('choose a phrase: set start/end from the player, validate, play the section on repeat, save and restore after reload', async ({ page }) => {
  await setup(page);
  await openSong(page, `https://www.youtube.com/watch?v=${ID}`);
  await expect(page.locator('.fake-yt')).toBeVisible();
  // Validation
  await page.getByTestId('sec-start').fill('0:20');
  await page.getByTestId('sec-end').fill('0:15');
  await expect(page.getByTestId('sec-error')).toContainText('after the start');
  await expect(page.getByTestId('play-section')).toBeDisabled();
  // Set start from the player position
  await page.getByTestId('sec-start').fill('');
  await page.getByTestId('sec-end').fill('');
  await page.getByTestId('yt-playpause').click();
  await expect.poll(() => time(page)).toBeGreaterThan(0.5);
  await page.getByTestId('set-start').click();
  expect(Number(await page.getByTestId('sec-start').inputValue().then((v) => v.split(':')[1]))).toBeGreaterThan(0);
  await page.getByTestId('yt-playpause').click();
  // Precise section and repeat
  await page.getByTestId('sec-start').fill('0:10');
  await page.getByTestId('sec-end').fill('0:11.5');
  await page.getByTestId('play-section').click();
  await expect(page.getByTestId('loop-count')).toContainText(/Repeats: [2-9]/, { timeout: 15_000 });
  const seeks = (await calls(page)).filter((c) => c[0] === 'seek' && c[1] === 10);
  expect(seeks.length).toBeGreaterThanOrEqual(3); // initial seek + at least two wrap-arounds
  expect(await time(page)).toBeGreaterThanOrEqual(9.6);
  expect(await time(page)).toBeLessThanOrEqual(11.9);
  // Without repeat it pauses at the end
  await page.getByTestId('loop').uncheck();
  await page.getByTestId('play-section').click();
  await expect(page.getByTestId('yt-playpause')).toContainText('Play', { timeout: 5_000 });
  await makeSection(page, 'Pallavi line 1', '0:10', '0:11.5');
  await page.reload();
  await expect(page.getByTestId('section-Pallavi line 1')).toBeVisible();
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('vocalis.v1')!).ytSongs[0]);
  expect(stored.videoId).toBe(ID);
  expect(stored.sections[0]).toMatchObject({ label: 'Pallavi line 1', start: 10, end: 11.5, reference: null });
  expect(JSON.stringify(stored)).not.toMatch(/blob:|base64/);
});

test('the numbered steps are tappable shortcuts and explain what to do before a phrase exists', async ({ page }) => {
  await setup(page);
  await openSong(page, `https://youtu.be/${ID}`);
  await expect(page.locator('.fake-yt')).toBeVisible();
  await expect(page.getByTestId('flow-hint')).toContainText('Set start = now');
  await page.getByTestId('flow-5').click();
  await expect(page.getByTestId('flow-hint')).toContainText('Step 5 opens after you save a phrase');
  await makeSection(page, 'Line A', '0:10', '0:12');
  await page.getByTestId('flow-7').click();
  await expect(page.getByTestId('stab-coach')).toHaveAttribute('aria-selected', 'true');
  await page.getByTestId('flow-5').click();
  await expect(page.getByTestId('stab-practice')).toHaveAttribute('aria-selected', 'true');
  await page.getByTestId('flow-8').click();
  await expect(page.getByTestId('save-section')).toHaveText('Save section');
  await expect(page.getByTestId('sec-label')).toHaveValue('');
});

test('Mode A (no reference): measured voice feedback, honestly labelled; sing-along warns about speaker bleed', async ({ page }) => {
  await setup(page);
  await openSong(page, `https://www.youtube.com/watch?v=${ID}`, 'My Telugu song');
  await expect(page.locator('.fake-yt')).toBeVisible();
  await makeSection(page, 'Line 1', '0:10', '0:12.5');
  await expect(page.getByTestId('mode-banner')).toContainText('no reference melody');
  await expect(page.getByTestId('target-label')).toContainText('No reference melody');
  await page.getByTestId('listen').click(); // "Play section" plays the YouTube section
  await expect.poll(async () => (await calls(page)).some((c) => c[0] === 'seek' && c[1] === 10)).toBe(true);

  await page.getByTestId('record').click(); // Listen, then sing: video is paused while recording
  await expect(page.getByTestId('result')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId('result-headline')).toHaveText('Your voice in this section');
  await expect(page.getByTestId('result')).toContainText('Not scored — no reference melody');
  await expect(page.getByTestId('result')).toContainText('I cannot tell whether these were the song’s notes');
  await expect(page.getByTestId('result')).toContainText(/You sang between about A3/); // the fake microphone sings A3
  await expect(page.getByTestId('result')).toContainText('Measurement confidence: high');
  await expect(page.getByTestId('next-rec')).toContainText('Add the swaras or note names');

  await page.getByTestId('mode-along').check();
  await expect(page.getByTestId('bleed-warning')).toBeVisible();
  const before = (await calls(page)).length;
  await page.getByTestId('record').click();
  await expect.poll(async () => (await calls(page)).slice(before).some((c) => c[0] === 'play')).toBe(true); // video starts with the take
  await expect(page.getByTestId('result')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId('result')).toContainText('playing through your speakers');
  await expect(page.getByTestId('result')).toContainText('Measurement confidence: medium');
  expect((await calls(page)).slice(before).some((c) => c[0] === 'pause')).toBe(true); // and stops after it
  await expect(page.getByTestId('section-history').locator('li')).toHaveCount(2);
  const st = await page.evaluate(() => JSON.parse(localStorage.getItem('vocalis.v1')!));
  expect(st.skills.melody.attempts).toBe(0); // no-reference takes never change mastery
});

test('Mode B: a swara or note-name reference enables note-by-note comparison with its source shown', async ({ page }) => {
  await setup(page);
  await openSong(page, `https://www.youtube.com/watch?v=${ID}`);
  await expect(page.locator('.fake-yt')).toBeVisible();
  await makeSection(page, 'Line 1', '0:10', '0:14');
  await page.getByTestId('stab-reference').click();
  await page.getByTestId('ref-src-notes').click();
  await page.getByTestId('ref-text').fill('A3 A3 X5');
  await page.getByTestId('ref-rights').check();
  await page.getByTestId('save-reference').click();
  await expect(page.getByTestId('ref-error')).toContainText('not a note name');
  await page.getByTestId('ref-text').fill('A3 - A3 -');
  await page.getByTestId('save-reference').click();
  await expect(page.getByTestId('current-reference')).toContainText('Note names you entered');
  await page.getByTestId('stab-practice').click();
  await expect(page.getByTestId('mode-banner')).toContainText('Reference comparison is on');
  await expect(page.getByTestId('reference-source')).toContainText('Note names you entered');
  await expect(page.getByTestId('target-label')).toContainText('A3 A3');
  await page.getByTestId('record').click();
  await expect(page.getByTestId('result')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId('result').locator('.notes-table')).toBeVisible(); // per-note comparison
  await expect(page.getByTestId('result')).toContainText('notes were within');
  // Swara reference replaces it
  await page.getByTestId('stab-reference').click();
  await page.getByTestId('ref-src-swara').click();
  await page.getByTestId('ref-text').fill('S - S -');
  await page.getByTestId('save-reference').click();
  await expect(page.getByTestId('current-reference')).toContainText('Swara notation');
  await page.getByTestId('remove-reference').click();
  await page.getByTestId('stab-practice').click();
  await expect(page.getByTestId('mode-banner')).toContainText('no reference melody');
});

test('embedding disabled, missing video and blocked player script are explained; the song stays usable', async ({ page }) => {
  await setup(page);
  await openSong(page, 'https://www.youtube.com/watch?v=EMBEDBLOCK1', 'Official movie song');
  await expect(page.getByTestId('yt-error')).toContainText('does not allow this video to play inside other apps');
  await expect(page.getByTestId('yt-error').getByRole('link', { name: /Open on YouTube/ })).toHaveAttribute('href', /watch\?v=EMBEDBLOCK1/);
  await makeSection(page, 'Pallavi', '1:05', '1:12'); // still works with typed times
  await expect(page.getByTestId('play-section')).toBeDisabled();
  await page.goto('/#/songs');
  await expect(page.getByTestId('ytsong-EMBEDBLOCK1')).toContainText('embedding disabled');

  await openSong(page, 'https://www.youtube.com/watch?v=GONEVIDEO11');
  await expect(page.getByTestId('yt-error')).toContainText('Video not available');
});

test('player script that cannot load shows an error instead of hanging', async ({ page }) => {
  await setup(page, { apiFails: true });
  await openSong(page, `https://www.youtube.com/watch?v=${ID}`);
  await expect(page.getByTestId('yt-error')).toContainText('could not be loaded', { timeout: 20_000 });
});

test('microphone denied inside the studio is explained', async ({ page }) => {
  await setup(page, { denyMic: true });
  await openSong(page, `https://www.youtube.com/watch?v=${ID}`);
  await expect(page.locator('.fake-yt')).toBeVisible();
  await makeSection(page, 'Line 1', '0:10', '0:12');
  await page.getByTestId('record').click();
  await expect(page.getByTestId('mic-error')).toContainText('Microphone access was blocked');
});

test('Telugu/English teacher labels every answer by source and never invents notes', async ({ page }) => {
  await setup(page);
  await openSong(page, `https://www.youtube.com/watch?v=${ID}`);
  await expect(page.locator('.fake-yt')).toBeVisible();
  await makeSection(page, 'Pallavi line 1', '0:10', '0:14');
  await page.getByTestId('stab-words').click();
  await page.getByTestId('lyrics').fill('వెన్నెల పాట');
  await expect(page.getByTestId('translit')).toHaveText('vennela paaTa');
  await page.getByTestId('save-words').click();
  await page.getByTestId('stab-coach').click();
  await expect(page.getByTestId('lang-te')).toHaveClass(/on/); // a song added as Telugu opens the teacher in Telugu
  await page.getByTestId('lang-en').click();
  await page.getByTestId('sq-shape').click();
  await expect(page.getByTestId('ev-estimate').last()).toContainText('will not guess');
  await expect(page.getByTestId('ev-reference')).toHaveCount(0);
  await page.getByTestId('sq-pronounce').click();
  await expect(page.getByTestId('ev-lyrics').first()).toContainText('vennela paaTa');
  await expect(page.getByTestId('ev-lyrics').last()).toContainText('Retroflex sounds here (ట)');
  await page.getByTestId('lang-te').click();
  await page.getByTestId('sq-pallavi').click();
  await expect(page.locator('.ev-general').last()).toContainText('పల్లవి');
  await page.getByTestId('teacher-input').fill('my throat hurts on the high note');
  await page.getByTestId('teacher-input').press('Enter');
  await expect(page.getByTestId('ev-safety').last()).toContainText(/ENT/);
});

test('studio layout works on a phone screen without sideways scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await setup(page);
  await openSong(page, `https://www.youtube.com/watch?v=${ID}`);
  await expect(page.locator('.fake-yt')).toBeVisible();
  await makeSection(page, 'Line 1', '0:10', '0:12');
  for (const route of ['songs', null]) {
    if (route) await page.goto(`/#/${route}`); else await page.goBack();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(1);
  }
  const box = await page.locator('.yt-wrap').boundingBox();
  expect(box!.width).toBeGreaterThan(300);
  expect(Math.abs(box!.width / box!.height - 16 / 9)).toBeLessThan(0.05);
});

test('notes from an audio file: the real model drafts the melody, which can be used as the reference', async ({ page }) => {
  test.setTimeout(240_000);
  await setup(page);
  await openSong(page, `https://youtu.be/${ID}`);
  await expect(page.locator('.fake-yt')).toBeVisible();
  await makeSection(page, 'Line 1', '0:00', '0:03.8');
  await page.getByTestId('stab-reference').click();
  await page.getByTestId('notes-from-audio').locator('summary').click();
  await page.getByTestId('notes-from-audio').getByRole('checkbox').uncheck(); // the file is not the video's recording
  await page.getByTestId('nfa-input').setInputFiles('e2e/fixtures/melody.wav');
  await expect(page.getByTestId('nfa-draft')).toContainText('A3', { timeout: 180_000 });
  await expect(page.getByTestId('nfa-draft')).toContainText(/A3 .*C4 .*D4 .*E4 .*D4 .*C4/);
  await page.getByTestId('nfa-use').click();
  await expect(page.getByTestId('current-reference')).toContainText('Extracted from your audio file');
});

test('notes through the microphone: the section plays aloud and the heard melody becomes a draft', async ({ page }) => {
  test.setTimeout(240_000);
  await setup(page);
  await openSong(page, `https://youtu.be/${ID}`);
  await expect(page.locator('.fake-yt')).toBeVisible();
  await makeSection(page, 'Line 1', '0:10', '0:16');
  await page.getByTestId('stab-reference').click();
  await page.getByTestId('notes-from-audio').locator('summary').click();
  await page.getByTestId('nfa-mic').click(); // the fake microphone "hears" a sung A3 (2.6 s on, 1.4 s off)
  await expect(page.getByTestId('nfa-draft')).toContainText('A3', { timeout: 180_000 });
  expect((await calls(page)).some((c) => c[0] === 'play')).toBe(true); // the section was played aloud
});
