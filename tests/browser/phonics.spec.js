// Phonics: the boxes that show which letters write which sound, on their card and in their exercise.
import { check, heard, listenIn, saved, startAt, stepAt, unit, verdict } from './learner.js';
import { expect, test } from './watch.js';

const button = (page, name) => page.getByRole('button', { name, exact: true });
const letter = (page, name) => page.getByRole('group', { name: 'Letters' }).getByRole('button', { name, exact: true });
const box = (page, number) => page.locator('.in-box').nth(number - 1);

test.describe('the card', () => {
  test('says the word slowly, and each box lights up in its turn', async ({ page }) => {
    await listenIn(page);
    await page.addInitScript(() => {
      window.lit = [];
      new MutationObserver((changes) => {
        for (const { target } of changes) if (target.hasAttribute('data-lit')) window.lit.push(target.querySelector('.in-box').textContent);
      }).observe(document, { subtree: true, attributeFilter: ['data-lit'] });
    });
    await startAt(page, 1, stepAt(1, 'match') + 1);
    await button(page, 'Slowly').click();
    await expect.poll(() => heard(page)).toContain('bonjour-slow.mp3');
    await expect.poll(() => page.evaluate(() => [...new Set(window.lit)])).toEqual(['b', 'on', 'j', 'ou', 'r']);
    await expect(page.locator('[data-lit]'), 'the lights go out at the end').toHaveCount(0);
  });

  test('lets the learner hear one sound, and says what it is like', async ({ page }) => {
    await listenIn(page);
    await startAt(page, 1, stepAt(1, 'sounds', 'bonjour'));
    await button(page, 'Sound 2').click();
    await expect.poll(async () => (await heard(page)).at(-1)).toBe('on.mp3');
    await expect(page.locator('.boxes').getByRole('status')).toHaveText('Like “oh” through your nose.');
    await page.getByRole('list', { name: 'New letters' }).getByRole('button', { name: 'Listen to “j”' }).click();
    await expect.poll(async () => (await heard(page)).at(-1)).toBe('j.mp3');
  });
});

test.describe('letters in boxes', () => {
  test('a letter says its sound and goes to the next empty box, and can be taken back', async ({ page }) => {
    await listenIn(page);
    await startAt(page, 1, stepAt(1, 'boxes', 'bonjour'));
    await letter(page, 'b').click();
    await expect.poll(async () => (await heard(page)).at(-1)).toBe('b.mp3');
    await letter(page, 'u').click();
    await expect(box(page, 2)).toHaveText('Sound 2: u');
    await expect(button(page, 'Check')).toBeDisabled();
    await box(page, 2).click(); // wrong: take it back
    await expect(box(page, 2)).toHaveText('Sound 2: empty');
    await letter(page, 'on').click();
    await box(page, 5).click(); // the boxes can be filled in any order
    await letter(page, 'r').click();
    await letter(page, 'j').click();
    await letter(page, 'ou').click();
    await expect(letter(page, 'u'), 'all boxes are full').toBeDisabled();
    await check(page);
    await expect(verdict(page)).toHaveAttribute('data-verdict', 'right');
    expect((await saved(page)).log.map((entry) => entry.slice(1))).toEqual([[`${unit.id}/bonjour`, 'boxes', 1]]);
  });

  test('a wrong letter is explained by its sound', async ({ page }) => {
    await startAt(page, 1, stepAt(1, 'boxes', 'bonjour'));
    for (const one of ['b', 'on', 'j', 'u', 'r']) await letter(page, one).click();
    await check(page);
    await expect(verdict(page)).toHaveAttribute('data-verdict', 'wrong');
    await expect(page.locator('.notes li')).toHaveText(['u sounds like “ee” with round lips. Here you hear “oo”, as in “soup”: ou.']);
    await expect(page.locator('.should-be')).toHaveText(['ou']);
  });

  test('a letter with the right sound, but not the right one here, is explained as well', async ({ page }) => {
    await startAt(page, 2, stepAt(2, 'boxes', 'merci'));
    for (const one of ['m', 'e', 'r', 's', 'i']) await letter(page, one).click();
    await check(page);
    await expect(page.locator('.notes li')).toHaveText(['s has the right sound, but here it is written c. That is how a c sounds before e, i and y.']);
  });

  test('“I don’t know” fills the boxes', async ({ page }) => {
    await startAt(page, 1, stepAt(1, 'boxes', 'salut'));
    await letter(page, 's').click();
    await button(page, 'I don’t know').click();
    await expect(page.locator('.in-box b')).toHaveText(['s', 'a', 'l', 'u', 't']);
  });

  test('nothing is said while sound is off, except what the learner asks for', async ({ page }) => {
    await listenIn(page);
    await startAt(page, 1, stepAt(1, 'boxes', 'bonjour'), { quiet: true });
    await letter(page, 'b').click();
    await expect(box(page, 1)).toHaveText('Sound 1: b');
    await button(page, 'Sound 2').click();
    await expect.poll(() => heard(page)).toEqual(['on.mp3']);
  });
});
