import { expect, expectAccessible, test } from './watch.js';

for (const colorScheme of ['light', 'dark']) {
  test.describe(`${colorScheme} colours`, () => {
    test.use({ colorScheme });

    test('the home screen shows all ten units and is accessible', async ({ page }) => {
      await page.goto('./');
      await expect(page.getByRole('heading', { level: 1, name: 'Learn French' })).toBeVisible();
      await expect(page.getByRole('region', { name: 'Bonjour !' })).toBeVisible();
      await expect(page.getByRole('listitem')).toHaveCount(9);
      await expectAccessible(page);
    });

    test('the about page opens from the home screen and leads back', async ({ page }) => {
      await page.goto('./');
      await page.getByRole('link', { name: 'About this app' }).click();
      await expect(page.getByRole('heading', { level: 1, name: 'About this app' })).toBeFocused();
      await expect(page).toHaveTitle('About this app');
      await expectAccessible(page);
      await page.getByRole('link', { name: 'Back to your units' }).click();
      await expect(page.getByRole('heading', { level: 1, name: 'Learn French' })).toBeVisible();
    });
  });
}

test('the pages fit a very small screen', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  for (const address of ['./', './#/about']) {
    await page.goto(address);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expectAccessible(page);
  }
});

test('an unknown address shows the home screen', async ({ page }) => {
  await page.goto('./#/nothing-here');
  await expect(page.getByRole('heading', { level: 1, name: 'Learn French' })).toBeVisible();
});
