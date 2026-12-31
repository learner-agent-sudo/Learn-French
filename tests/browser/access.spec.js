// Can everyone use it? Every kind of screen is checked for accessibility before and after an answer,
// and whole lessons are done with the keyboard alone.
import { boxesOf } from '../../site/app/letters.js';
import * as learner from './learner.js';
import { currentStep, isCard, learnerOf, openLesson, prepare, saved, sessionAt, stepAt as at, unit, verdict } from './learner.js';
import { expect, expectAccessible, test } from './watch.js';

test.use({ contextOptions: { reducedMotion: 'reduce' } });

const SCREENS = [
  [1, 'meet'], [1, 'hear'], [1, 'choose'], [1, 'match'], [1, 'sounds'], [1, 'boxes'], [1, 'rule'], [1, 'silent'], [1, 'build'], [1, 'write'], [1, 'talk'],
  [1, 'boxes', 'salut'], [2, 'sounds', 'sil-vous-plait'], [2, 'write', 'sil-vous-plait'],
  [2, 'gap'], [2, 'sort'], [3, 'mean'], [3, 'meet', 'comment-allez-vous'], [3, 'silent', 'comment-allez-vous'], [3, 'talk'],
  ['phonics', 'missing'], ['phonics', 'says'], ['phonics', 'missing', 'sil-vous-plait'], ['phonics', 'says', 'comment-allez-vous'],
  ['watch', 'watch'], ['watch', 'choose'], ['watch', 'sort'], ['watch', 'grasp'], ['conversation', 'follow'], ['conversation', 'grasp'], ['conversation', 'reply'],
];

/** What Unit 1 does not have: verb tables, verb forms to type, and questions about a sentence that is not a phrase of the unit. */
const GRAMMAR = [[1, 'form'], [1, 'rule'], [1, 'gap'], [2, 'rule'], [3, 'hear'], [3, 'rule'], [3, 'mean'], [3, 'silent'], [3, 'sort']];

async function look(page, [part, kind, phrase], { startAt, stepAt, stepsOf, answer } = learner) {
  const index = stepAt(part, kind, phrase);
  await startAt(page, part, index);
  await expectAccessible(page);
  const step = stepsOf(part)[index];
  if (isCard(step)) return;
  if (step.do === 'reply') { // what the app says about a reply is looked at in conversation.spec.js
    await answer(page, step);
    await expectAccessible(page);
    return;
  }
  await answer(page, step, false);
  await expect(verdict(page)).toHaveAttribute('data-verdict', 'wrong');
  await expectAccessible(page);
}

for (const colorScheme of ['light', 'dark']) {
  test.describe(`${colorScheme} colours`, () => {
    test.use({ colorScheme });
    for (const screen of SCREENS) test(screen.join(' '), ({ page }) => look(page, screen));
    for (const screen of GRAMMAR) test(`unit 2: ${screen.join(' ')}`, ({ page }) => look(page, screen, learnerOf('02-je-mappelle')));

    test('almost right, sound off, the last screen and the unit page', async ({ page }) => {
      await prepare(page, { quiet: true, session: sessionAt(3, at(3, 'write', 'ca-va')) });
      await openLesson(page, 3);
      await expectAccessible(page);
      await page.getByRole('textbox').fill('ca va');
      await page.keyboard.press('Enter');
      await expect(verdict(page)).toHaveAttribute('data-verdict', 'nearly');
      await expectAccessible(page);
      await page.evaluate((session) => localStorage.setItem('learn-french', JSON.stringify({ version: 1, lessons: {}, log: [[1, '01-bonjour/salut', 'write', 0]], session, quiet: false })), sessionAt(1, unit.lessons[0].steps.length));
      await page.goto('./');
      await openLesson(page, 1);
      await expect(page.getByRole('heading', { name: 'Lesson 1 is done' })).toBeVisible();
      await expectAccessible(page);
      await page.getByRole('link', { name: 'Back to the unit' }).click();
      await expect(page.getByRole('heading', { name: 'All phrases' })).toBeVisible();
      await expectAccessible(page);
    });
  });
}

test.describe('a very small screen', () => {
  test.use({ viewport: { width: 320, height: 568 } });
  test.skip(({ isMobile }) => !isMobile, 'phones only');
  for (const screen of SCREENS) test(screen.join(' '), ({ page }) => look(page, screen));
  for (const screen of GRAMMAR) test(`unit 2: ${screen.join(' ')}`, ({ page }) => look(page, screen, learnerOf('02-je-mappelle')));
});

test.describe('with the keyboard alone', () => {
  test.skip(({ isMobile }) => isMobile, 'computers only');

  const focused = (locator) => locator.evaluate((element) => element === document.activeElement);
  const exactly = (name) => ({ name, exact: true });

  /** Press Tab until something has the focus. */
  async function tabTo(page, locator) {
    for (let presses = 0; presses < 40; presses++) {
      if (await focused(locator)) return;
      await page.keyboard.press('Tab');
    }
    throw new Error(`The keyboard cannot reach ${locator}`);
  }

  /** Tab to a group of radio buttons, then use the arrow keys, as everywhere on the web. */
  async function choose(page, group, value) {
    const buttons = group.getByRole('radio');
    await tabTo(page, buttons.first());
    await page.keyboard.press('Space');
    for (let presses = 0; !(await group.locator(`input[value="${value}"]`).isChecked()); presses++) {
      if (presses > 5) throw new Error(`The arrow keys cannot reach ${value}`);
      await page.keyboard.press('ArrowDown');
    }
  }

  async function press(page, name, key = 'Enter') {
    await tabTo(page, page.getByRole('button', exactly(name)));
    await page.keyboard.press(key);
  }

  async function answerByKeyboard(page, step) {
    const group = page.getByRole('radiogroup');
    if (['hear', 'mean', 'choose', 'gap', 'grasp', 'missing', 'says'].includes(step.do)) await choose(page, group, step.key ?? step.answer ?? step.hide ?? step.phrase);
    else if (step.do === 'write') return page.keyboard.type(unit.phrases[step.phrase].fr.replace(/[[\]]/g, '')).then(() => page.keyboard.press('Enter'));
    else if (step.do === 'sort') for (const [index, id] of (await page.locator('.sort-row input').evaluateAll((all) => [...new Set(all.map((input) => input.name.slice(5)))])).entries()) await choose(page, page.locator('.sort-boxes').nth(index), step.items[id]);
    else if (step.do === 'match') {
      for (const id of step.phrases) {
        const { fr, en } = unit.phrases[id];
        for (const name of [fr.replace(/[[\]]/g, ''), en]) { await tabTo(page, page.getByRole('button', { name, exact: true })); await page.keyboard.press('Space'); }
      }
      return undefined;
    } else if (step.do === 'silent') {
      for (const letter of await page.locator('.letter').all()) {
        const next = await letter.evaluate((element) => (element.nextElementSibling ? '' : element.textContent)); // the last letter of a word
        if (['s', 't', 'z', 'e', 'r'].includes(next) && !(await letter.locator('xpath=..').getAttribute('aria-label')).match(/^(Comment|revoir)$/)) { await tabTo(page, letter); await page.keyboard.press('Space'); }
      }
    } else if (step.do === 'boxes') {
      for (const { letters } of boxesOf(unit, step.phrase).flat()) {
        await tabTo(page, page.getByRole('group', { name: 'Letters' }).getByRole('button', { ...exactly(letters), disabled: false }).first());
        await page.keyboard.press('Enter');
      }
    } else if (step.do === 'build') {
      const { fr } = unit.phrases[step.line] ?? unit.lines[step.line];
      for (const word of fr.toLowerCase().replace(/[[\].,!?]/g, '').trim().split(/\s+/)) {
        await tabTo(page, page.getByRole('group', { name: 'Words' }).getByRole('button', { ...exactly(word), disabled: false }).first());
        await page.keyboard.press('Enter');
      }
    } else if (step.do === 'talk') {
      const replies = step.lines.filter((line) => line.choices);
      for (const [turn, reply] of replies.entries()) {
        await choose(page, group, reply.answer);
        await press(page, 'Check');
        if (turn === replies.length - 1) return undefined;
        await press(page, 'Continue');
      }
    }
    return press(page, 'Check');
  }

  for (const [part, name] of [[1, 'Lesson 1'], [2, 'Lesson 2'], [3, 'Lesson 3'], ['phonics', 'Phonics quiz'], ['watch', 'Listening']]) {
    test(`${name} can be done, and the focus is never lost`, async ({ page }) => {
      await prepare(page, { quiet: false });
      await page.goto('./#/unit/01-bonjour');
      await tabTo(page, page.getByRole('link', { name: new RegExp(`^${name}`) }));
      await page.keyboard.press('Enter');
      await expect(page.locator('.lesson h1')).toBeVisible();
      for (let step = await currentStep(page); step; step = await currentStep(page)) {
        await expect.poll(() => page.evaluate(() => document.activeElement.matches('h1, input')), 'each step starts at its question').toBe(true);
        if (!isCard(step)) {
          await answerByKeyboard(page, step);
          await expect(verdict(page), JSON.stringify(step)).toHaveAttribute('data-verdict', 'right');
          await expect(page.getByRole('button', exactly('Continue')), `after ${JSON.stringify(step)}`).toBeFocused();
        }
        await press(page, 'Continue');
      }
      expect(Object.keys((await saved(page)).lessons)).toEqual([`01-bonjour/${part}`]);
    });
  }
});
