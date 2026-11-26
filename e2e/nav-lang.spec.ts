import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('vocalis.v1')) {
      localStorage.setItem('vocalis.v1', JSON.stringify({ version: 1, onboarded: true, profile: { name: 'Tester', homeMidi: 57, tonicMidi: 57, range: { lowMidi: 50, highMidi: 66, measuredAt: Date.now() } } }));
    }
  });
});

test('back and forward move between the screens you visited', async ({ page }) => {
  await page.goto('/#/home');
  await page.getByTestId('nav-learn').click();
  await expect(page).toHaveURL(/#\/learn$/);
  await page.getByTestId('concept-c-sound').click();
  await expect(page).toHaveURL(/#\/learn\/concept\/c-sound$/);
  await page.getByTestId('nav-back').click();
  await expect(page).toHaveURL(/#\/learn$/);
  await page.getByTestId('nav-back').click();
  await expect(page).toHaveURL(/#\/home$/);
  await page.getByTestId('nav-forward').click();
  await expect(page).toHaveURL(/#\/learn$/);
});

test('Telugu and Kannada explanations can be switched on and off, separately, and are remembered', async ({ page }) => {
  await page.goto('/#/learn/concept/c-sound');
  await expect(page.getByTestId('explain')).toHaveCount(0); // off by default
  await page.getByTestId('xlang-te').click();
  await expect(page.locator('.explain-line[lang="te"]').first()).toBeVisible();
  await expect(page.locator('.explain-line[lang="kn"]')).toHaveCount(0);
  await page.getByTestId('xlang-kn').click();
  await expect(page.locator('.explain-line[lang="kn"]').first()).toBeVisible();
  await page.getByTestId('xlang-te').click(); // Telugu off, Kannada stays
  await expect(page.locator('.explain-line[lang="te"]')).toHaveCount(0);
  await page.reload();
  await expect(page.locator('.explain-line[lang="kn"]').first()).toBeVisible();
  // The same switch is in Settings.
  await page.getByTestId('nav-settings').click();
  await expect(page.getByTestId('set-lang-kn')).toBeChecked();
  await page.getByTestId('set-lang-kn').uncheck();
  await page.goto('/#/learn/b01');
  await expect(page.getByTestId('explain')).toHaveCount(0);
});
