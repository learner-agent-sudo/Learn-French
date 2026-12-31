import { readFileSync } from 'node:fs';
import { expect, expectAccessible, test } from './watch.js';

const read = (name) => JSON.parse(readFileSync(new URL(`../../site/units/${name}.json`, import.meta.url), 'utf8'));
const units = read('index');

for (const colorScheme of ['light', 'dark']) {
  test.describe(`${colorScheme} colours`, () => {
    test.use({ colorScheme });

    test('the home screen shows all units and is accessible', async ({ page }) => {
      await page.goto('./');
      await expect(page.getByRole('heading', { level: 1, name: 'Learn French' })).toBeVisible();
      await expect(page.getByRole('region', { name: 'Bonjour !' })).toBeVisible();
      await expect(page.getByRole('listitem')).toHaveCount(units.length - 1); // the unit in use is the open notebook
      await expect(page.getByRole('region', { name: 'More units' }).getByRole('link')).toHaveCount(units.filter(({ ready }) => ready).length - 1);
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

for (const colorScheme of ['light', 'dark']) {
  test(`the grammar page has every rule and verb table, and is accessible in ${colorScheme} colours`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.goto('./');
    await page.getByRole('link', { name: 'Grammar', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Grammar' })).toBeFocused();
    const notebooks = page.locator('details.by-unit');
    await expect(notebooks).toHaveCount(units.filter(({ ready }) => ready).length);
    await expect(notebooks.first(), 'the unit in use is open').toHaveAttribute('open', '');
    await page.getByText('Unit 2: Je m’appelle…').click();
    await expect(notebooks.nth(1).getByRole('button', { name: 'Listen to “Nous sommes”' })).toBeVisible();
    await expectAccessible(page);
  });
}

for (const [name, options] of [['in light colours', {}], ['in dark colours', { colorScheme: 'dark' }], ['on a very small screen', { viewport: { width: 320, height: 568 } }]]) {
  test.describe(name, () => {
    test.use(options);
    test('the page with all conversations opens from the first screen, and leads to each of them', async ({ page }) => {
      const spoken = units.filter(({ id, ready }) => ready && read(id).conversation);
      await page.addInitScript((lessons) => localStorage.setItem('learn-french', JSON.stringify({ version: 1, lessons, log: [], session: null, quiet: false })), { [`${spoken[1].id}/conversation`]: 1 });
      await page.goto('./');
      await page.getByRole('link', { name: 'Conversations', exact: true }).click();
      await expect(page.getByRole('heading', { level: 1, name: 'Conversations' })).toBeFocused();
      await expect(page).toHaveTitle('Conversations');
      const links = page.getByRole('main').getByRole('listitem').getByRole('link');
      await expect(links).toHaveCount(spoken.length);
      for (const [index, { id, number }] of spoken.entries()) {
        const link = links.nth(index);
        await expect(link).toContainText(`Unit ${number}, with `);
        await expect(link).toHaveAttribute('href', `#/unit/${id}/conversation`);
        await link.scrollIntoViewIfNeeded();
        await expect.poll(() => link.locator('img').evaluate((picture) => picture.naturalWidth), `the picture of unit ${number}`).toBeGreaterThan(0);
      }
      await expect(links.first()).toContainText('8 minutes');
      await expect(links.nth(2), 'people without a name').toContainText('with Virginie and a baker');
      await expect(links.nth(1)).toContainText('Done');
      await expectAccessible(page);
      await links.first().click();
      await expect(page.getByRole('heading', { level: 1, name: 'Conversation', exact: true })).toBeFocused();
    });
  });
}

for (const colorScheme of ['light', 'dark']) {
  test(`the page about phones is accessible in ${colorScheme} colours`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.goto('./');
    await page.getByRole('link', { name: 'Put this app on your phone' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Put this app on your phone' })).toBeFocused();
    await expectAccessible(page);
  });
}

test('an app that is already on the Home Screen does not offer to go there', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true }));
  await page.goto('./');
  await expect(page.getByRole('link', { name: 'About this app' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Put this app on your phone' })).toBeHidden();
});

test('the browser accepts the description of the app', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'only Chromium reports on it');
  await page.goto('./');
  const devtools = await page.context().newCDPSession(page);
  const { url, errors } = await devtools.send('Page.getAppManifest');
  expect(url).toContain('app.webmanifest');
  expect(errors).toEqual([]);
  const { installabilityErrors } = await devtools.send('Page.getInstallabilityErrors');
  // tests run in a private window, where no app can be installed; nothing else may be wrong
  expect(installabilityErrors.map((error) => error.errorId).filter((error) => error !== 'in-incognito')).toEqual([]);
});

test('the pages fit a very small screen', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  for (const address of ['./', './#/about', './#/phone', './#/grammar', './#/unit/02-je-mappelle']) {
    await page.goto(address);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expectAccessible(page);
  }
});

test('an unknown address shows the home screen', async ({ page }) => {
  await page.goto('./#/nothing-here');
  await expect(page.getByRole('heading', { level: 1, name: 'Learn French' })).toBeVisible();
});
