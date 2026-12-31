// Videos: YouTube is only contacted when the learner asks for it, and the video stays in place while the questions change.
import { answer, check, goOn, isCard, openLesson, prepare, saved, sessionAt, stepsOf, unit, verdict } from './learner.js';
import { expect, expectAccessible, test } from './watch.js';

const PLAYER = 'https://www.youtube-nocookie.com/';
const { video } = unit.watch;
const load = (page) => page.getByRole('button', { name: 'Load it from YouTube' });

/** A stand-in for YouTube, because tests must not depend on it. Returns the list of what was asked of it. */
async function standIn(page) {
  const asked = [];
  await page.route(`${PLAYER}**`, (route, request) => {
    asked.push({ url: request.url(), from: request.headers().referer });
    return route.fulfill({ contentType: 'text/html', body: '<!doctype html><html lang="en"><title>Player</title><body><button>Play</button></body></html>' });
  });
  return asked;
}

test.use({ contextOptions: { reducedMotion: 'reduce' }, onPurpose: /^Request to another website: https:\/\/www\.youtube-nocookie\.com\// });

test('nothing is asked of YouTube until the learner loads the video, and then only its player', async ({ page }) => {
  const asked = await standIn(page);
  await openLesson(page, 'watch');
  await expect(page.getByRole('region', { name: 'Video' })).toContainText('Google receives your IP address');
  await goOn(page);
  await expect(page.getByRole('radio').first()).toBeVisible();
  expect(asked).toEqual([]);

  await load(page).click();
  const frame = page.locator('iframe');
  await expect(frame).toBeFocused();
  await expect(load(page)).toBeHidden();
  await expect(page.frameLocator('iframe').getByRole('button', { name: 'Play' })).toBeVisible();
  expect(asked).toHaveLength(1);
  const { origin, pathname, searchParams } = new URL(asked[0].url);
  expect(`${origin}${pathname}`).toBe(`${PLAYER}embed/${video.id}`);
  expect(searchParams.get('autoplay'), 'the learner starts the video').toBeNull();
  expect(asked[0].from, 'YouTube refuses to play for a website that it does not know').toBe(`${new URL(page.url()).origin}/`);
  const { width, height } = await frame.boundingBox();
  expect(Math.min(width, height), 'the smallest size that YouTube allows').toBeGreaterThanOrEqual(200);
  await expectAccessible(page);
});

test('the video stays where it is from the first question to the last', async ({ page }) => {
  const asked = await standIn(page);
  await openLesson(page, 'watch');
  await load(page).click();
  const frame = await page.locator('iframe').elementHandle();
  for (const step of stepsOf('watch')) {
    expect(await frame.evaluate((element) => element.isConnected && element.getBoundingClientRect().top >= 0), 'the video is on the screen').toBe(true);
    if (!isCard(step)) {
      await answer(page, step);
      await expect(verdict(page)).toHaveAttribute('data-verdict', 'right');
    }
    await goOn(page);
  }
  await expect(page.getByRole('heading', { level: 1, name: 'Listening is done' })).toBeFocused();
  await expect(page.locator('iframe'), 'the video stops at the end').toHaveCount(0);
  expect(asked, 'loaded once, so it never started again from the beginning').toHaveLength(1);
});

test('the app does not talk through the video', async ({ page }) => {
  await page.addInitScript(() => {
    window.heard = 0;
    const { play } = HTMLMediaElement.prototype;
    HTMLMediaElement.prototype.play = function () { window.heard += 1; return play.call(this); };
  });
  await prepare(page, { session: sessionAt('watch', stepsOf('watch').findIndex((step) => step.do === 'choose')) });
  await openLesson(page, 'watch');
  await expect(page.getByRole('switch', { name: 'Sound' })).toHaveCount(0);
  await page.getByRole('radio').first().check();
  await check(page);
  await expect(verdict(page)).toHaveAttribute('data-verdict', /./);
  expect(await page.evaluate(() => window.heard)).toBe(0);
  await page.getByRole('button', { name: /^Listen to/ }).first().click();
  await expect.poll(() => page.evaluate(() => window.heard), 'but a phrase can be heard on request').toBe(1);
});

test.describe('without YouTube', () => {
  test.use({ onPurpose: /youtube-nocookie|ERR_|Failed to load|cannot be loaded|could not/i });
  test('the questions can still be answered, and other ways are offered', async ({ page }) => {
    await page.route(`${PLAYER}**`, (route) => route.abort());
    await openLesson(page, 'watch');
    await expect(page.getByRole('link', { name: 'Read the conversation' })).toHaveAttribute('href', video.transcript);
    await expect(page.getByRole('link', { name: 'Open it on YouTube' })).toHaveAttribute('href', `https://www.youtube.com/watch?v=${video.id}`);
    await load(page).click();
    await goOn(page);
    await answer(page, stepsOf('watch')[1]);
    await expect(verdict(page)).toHaveAttribute('data-verdict', 'right');
  });
});

test('after the conversation the video is suggested, and it can be passed over', async ({ page }) => {
  const done = Object.fromEntries([...['1', '2', '3', 'phonics', 'aloud', 'conversation'].map((part) => `${unit.id}/${part}`), `vowels/${unit.vowel}`].map((name) => [name, 1]));
  await prepare(page, { lessons: done });
  await page.goto('./');
  await expect(page.getByRole('region', { name: 'Bonjour !' })).toContainText('Listening, 5 minutes');
  await page.getByRole('link', { name: 'All lessons and phrases' }).click();
  await page.getByRole('link', { name: /^Unit check/ }).click();
  await expect(page.locator('.lesson h1')).toBeVisible();
  expect((await saved(page)).session.id).toBe(`${unit.id}/check`);
});
