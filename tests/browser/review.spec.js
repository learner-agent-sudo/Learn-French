// The memory review: its card on the first screen, its questions, leaving and coming back, and the days that follow.
import { typeset } from '../../site/app/french.js';
import { tested } from '../../site/app/practice.js';
import { after, course, DAY, unitOf } from '../learned.js';
import { check, currentStep, goOn, heard, learnerOf, listenIn, prepare, saved, verdict } from './learner.js';
import { expect, expectAccessible, test } from './watch.js';

const NOON = new Date(2026, 4, 20, 12).getTime();
const card = (page) => page.getByRole('region', { name: 'Memory review' });
const bar = (page) => page.getByRole('progressbar', { name: 'Progress in this review' });
const done = (page) => page.getByRole('heading', { level: 1, name: 'Memory review is done' });

/** Opens the first screen for someone who finished some lessons some days ago, with all answers right. */
async function comeBack(page, lessons, days, state = {}) {
  await page.clock.install({ time: NOON });
  await prepare(page, { ...after(lessons, { when: NOON - days * DAY }), ...state });
  await page.goto('./');
}

/** Opens the review from its card, and waits for its first question. */
async function start(page, name = 'Review') {
  await card(page).getByRole('link', { name, exact: true }).click();
  await expect(bar(page)).toBeVisible();
}

/** The question on the screen, or undefined when the review is over. */
async function question(page) {
  const { review } = await saved(page);
  return review?.steps[review.queue[0]];
}

/** What some questions tell the app about. */
const names = (steps) => steps.flatMap(({ unit, ...step }) => tested(unitOf(unit), step).map((name) => `${unit}/${name}`));

/** Answers the question on the screen, and waits for the correction. */
async function reply(page, step, right = true) {
  await learnerOf(step.unit).answer(page, step, right);
  await expect(verdict(page), JSON.stringify(step)).toHaveAttribute('data-verdict', right ? 'right' : 'wrong');
}

async function playToTheEnd(page) {
  let count = 0;
  for (let step = await question(page); step; step = await question(page)) {
    await reply(page, step);
    await goOn(page);
    count += 1;
  }
  await expect(done(page)).toBeFocused();
  return count;
}

test('before the first lesson is finished, the card says when it opens', async ({ page }) => {
  await page.goto('./');
  await expect(card(page)).toContainText('It opens after your first lesson');
  await expect(card(page).getByRole('link')).toHaveCount(0);
  await page.goto('./#/review');
  await expect(page.getByRole('heading', { level: 1, name: 'Memory review' })).toBeVisible();
  await page.getByRole('link', { name: 'Lesson 1: Hello and goodbye' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Bonjour !' })).toBeVisible();
});

test('on the day of a lesson there is nothing to repeat, and the card says when there will be', async ({ page }) => {
  await comeBack(page, course.slice(0, 1), 0);
  await expect(card(page)).toContainText('Nothing to repeat today. The next questions come in 2 days.');
  await expect(card(page).getByRole('link')).toHaveCount(0);
  await page.goto('./#/review');
  await expect(page.getByText('Nothing to repeat today.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Lesson 2: Please and thank you' })).toBeVisible();
});

test('the review asks as many questions as the card says, and nothing is left for today', async ({ page }) => {
  await comeBack(page, course.slice(0, 1), 3);
  const [, number, minutes] = (await card(page).getByText(/questions/).textContent()).match(/^(\d+) questions, about (\d+) minutes$/);
  expect(Number(minutes)).toBe(Math.ceil(number / 3));
  await start(page);
  await expect(bar(page)).toHaveAttribute('aria-valuemax', number);
  expect(await playToTheEnd(page)).toBe(Number(number));
  await expect(page.getByText(`${number} of ${number} questions right first time.`)).toBeVisible();
  await expect(page.getByText(/^The next questions come in \d+ days\.$/)).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Worth another look' })).toHaveCount(0);
  await expectAccessible(page);
  const { review, session, lessons } = await saved(page);
  expect([review, session, Object.keys(lessons)], 'a review is not a lesson').toEqual([null, null, ['01-bonjour/1']]);
  await page.getByRole('link', { name: 'Back to your units' }).click();
  await expect(card(page)).toContainText('Nothing to repeat today.');
});

test('what was wrong comes back before the end, is shown again on the last screen, and is asked again the next day', async ({ page }) => {
  await comeBack(page, course.slice(0, 1), 3);
  await start(page);
  const { steps } = (await saved(page)).review;
  const about = names(steps);
  const first = steps.find(({ do: kind, unit, phrase }) => ['mean', 'hear'].includes(kind) && about.indexOf(`${unit}/${phrase}`) === about.lastIndexOf(`${unit}/${phrase}`)); // no other question tells the app about it
  while (JSON.stringify(await question(page)) !== JSON.stringify(first)) {
    await reply(page, await question(page));
    await goOn(page);
  }
  await reply(page, first, false);
  await expect(page.getByText('This one comes back before the end.')).toBeVisible();
  await goOn(page);
  await playToTheEnd(page);
  const { fr, en } = unitOf(first.unit).phrases[first.phrase];
  const again = page.getByRole('region', { name: 'Worth another look' });
  await expect(again.getByRole('listitem')).toHaveCount(1);
  await expect(again.getByRole('listitem')).toContainText(en);
  await expect(again.getByRole('button', { name: `Listen to “${typeset(fr.replace(/[[\]]/g, ''))}”` })).toBeVisible();
  await expect(page.getByText('The next questions come tomorrow.')).toBeVisible();

  await page.clock.setSystemTime(NOON + DAY);
  await page.goto('./#/');
  await page.reload();
  await expect(card(page)).toContainText('1 question, about 1 minute');
  await start(page);
  expect((await question(page)).phrase).toBe(first.phrase);
});

test('a review can be left and continued on the same day. The next day brings a new one, with what is left', async ({ page }) => {
  await comeBack(page, course.slice(0, 1), 3);
  await start(page);
  for (let i = 0; i < 3; i++) {
    await reply(page, await question(page));
    await goOn(page);
  }
  const step = await question(page);
  const { steps } = (await saved(page)).review;
  await page.getByRole('link', { name: 'Close this review' }).click();
  await expect(card(page)).toContainText(`${steps.length - 3} questions left`);
  await expectAccessible(page);
  await page.reload();
  await start(page, 'Continue the memory review');
  await expect(bar(page)).toHaveAttribute('aria-valuenow', '3');
  expect(await question(page)).toEqual(step);

  await page.clock.setSystemTime(NOON + DAY);
  await page.goto('./#/');
  await page.reload();
  await start(page);
  await expect(bar(page)).toHaveAttribute('aria-valuenow', '0');
  const asked = names((await saved(page)).review.steps);
  const answered = names(steps.slice(0, 3));
  for (const name of names(steps.slice(3))) if (!answered.includes(name)) expect(asked, 'all that was left is asked').toContain(name);
});

test('a lesson in progress stays as it is while the learner reviews', async ({ page }) => {
  const lesson = learnerOf('01-bonjour').sessionAt(2, 4);
  await comeBack(page, course.slice(0, 1), 3, { session: lesson });
  await start(page);
  await reply(page, await question(page));
  await goOn(page);
  expect((await saved(page)).session).toEqual(lesson);
  await page.getByRole('link', { name: 'Close this review' }).click();
  await page.getByRole('region', { name: 'Bonjour !' }).getByRole('link', { name: 'Continue' }).click();
  await expect(page.getByRole('progressbar', { name: 'Progress in this lesson' })).toHaveAttribute('aria-valuenow', '4');
  expect(await currentStep(page)).toEqual(lesson.steps[4]);
});

test('if more than 20 questions are waiting, the rest is offered at the end', async ({ page }) => {
  test.slow();
  await comeBack(page, course.slice(0, 7), 30);
  await expect(card(page)).toContainText('20 questions, about 7 minutes');
  await start(page);
  expect(await playToTheEnd(page)).toBe(20);
  await expect(page.getByText('More is waiting. You can go on now, or tomorrow.')).toBeVisible();
  const before = (await saved(page)).log.length;
  await page.getByRole('button', { name: /^\d+ more questions$/ }).click();
  await expect(bar(page)).toHaveAttribute('aria-valuenow', '0');
  await reply(page, await question(page));
  expect((await saved(page)).log.length).toBeGreaterThan(before);
});

test('with the sound off, every question can be answered by reading, and nothing is said', async ({ page }) => {
  test.slow();
  await listenIn(page);
  await comeBack(page, course.slice(0, 3), 12, { quiet: true });
  await start(page);
  const seen = new Set();
  for (let step = await question(page); step; step = await question(page)) {
    seen.add(step.do);
    await reply(page, step.do === 'hear' ? { ...step, do: 'mean', options: [] } : step);
    await goOn(page);
  }
  await expect(done(page)).toBeVisible();
  expect(seen.size).toBeGreaterThan(4);
  expect(await heard(page)).toEqual([]);
});

test.describe('writing from memory', () => {
  const recall = { do: 'recall', phrase: 'ca-va', unit: '01-bonjour' };
  const at = (steps) => ({ review: { id: 'review', day: Math.round((NOON - new Date(NOON).getTimezoneOffset() * 60_000) / DAY - 0.5), steps, began: NOON, queue: steps.map((_, index) => index), tries: steps.map(() => 0), first: 0 } });

  test('the first letters show which words are meant, and the phrase is said after the answer', async ({ page }) => {
    await listenIn(page);
    await comeBack(page, course.slice(0, 3), 60, at([recall]));
    await start(page, 'Continue the memory review');
    await expect(page.getByRole('heading', { level: 1, name: 'Type this in French.' })).toBeVisible();
    await expect(page.getByRole('textbox')).toBeFocused();
    await expect(page.getByRole('textbox')).toHaveAccessibleDescription('How’s it going? First letters: Ç v ?');
    await expect(page.locator('.begins')).toContainText('Ç_ v_');
    await expect(page.getByRole('button', { name: 'Listen', exact: true }), 'it would give the answer away').toHaveCount(0);
    expect(await heard(page)).toEqual([]);
    await expectAccessible(page);
    await page.getByRole('textbox').fill('ça va');
    await check(page);
    await expect(verdict(page)).toHaveAttribute('data-verdict', 'right');
    await expect.poll(() => heard(page)).toEqual(['ca-va.mp3']);
    expect((await saved(page)).log.at(-1).slice(1)).toEqual(['01-bonjour/ca-va', 'recall', 1]);
  });

  test('listening to a single sound counts as help here, but not in a dictation', async ({ page }) => {
    await comeBack(page, course.slice(0, 3), 60, at([recall, { ...recall, do: 'write' }]));
    await start(page, 'Continue the memory review');
    for (const [kind, score] of [['recall', 0.5], ['write', 1]]) {
      await page.getByRole('button', { name: 'Help' }).click();
      await page.getByRole('button', { name: 'Sound 1', exact: true }).click();
      await page.getByRole('textbox').fill('ça va');
      await check(page);
      await expect(verdict(page)).toHaveAttribute('data-verdict', 'right');
      expect((await saved(page)).log.at(-1).slice(1)).toEqual(['01-bonjour/ca-va', kind, score]);
      await goOn(page);
    }
    await expect(page.getByText('1 of 2 questions right first time.')).toBeVisible();
  });
});

test('answers from before the app had a memory count, too', async ({ page }) => {
  const { memory, ...before } = after(course.slice(0, 1), { when: NOON - 3 * DAY });
  await page.clock.install({ time: NOON });
  await prepare(page, before);
  await page.goto('./');
  await expect(card(page).getByRole('link', { name: 'Review', exact: true })).toBeVisible();
});

for (const colorScheme of ['light', 'dark']) {
  test(`the card is accessible in ${colorScheme} colours, also on a very small screen`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await comeBack(page, course.slice(0, 2), 3);
    await expect(card(page).getByRole('link', { name: 'Review', exact: true })).toBeVisible();
    await expectAccessible(page);
    await page.setViewportSize({ width: 320, height: 568 });
    await expectAccessible(page);
  });
}

test.describe('without a connection', () => {
  test.use({ onPurpose: /Failed to load resource|ERR_FAILED/ });
  test('the first screen works even if the finished lessons cannot be read', async ({ page }) => {
    await page.route('**/units/01-bonjour.json', (route) => route.abort());
    await comeBack(page, course.slice(0, 4), 3); // Unit 2 is in use
    await expect(card(page)).toContainText('It could not be loaded.');
    await expect(page.getByRole('link', { name: 'All lessons and phrases' })).toBeVisible();
  });
});
