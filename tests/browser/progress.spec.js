// The page "Your progress": its numbers, the backup file, and starting again from zero.
import { readFileSync } from 'node:fs';
import { comesBack } from '../../site/app/questions.js';
import { after, course, DAY, units } from '../learned.js';
import { prepare, saved, sessionAt, unit } from './learner.js';
import { expect, expectAccessible, test } from './watch.js';

const NOON = new Date(2026, 4, 20, 12).getTime();
const FILE = 'learn-french-2026-05-20.txt';
const learner = (lessons, days, state = {}) => ({ version: 1, ...after(lessons, { when: NOON - days * DAY, score: (name) => (name.length % 5 ? 1 : 0) }), ...state });
const number = (page, name) => page.locator('dl div', { has: page.getByText(name, { exact: true }) }).locator('dd');
const told = (page, words) => page.getByRole('main').getByText(words); // not the copy for screen readers
const learned = async (page) => { const { lessons, log, memory } = await saved(page) ?? {}; return { lessons, log, memory }; };

async function open(page, state) {
  await page.clock.install({ time: NOON });
  if (state) await prepare(page, state);
  await page.goto('./');
  await page.getByRole('link', { name: 'Your progress' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Your progress' })).toBeFocused();
}

/** Saves a backup with the button. Returns its name and its text. */
async function backup(page) {
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save a backup file' }).click()]);
  return { name: download.suggestedFilename(), text: readFileSync(await download.path(), 'utf8') };
}

/** Chooses a file, as a learner does. */
async function choose(page, { name, text }) {
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Choose a backup file' }).click()]);
  await chooser.setFiles({ name, mimeType: 'text/plain', buffer: Buffer.from(text) });
}

/** A phone on which files can be shared. how: what happens then. */
const sharing = (page, how) => page.addInitScript((how) => {
  window.shared = [];
  navigator.canShare = ({ files }) => files.every((file) => file.type === 'text/plain');
  navigator.share = async ({ files: [file] }) => {
    if (how !== 'done') throw new DOMException('Not shared', how);
    window.shared.push([file.name, await file.text()]);
  };
}, how);

test('the page counts what is remembered, and says when it comes back', async ({ page }) => {
  const state = learner(course.slice(0, 5), 1);
  await open(page, state);
  const days = Object.entries(comesBack(units, state, NOON));
  const letters = days.filter(([name]) => name.startsWith('letters/'));
  await expect(number(page, 'Lessons finished')).toHaveText('5');
  await expect(number(page, 'Phrases and sentences')).toHaveText(String(days.length - letters.length));
  await expect(number(page, 'Letters and their sounds')).toHaveText(String(letters.length));
  for (const [name, from, to] of [['Today', 0, 0], ['Tomorrow', 1, 1], ['In 2 to 7 days', 2, 7], ['In 8 to 30 days', 8, 30], ['Later', 31, Infinity]]) {
    await expect(number(page, name)).toHaveText(String(days.filter(([, one]) => one >= from && one <= to).length));
  }
  expect(Number(await number(page, 'Today').textContent()), 'something is due').toBeGreaterThan(0);
  expect(Number(await number(page, 'Tomorrow').textContent()), 'something comes tomorrow').toBeGreaterThan(0);
  await expectAccessible(page);
});

test('before the first lesson, the page only offers to bring a backup back', async ({ page }) => {
  await open(page);
  await expect(told(page, 'Nothing yet. It starts with your first lesson.')).toBeVisible();
  await expect(page.getByRole('main').getByRole('button')).toHaveText(['Choose a backup file']);
  await expectAccessible(page);
});

test('a backup file brings everything back after all progress was deleted', async ({ page }) => {
  await open(page, learner(course.slice(0, 7), 2));
  const before = await learned(page);
  await expect(told(page, 'You have not saved one yet.')).toBeVisible();
  const file = await backup(page);
  expect(file.name).toBe(FILE);
  expect(file.text).toMatch(/^This is a backup of your progress in the app Learn French\.\n/);
  await expect(told(page, `Last saved: 20 May 2026. Look for ${FILE} in your downloads.`)).toBeInViewport();

  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Delete my progress' }).click();
  await expect(told(page, 'Nothing yet. It starts with your first lesson.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save a backup file' })).toBeHidden();
  expect(await saved(page)).toBeNull();

  await choose(page, file);
  await expect(told(page, `Your backup is back. New here: 7 lessons and ${before.log.length} answers.`)).toBeInViewport();
  await expect(told(page, 'Your progress is deleted.')).toHaveCount(0);
  await expect(number(page, 'Lessons finished')).toHaveText('7');
  expect(await learned(page)).toEqual(before);
  await expectAccessible(page);
  await page.getByRole('link', { name: 'Back to your units' }).click();
  await expect(page.getByRole('region', { name: 'Memory review' }).getByRole('link', { name: 'Review' })).toBeVisible();
});

test('a backup is added to what is here: nothing is lost, also not a lesson in progress', async ({ page }) => {
  const session = sessionAt(2, 3);
  await open(page, learner(course.slice(0, 2), 9));
  const file = await backup(page);
  const later = learner(course.slice(1, 4), 3, { session, quiet: true });
  await page.evaluate((state) => localStorage.setItem('learn-french', JSON.stringify(state)), later);
  await page.reload();
  await expect(number(page, 'Lessons finished')).toHaveText('3');
  await choose(page, file);
  await expect(told(page, /^Your backup is back\. New here: 1 lesson and \d+ answers\.$/)).toBeInViewport();
  const now = await saved(page);
  expect(Object.keys(now.lessons).sort()).toEqual(course.slice(0, 4).map(([{ id }, lesson]) => `${id}/${lesson}`));
  expect(now.lessons['01-bonjour/2'], 'the later of two').toBe(later.lessons['01-bonjour/2']);
  expect(now.session).toEqual(session);
  expect(now.quiet).toBe(true);
  for (const [name, one] of Object.entries(later.memory)) expect(now.memory[name][2], name).toBe(one[2]);

  await choose(page, file);
  await expect(told(page, 'All of this was here already.')).toBeInViewport();
  expect(await saved(page)).toEqual(now);
});

test('a file that is not a backup is refused, and nothing changes', async ({ page }) => {
  await open(page, learner(course.slice(0, 1), 1));
  const file = await backup(page);
  const before = await saved(page);
  for (const text of ['Dear Sir or Madam,', '{"lessons": {}}', file.text.slice(0, -200), file.text.replace('"version":1', '"version":9'), '']) {
    await choose(page, { name: FILE, text });
    await expect(told(page, 'This file is not a backup from this app, or it is damaged. Nothing has changed.')).toBeInViewport();
    expect(await saved(page), text.slice(0, 40)).toEqual(before);
    await choose(page, file); // the right one still works
    await expect(told(page, 'All of this was here already.')).toBeInViewport();
    expect(await saved(page)).toEqual(before);
  }
});

test('where the browser can share files, the backup can go straight to another app', async ({ page }) => {
  await sharing(page, 'done');
  await open(page, learner(course.slice(0, 1), 1));
  await page.getByRole('button', { name: 'Share it' }).click();
  await expect(told(page, 'Last saved: 20 May 2026. The file is shared.')).toBeInViewport();
  const [[name, text]] = await page.evaluate(() => window.shared);
  expect(name).toBe(FILE);
  expect(text).toMatch(/^This is a backup/);
  await expectAccessible(page);
});

test('a learner who changes their mind about sharing is not told anything', async ({ page }) => {
  await sharing(page, 'AbortError');
  await open(page, learner(course.slice(0, 1), 1));
  await page.getByRole('button', { name: 'Share it' }).click();
  await page.waitForTimeout(300); // nothing may follow
  await expect(told(page, 'You have not saved one yet.')).toBeVisible();
  await expect(page.locator('#announce')).toHaveText('');
});

test('a file that could not be shared does not count as saved', async ({ page }) => {
  await sharing(page, 'NotAllowedError');
  await open(page, learner(course.slice(0, 1), 1));
  await page.getByRole('button', { name: 'Share it' }).click();
  await expect(told(page, 'The file could not be shared. Save it instead.')).toBeInViewport();
  await page.reload();
  await expect(told(page, 'You have not saved one yet.')).toBeVisible();
});

test('where the browser cannot share files, it only offers to save one', async ({ page }) => {
  await page.addInitScript(() => { delete Navigator.prototype.canShare; });
  await open(page, learner(course.slice(0, 1), 1));
  await expect(page.getByRole('button', { name: 'Save a backup file' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Share it' })).toHaveCount(0);
});

test('progress can be deleted, but only after a confirmation', async ({ page }) => {
  await open(page, { session: sessionAt(2, 3), lessons: { [`${unit.id}/1`]: 1 } });
  page.once('dialog', (dialog) => dialog.dismiss());
  await page.getByRole('button', { name: 'Delete my progress' }).click();
  expect((await saved(page)).lessons).toEqual({ [`${unit.id}/1`]: 1 });
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Delete my progress' }).click();
  await expect(told(page, 'Your progress is deleted.')).toBeInViewport();
  await page.getByRole('link', { name: 'Back to your units' }).click();
  await expect(page.getByRole('link', { name: 'Start', exact: true })).toBeVisible();
});

test('a browser that keeps nothing is named', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('Blocked', 'SecurityError'); } }));
  await open(page);
  await expect(told(page, 'Your browser is not keeping your progress.')).toBeVisible();
});
