// The conversations of real people: a film, and captions that follow the voice.
import { readFileSync } from 'node:fs';
import { answer, currentStep, goOn, isCard, learnerOf, openLesson, prepare, said, startAt, stepAt, stepsOf, unit, verdict } from './learner.js';
import { expect, expectAccessible, test } from './watch.js';

const times = JSON.parse(readFileSync(new URL(`../../site/films/${unit.id}.json`, import.meta.url), 'utf8'));
const { films } = unit.conversation;
const { hello } = films;
const ids = Object.keys(hello.lines);
const LATE = 0.3; // how many seconds a busy computer may need to light a word

const button = (page, name) => page.getByRole('button', { name, exact: true });
const lines = (page) => page.getByRole('list', { name: 'What they say' }).getByRole('listitem');
const film = (page) => page.getByRole('region', { name: 'Film' });

/** Notes what the film does (window.screened: the film itself) and every word that lights up: its line, its number, and where the film is. */
const watchFilm = (page) => page.addInitScript(() => {
  window.lit = [];
  const { play } = HTMLMediaElement.prototype;
  HTMLMediaElement.prototype.play = function () { if (this.localName === 'video') window.screened = this; return play.call(this); };
  new MutationObserver((changes) => {
    for (const { target } of changes) {
      if (!target.matches('.token') || !target.hasAttribute('data-lit')) continue;
      const line = target.closest('li');
      window.lit.push({ line: [...line.parentElement.children].indexOf(line), word: [...line.querySelectorAll('.token')].indexOf(target), at: window.screened.currentTime });
    }
  }).observe(document, { subtree: true, attributes: true, attributeFilter: ['data-lit'] });
});
const lit = (page) => page.evaluate(() => window.lit);
const place = (page) => page.evaluate(() => window.screened.currentTime);

test.use({ contextOptions: { reducedMotion: 'reduce' } });
test.beforeEach(({ page }) => watchFilm(page));

test('every word lights up when it is said, and stays in view', async ({ page }) => {
  await openLesson(page, 'conversation');
  await expect(lines(page)).toHaveCount(ids.length);
  await expect(film(page), 'nothing is played before the learner asks for it').toHaveAttribute('data-state', 'ready');
  await button(page, 'Play').click();
  await expect(film(page)).toHaveAttribute('data-state', 'playing');
  for (const [index, id] of ids.entries()) {
    const line = lines(page).nth(index);
    await expect(line, id).toHaveAttribute('data-on');
    await expect.poll(() => line.evaluate((element) => { // the film above it and the buttons below it do not hide it
      const { top, bottom } = element.getBoundingClientRect();
      const [picture, foot] = ['.film', '.lesson-foot'].map((name) => document.querySelector(name).getBoundingClientRect());
      return top >= picture.bottom - 1 && bottom <= foot.top + 1;
    }), `${id} is in view`).toBe(true);
  }
  await expect(film(page)).toHaveAttribute('data-state', 'ready');
  await expect(page.locator('[data-on], [data-lit]'), 'at the end, nothing is marked any more').toHaveCount(0);

  const seen = await lit(page);
  const { lines: starts } = times.hello;
  const all = ids.flatMap((id, line) => starts[id][0].map((start, word) => ({ line, word, start })));
  expect(seen.map(({ line, word }) => `${line}.${word}`), 'each word once, in its order').toEqual(all.map(({ line, word }) => `${line}.${word}`));
  for (const [index, { line, word, at }] of seen.entries()) {
    const late = at - all[index].start;
    expect(late, `word ${word + 1} of ${ids[line]}`).toBeGreaterThan(-0.06);
    expect(late, `word ${word + 1} of ${ids[line]}`).toBeLessThan(LATE);
  }
});

test('the film can be stopped, and goes on with the line that was interrupted', async ({ page }) => {
  await openLesson(page, 'conversation');
  await button(page, 'Play').click();
  await expect(lines(page).nth(3)).toHaveAttribute('data-on');
  await button(page, 'Pause').click();
  await expect(film(page)).toHaveAttribute('data-state', 'ready');
  await expect(page.locator('[data-on]')).toHaveCount(0);
  const before = await place(page);
  await page.waitForTimeout(300);
  expect(await place(page), 'it stands still').toBe(before);

  await button(page, 'Slowly').click(); // the other button goes on from there, too
  await expect(lines(page).nth(3)).toHaveAttribute('data-on');
  expect(await page.evaluate(() => window.screened.playbackRate)).toBe(0.75);
  await expect(button(page, 'Pause')).toHaveCount(1);
  await expect(button(page, 'Play'), 'the other button still plays at the usual speed').toBeVisible();
  await button(page, 'Play').click();
  await expect.poll(() => page.evaluate(() => window.screened.playbackRate)).toBe(1);
  await expect(button(page, 'Slowly')).toBeVisible();
  await expect(lines(page).nth(4)).toHaveAttribute('data-on');
  expect((await lit(page)).filter(({ line }) => line < 3).every((_, index, all) => index === 0 || all[index].at >= all[index - 1].at), 'it never went back to the beginning').toBe(true);
});

test('a line can be heard again on its own, and the picture is a button, too', async ({ page }) => {
  await openLesson(page, 'conversation');
  const [[start], over] = times.hello.lines.caroline;
  const line = lines(page).nth(ids.indexOf('caroline'));
  await line.getByRole('button', { name: 'Listen to “Bonjour, madame.”' }).click();
  await expect(line).toHaveAttribute('data-on');
  await expect(film(page)).toHaveAttribute('data-state', 'ready');
  expect(new Set((await lit(page)).map((word) => word.line))).toEqual(new Set([ids.indexOf('caroline')]));
  expect((await lit(page))[0].at).toBeGreaterThan(start - 0.2);
  expect(await place(page), 'it stops before the next person speaks').toBeLessThan(over + 0.2 + LATE);

  await button(page, 'Play the film').click(); // from the beginning, because it has not been played yet
  await expect(lines(page).first()).toHaveAttribute('data-on');
  await expect(button(page, 'Pause'), 'both buttons show it').toBeVisible();
  await button(page, 'Pause the film').click();
  await expect(film(page)).toHaveAttribute('data-state', 'ready');
  await expect(button(page, 'Play')).toBeVisible();
});

test('the English can be hidden, and stays hidden in the next film', async ({ page }) => {
  await openLesson(page, 'conversation');
  await expect(lines(page).first().getByText('Hello.')).toBeVisible();
  await button(page, 'Hide English').click();
  await expect(lines(page).first().getByText('Hello.')).toBeHidden();
  await goOn(page);
  await answer(page, stepsOf('conversation')[1]);
  await goOn(page);
  while ((await currentStep(page)).do === 'reply') await button(page, 'Skip').click();
  await expect(page.getByRole('heading', { name: 'Three people meet in the street' })).toBeVisible();
  await expect(lines(page).first().getByText('Hello, Janine.')).toBeHidden();
  await button(page, 'Show English').click();
  await expect(lines(page).first().getByText('Hello, Janine.')).toBeVisible();
});

test('a question plays only the lines that it is about', async ({ page }) => {
  const index = stepAt('conversation', 'grasp');
  await startAt(page, 'conversation', index);
  await button(page, 'Play the film').click();
  await expect(film(page)).toHaveAttribute('data-state', 'playing');
  const began = await place(page);
  await expect(film(page)).toHaveAttribute('data-state', 'ready');
  expect(began).toBeGreaterThan(times.hello.lines.thanks[0][0] - 0.2);
  expect(await place(page)).toBeGreaterThan(times.hello.lines.welcome[1] - 0.05);
});

test('a scene without a picture shows who speaks', async ({ page }) => {
  await startAt(page, 'conversation', stepsOf('conversation').findIndex((step) => step.film === 'street'));
  await expect(film(page).getByRole('listitem')).toHaveText([/Mrs Durand/, /Janine/, /Mr Lelong/]);
  await button(page, 'Play').click();
  for (const name of ['Mrs Durand', 'Janine']) await expect(film(page).locator('[data-lit]')).toContainText(name);
  await expect(film(page).locator('[data-lit]')).toHaveCount(1);
});

test('the film stops when the learner turns to something else', async ({ page }) => {
  await openLesson(page, 'conversation');
  await button(page, 'Play').click();
  await expect(film(page)).toHaveAttribute('data-state', 'playing');
  await page.evaluate(() => { // another app comes to the front
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    delete document.hidden;
  });
  await expect(film(page)).toHaveAttribute('data-state', 'ready');
  await button(page, 'Play').click();
  await expect(film(page)).toHaveAttribute('data-state', 'playing');
  await goOn(page);
  await expect(page.getByRole('heading', { name: /What does she mean/ })).toBeVisible();
  expect(await page.evaluate(() => window.screened.paused)).toBe(true);
  await button(page, 'Play the film').click();
  await page.getByRole('link', { name: 'Close this lesson' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Bonjour !' })).toBeVisible();
  expect(await page.evaluate(() => window.screened.paused)).toBe(true);
});

test('who made the film is written below it, and leads to more about it', async ({ page }) => {
  await openLesson(page, 'conversation');
  await expect(page.getByText('From Français interactif, University of Texas at Austin, CC BY 3.0')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Français interactif' })).toHaveAttribute('href', '#/about');
});

test('a screen reader hears a whole line, not single words', async ({ page }) => {
  await openLesson(page, 'conversation');
  expect(await said(lines(page).nth(ids.indexOf('welcome')).locator('p'))).toBe('Amena De rien. You’re welcome.');
});

test.describe('a small screen', () => {
  test.use({ viewport: { width: 320, height: 568 } });
  test('the words and the film both have room', async ({ page }) => {
    await openLesson(page, 'conversation');
    await button(page, 'Play').click();
    await expect(lines(page).nth(2)).toHaveAttribute('data-on');
    await button(page, 'Pause').click();
    await expectAccessible(page);
  });
});

test.describe('without a connection', () => {
  test.use({ onPurpose: /ERR_|Failed to load|could not|cannot be loaded|404|films\// });

  test('the app says so, and another tap tries again', async ({ page }) => {
    let broken = true;
    await page.route(/films\/.*\.(webm|mp4)/, (route) => (broken ? route.abort() : route.continue()));
    await openLesson(page, 'conversation');
    await button(page, 'Play').click();
    await expect(page.getByRole('status').getByText('The film could not be loaded.')).toBeVisible();
    await expect(film(page)).toHaveAttribute('data-state', 'ready');
    broken = false;
    await button(page, 'Play').click();
    await expect(lines(page).first()).toHaveAttribute('data-on');
    await expect(page.getByText('The film could not be loaded.')).toBeHidden();
  });

  test('without the times of the words, everything else in the unit still opens', async ({ page }) => {
    await page.route(`**/films/${unit.id}.json`, (route) => route.fulfill({ status: 404, body: '' }));
    await page.goto(`./#/unit/${unit.id}`);
    await page.getByRole('link', { name: /^Lesson 1/ }).click();
    await expect(page.locator('.lesson h1')).toBeVisible();
    await page.goto(`./#/unit/${unit.id}/conversation`);
    await expect(page.getByRole('heading', { name: 'This page could not be loaded' })).toBeVisible();
  });
});

for (const id of [unit.id, '02-je-mappelle']) {
  test(`the conversation of ${id} can be done from beginning to end`, async ({ page }) => {
    const learner = learnerOf(id);
    await prepare(page, {});
    await learner.openLesson(page, 'conversation');
    for (let step = await currentStep(page); step; step = await currentStep(page)) {
      if (!isCard(step)) {
        await learner.answer(page, step);
        if (step.do !== 'reply') await expect(verdict(page), JSON.stringify(step)).toHaveAttribute('data-verdict', 'right');
      }
      await goOn(page);
    }
    await expect(page.getByRole('heading', { level: 1, name: 'Conversation is done' })).toBeFocused();
    const questions = learner.stepsOf('conversation').filter((step) => step.do === 'grasp').length;
    await expect(page.getByText(`${questions} of ${questions} exercises right first time.`), 'without the listener, replies are not counted').toBeVisible();
    await expect(film(page), 'the film stops at the end').toHaveCount(0);
  });
}
