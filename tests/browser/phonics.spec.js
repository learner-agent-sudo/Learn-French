// Phonics: the boxes that show which letters write which sound, on their card, in their exercise and as help for a dictation.
import { boxesOf, recordingOf } from '../../site/app/letters.js';
import { check, heard, learnerOf, listenIn, ready, saved, startAt, stepAt, unit, verdict } from './learner.js';
import { expect, expectAccessible, test } from './watch.js';

const button = (page, name) => page.getByRole('button', { name, exact: true });
const letter = (page, name) => page.getByRole('group', { name: 'Letters' }).getByRole('button', { name, exact: true });
const box = (page, number) => page.locator('.in-box').nth(number - 1);

test.describe('the card', () => {
  /** Notes every box that lights up. */
  const watchLights = (page) => page.addInitScript(() => {
    window.lit = [];
    new MutationObserver((changes) => {
      for (const { target } of changes) if (target.hasAttribute('data-lit')) window.lit.push(target.querySelector('.in-box').textContent);
    }).observe(document, { subtree: true, attributeFilter: ['data-lit'] });
  });

  test('says the word slowly, and each box lights up in its turn', async ({ page }) => {
    await listenIn(page);
    await watchLights(page);
    await startAt(page, 1, stepAt(1, 'match') + 1);
    await button(page, 'Slowly').click();
    await expect.poll(() => heard(page)).toContain('bonjour-slow.mp3');
    await expect.poll(() => page.evaluate(() => [...new Set(window.lit)])).toEqual(['b', 'on', 'j', 'ou', 'r']);
    await expect(page.locator('[data-lit]'), 'the lights go out at the end').toHaveCount(0);
  });

  test('on a busy phone, time jumps, and still no box is skipped', async ({ page }) => {
    await watchLights(page);
    await page.addInitScript(() => {
      const moments = [0.4, 0.41, 0.8, 0.81, 0.95]; // "b" ends at 0.31, and "j" at 0.69
      Object.defineProperty(HTMLMediaElement.prototype, 'currentTime', { get: () => (moments.length > 1 ? moments.shift() : moments[0]) });
    });
    await startAt(page, 1, stepAt(1, 'sounds', 'bonjour'), { quiet: true }); // or else, now and then, the card plays by itself before the tap
    await button(page, 'Slowly').click();
    await expect.poll(() => page.evaluate(() => window.lit)).toEqual(['b', 'on', 'j', 'ou', 'r']);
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
    expect((await saved(page)).log.map((entry) => entry.slice(1))).toEqual([`${unit.id}/bonjour`, 'letters/on', 'letters/j', 'letters/ou', 'letters/r'].map((name) => [name, 'boxes', 1]));
  });

  test('a wrong letter is explained by its sound', async ({ page }) => {
    await startAt(page, 1, stepAt(1, 'boxes', 'bonjour'));
    for (const one of ['b', 'on', 'j', 'u', 'r']) await letter(page, one).click();
    await check(page);
    await expect(verdict(page)).toHaveAttribute('data-verdict', 'wrong');
    await expect(page.locator('.notes li')).toHaveText(['u sounds like “ee” with round lips. Here you hear “oo”, as in “soup”: ou.']);
    await expect(page.locator('.should-be')).toHaveText(['ou']);
    const { log } = await saved(page);
    expect(log.filter(([, , , result]) => result === 0).map(([, name]) => name), 'the quiz will ask for this one first').toEqual([`${unit.id}/bonjour`, 'letters/ou']);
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

test.describe('help while writing', () => {
  const open = async (page, state) => {
    await startAt(page, 1, stepAt(1, 'write', 'bonjour'), state);
    await button(page, 'Help').click();
  };
  const result = async (page) => (await saved(page)).log.at(-1).slice(1);

  test('hearing the sounds one by one is free, and leaves the cursor in the word', async ({ page }) => {
    await listenIn(page);
    await open(page);
    await expect(page.getByRole('textbox'), 'or the keyboard of a phone would close').toBeFocused();
    await button(page, 'Sound 4').click();
    await expect.poll(async () => (await heard(page)).at(-1)).toBe('ou.mp3');
    await expect(page.locator('.boxes').getByRole('status')).toHaveText('Like “oo”, as in “soup”.');
    await expect(page.locator('.in-box b'), 'the letters are not given away').toHaveCount(0);
    await expect(page.getByRole('textbox')).toBeFocused();
    await page.keyboard.type('bonjour');
    await page.keyboard.press('Enter');
    await expect(verdict(page)).toHaveAttribute('data-verdict', 'right');
    expect(await result(page)).toEqual([`${unit.id}/bonjour`, 'write', 1]);
    await expect(page.locator('.in-box b'), 'now they can be compared').toHaveText(['b', 'on', 'j', 'ou', 'r']);
  });

  test('looking at letters counts as help', async ({ page }) => {
    await open(page);
    await button(page, 'Sound 2: show its letters').click();
    await expect(box(page, 2)).toHaveText('Sound 2: on');
    await expect(box(page, 3)).toHaveText('Sound 3: show its letters?');
    await expect(page.getByRole('textbox')).toBeFocused();
    await page.getByRole('textbox').fill('bonjour');
    await check(page);
    await expect(verdict(page)).toHaveAttribute('data-verdict', 'right');
    expect(await result(page)).toEqual([`${unit.id}/bonjour`, 'write', 0.5]);
    expect((await saved(page)).session.first).toBe(0);
  });

  test('after a mistake, all letters are shown in their boxes', async ({ page }) => {
    await startAt(page, 1, stepAt(1, 'write', 'bonjour'));
    await expect(page.locator('.boxes')).toBeHidden();
    await page.getByRole('textbox').fill('bonzur');
    await check(page);
    await expect(page.locator('.in-box b')).toHaveText(['b', 'on', 'j', 'ou', 'r']);
    await expect(button(page, 'Help')).toHaveCount(0);
  });

  test('it is there while sound is off, too', async ({ page }) => {
    await open(page, { quiet: true });
    await expect(page.getByRole('heading', { name: 'Type this in French.' })).toBeVisible();
    await expect(box(page, 5)).toBeVisible();
    await expect(button(page, 'Listen')).toHaveCount(0);
    await expectAccessible(page);
  });

  test('above the keyboard of a phone, everything that is needed is in view', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'phones only');
    await page.setViewportSize({ width: 360, height: 471 }); // what an Android phone has left, measured on a learner's screenshot
    await open(page);
    const parts = [page.locator('.boxes'), page.getByRole('textbox'), page.locator('.lesson-foot')];
    const places = await Promise.all(parts.map((part) => part.boundingBox()));
    expect(places[0].y).toBeGreaterThanOrEqual(0);
    for (const i of [1, 2]) expect(places[i].y, 'one below the other').toBeGreaterThanOrEqual(places[i - 1].y + places[i - 1].height);
    expect(places[2].y + places[2].height).toBeLessThanOrEqual(471.5);
    await expect(button(page, 'I don’t know')).toBeInViewport({ ratio: 1 });
    await expect(button(page, 'Check')).toBeInViewport({ ratio: 1 });
    await expect(page.locator('meta[name="viewport"]'), 'asks Android to make room for the keyboard').toHaveAttribute('content', /interactive-widget=resizes-content/);
  });

  for (const height of [471, 300]) {
    test(`above the keyboard, a word can be corrected with the advice in view, on a screen of ${height} pixels`, async ({ page, isMobile }) => {
      test.skip(!isMobile, 'phones only');
      await page.setViewportSize({ width: 360, height });
      await startAt(page, 2, stepAt(2, 'write', 'sil-vous-plait'));
      const box = page.getByRole('textbox');
      await box.fill('sil vous plait');
      await box.evaluate((input) => input.addEventListener('blur', () => { input.dataset.left = 'the keyboard closes'; }));
      await button(page, 'Check').tap();
      await expect(verdict(page)).toHaveAttribute('data-verdict', 'nearly');
      await expect(box).toBeFocused();
      await expect(box).not.toHaveAttribute('data-left');
      const needed = [box, button(page, 'î'), button(page, 'apostrophe'), page.locator('.remark'), ...(height > 400 ? [page.locator('.notes'), button(page, 'Check')] : [])];
      const places = await Promise.all(needed.map((part) => part.boundingBox()));
      expect(places[0].y).toBeGreaterThanOrEqual(0);
      places.slice(1).forEach((place, i) => expect(place.y, `part ${i + 2} is below the one before`).toBeGreaterThanOrEqual(places[i].y + places[i].height - 8)); // the remark has a wide line
      expect(places.at(-1).y + places.at(-1).height).toBeLessThanOrEqual(height + 0.5);
      await button(page, 'apostrophe').tap();
      await expect(box).toHaveValue('sil vous plait’');
    });
  }

  test('on a low screen, help and the word are in view together', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'phones only');
    await page.setViewportSize({ width: 360, height: 300 });
    await open(page);
    await expect(page.locator('.boxes-row')).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole('textbox')).toBeInViewport({ ratio: 1 });
  });
});

test.describe('the page with all letters', () => {
  for (const colorScheme of ['light', 'dark']) {
    test(`it opens from the home screen, and is accessible in ${colorScheme} colours`, async ({ page }) => {
      await page.emulateMedia({ colorScheme });
      await page.goto('./');
      await page.getByRole('link', { name: 'Phonics' }).click();
      await expect(page.getByRole('heading', { level: 1, name: 'Phonics' })).toBeFocused();
      await expect(page).toHaveTitle('Phonics');
      await expectAccessible(page);
      await page.getByRole('link', { name: 'Quiz: 10 questions' }).click();
      await expect(verdict(page)).toBeVisible();
      await page.getByRole('link', { name: 'Close this lesson' }).click();
      await page.getByRole('link', { name: 'which letters write which sound', exact: true }).click();
      await expect(page.getByRole('link', { name: 'Continue the quiz' })).toBeVisible();
    });
  }

  test('it has all letters of all units, and each one can be heard alone and in a word', async ({ page }) => {
    await listenIn(page);
    await page.goto('./#/phonics');
    const keysOf = (one) => Object.keys(one.phrases).flatMap((id) => boxesOf(one, id)?.flat() ?? []).map((item) => item.key).filter(Boolean);
    await expect(page.locator('.letter-lines > li, .plain-letters > li')).toHaveCount(new Set(ready.flatMap(({ id }) => keysOf(learnerOf(id).unit))).size);
    const inUnit = new Set(keysOf(unit).filter((key) => (unit.letters[key].unit ?? 1) === 1)); // the others are in the notebooks of later units, which are closed
    const lines = page.locator('.letter-lines > li, .plain-letters > li').filter({ visible: true });
    await expect(page.getByRole('list').filter({ has: page.locator('.in-word') }).first().getByRole('listitem').first()).toHaveText(/^onLike “oh” through your nose\. The n itself is not said\./);
    const files = [];
    for (const line of await lines.all()) {
      for (const speaker of await line.getByRole('button').all()) {
        await speaker.click();
        files.push(await line.locator(':scope > b').textContent());
        await expect.poll(async () => (await heard(page)).length).toBe(files.length);
      }
    }
    const played = await heard(page);
    expect(played.slice(0, 4)).toEqual(['on.mp3', 'bonjour.mp3', 'j.mp3', 'bonjour.mp3']);
    expect([...inUnit].map((key) => `${recordingOf(unit.letters, key)}.mp3`).filter((file) => !played.includes(file)), 'every single sound').toEqual([]);
  });

  test('it fits a very small screen', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto('./#/phonics');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
  });
});
