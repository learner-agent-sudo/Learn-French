// Answering aloud: the people in the films speak to the learner, and the learner answers. With the real listener and a pretend microphone.
import { readFileSync } from 'node:fs';
import { currentStep, goOn, learnerOf, prepare, said, saved, unit, verdict } from './learner.js';
import { pretendMicrophone, recording, set } from './microphone.js';
import { expect, expectAccessible, test } from './watch.js';

const SECOND = '02-je-mappelle';
const times = JSON.parse(readFileSync(new URL(`../../site/films/${unit.id}.json`, import.meta.url), 'utf8')).hello.lines;

const button = (page, name) => page.getByRole('button', { name, exact: true });
const heading = (page, name) => page.getByRole('heading', { name, exact: true });
const film = (page) => page.getByRole('region', { name: 'Film' });
const lines = (page) => page.getByRole('list', { name: 'Conversation' }).locator('li');
const marks = (within, mark) => within.locator(`.sounds [data-mark="${mark}"]`);
const turn = (page) => page.locator('.turn');
const notes = (page) => said(page.locator('.notes'));
const heardAs = (page, expected) => expect(verdict(page)).toHaveAttribute('data-verdict', expected, { timeout: 30_000 });

test.use({ contextOptions: { reducedMotion: 'reduce' } });

/** Opens a talk. Unless told otherwise, the listener is downloaded first, as on an earlier visit. crawl: the films are four times slower, so that a test can interrupt them. */
async function open(page, talk, { heart = false, listener = true, crawl = false, id = unit.id } = {}) {
  const { sessionAt, stepsOf, openLesson } = learnerOf(id);
  const index = stepsOf('conversation').findIndex((step) => step.talk === talk && Boolean(step.heart) === heart);
  await pretendMicrophone(page);
  await page.addInitScript(() => { // every line that is heard, in its order
    window.order = [];
    new MutationObserver((changes) => {
      for (const { target } of changes) if (target.matches('li[data-on]') && window.order.at(-1) !== target) window.order.push(target);
    }).observe(document, { subtree: true, attributes: true, attributeFilter: ['data-on'] });
  });
  if (crawl) {
    await page.addInitScript(() => {
      const { set: speed, get } = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'playbackRate');
      Object.defineProperty(HTMLMediaElement.prototype, 'playbackRate', { get, set(rate) { speed.call(this, rate / 4); } });
    });
  }
  await prepare(page, { session: sessionAt('conversation', index) });
  if (listener) {
    await page.goto('./#/about');
    await page.evaluate(async () => { await (await import('./app/listener.js')).download(() => {}); });
  }
  await openLesson(page, 'conversation');
}

/** The learner's turn comes. */
const myTurn = (page, cue) => expect(turn(page).getByText(cue), cue).toBeVisible({ timeout: 10_000 });

/** Tap the button, and say it. name: a phrase of Unit 1, or a recording with a mistake. Or the address of a recording. */
async function answer(page, name, tapped = 'Reply') {
  await set(page, { says: name.includes('/') ? name : recording(name) });
  await button(page, tapped).click();
}

/** Nothing may hide it: not the film above it, and not the buttons below it. */
const expectInView = (page, locator) => expect.poll(async () => {
  const { top, bottom } = await locator.evaluate((element) => element.getBoundingClientRect().toJSON());
  const [picture, foot] = await page.evaluate(() => ['.film', '.lesson-foot'].map((name) => document.querySelector(name).getBoundingClientRect().toJSON()));
  return top >= picture.bottom - 1 && bottom <= foot.top + 1;
}).toBe(true);

test.describe('with the listener', () => {
  test.slow(); // each test downloads the listener, and the recordings take their time
  test.describe.configure({ mode: 'default' }); // one after another: the listener alone keeps a computer busy

  test('they say hello, the learner answers aloud, and they go on', async ({ page }) => {
    await open(page, 'hello');
    await expectAccessible(page);
    await expect(lines(page)).toHaveCount(0);
    await button(page, 'Start').click();
    await expect(lines(page)).toHaveText(/^Virginie Bonjour\./);
    await expect(lines(page).first()).toHaveAttribute('data-on');
    await expect(button(page, 'Reply'), 'not before she has finished').toBeDisabled();

    await myTurn(page, 'Virginie says hello.');
    await expect(heading(page, 'Your turn')).toBeFocused();
    await expect(turn(page)).toContainText('Tap “Reply”, and say one of these:');
    await expectAccessible(page);
    await answer(page, 'bonjour');
    await expect(button(page, 'I am listening…')).toBeVisible();
    for (const control of [button(page, 'Skip'), button(page, 'Play the film')]) await expect(control, 'nothing disturbs the recording').toBeDisabled();
    await heardAs(page, 'right');
    await expect(marks(turn(page), 'right'), 'only the reply that was said is marked').toHaveText(['B', 'on', 'j', 'ou']);
    await expect(button(page, 'Continue')).toBeFocused();
    await expectAccessible(page);
    await goOn(page);

    await myTurn(page, 'This is Caroline.'); // now the learner speaks first
    expect(await said(lines(page).last())).toBe('You Bonjour ! Hello!');
    await expect(marks(lines(page).last(), 'right')).toHaveCount(4);
    const [[caroline]] = times.caroline;
    expect(Math.abs(await page.locator('video').evaluate((video) => video.currentTime) - caroline), 'the picture shows her already').toBeLessThan(0.5);
    await answer(page, 'bonjour-madame');
    await heardAs(page, 'right');
    await goOn(page);
    await expect(lines(page).filter({ hasText: /^Caroline Bonjour, madame\./ }), 'she answers').toHaveAttribute('data-on');
    for (const [cue, name] of [['Elisabeth thanks you.', 'de-rien'], ['Now Amena has helped you.', 'merci']]) {
      await myTurn(page, cue);
      await answer(page, name);
      await heardAs(page, 'right');
      await goOn(page);
    }

    await expect(heading(page, 'The whole conversation')).toBeVisible();
    await expect(page.getByText('4 of 4 replies were right at once.')).toBeVisible();
    await heardAs(page, 'right');
    await expectAccessible(page);
    const everything = await lines(page).allInnerTexts();
    expect(everything.filter((line) => line.startsWith('You'))).toHaveLength(4);
    await page.evaluate(() => { window.order = []; });
    await button(page, 'Hear it all, with your voice').click();
    await expect(button(page, 'Stop')).toBeVisible();
    await expect(button(page, 'Hear it all, with your voice')).toBeVisible({ timeout: 30_000 });
    expect(await page.evaluate(() => window.order.map((line) => line.innerText)), 'the film and the learner, in turn').toEqual(everything);

    const { log } = await saved(page);
    expect(log.map((entry) => entry.slice(1))).toEqual(['bonjour', 'bonjour', 'madame', 'merci'].map((id) => [`${unit.id}/${id}`, 'aloud', 1]));
    await goOn(page);
    expect(await currentStep(page)).toMatchObject({ talk: 'hello', heart: true });
    expect((await saved(page)).session.first).toBe(1);
  });

  for (const [name, options] of [['light colours', {}], ['dark colours', { colorScheme: 'dark' }], ['a very small screen', { viewport: { width: 320, height: 568 } }]]) {
    test.describe(name, () => {
      test.use(options);

      test('another word, a wrong sound, and a reply that is skipped', async ({ page }) => {
        await open(page, 'hello');
        await button(page, 'Start').click();
        await myTurn(page, 'Virginie says hello.');
        await answer(page, 'salut');
        await heardAs(page, 'again');
        expect(await notes(page)).toBe('That sounded like Salut ! Say one of the replies on the screen.');
        await expect(turn(page).locator('[data-mark]')).toHaveCount(0);
        await expect(button(page, 'Say it again')).toBeFocused();

        await answer(page, 'bonjour-n', 'Say it again');
        await heardAs(page, 'nearly');
        await expect(marks(turn(page), 'off')).toHaveText(['on']);
        expect(await notes(page)).toContain('I heard an n after on.');
        await expect(page.getByRole('link', { name: 'Practise on' })).toBeVisible();
        await expectInView(page, marks(turn(page), 'off'));
        await expectAccessible(page);
        await goOn(page);
        await myTurn(page, 'This is Caroline.');
        await expect(marks(lines(page).last(), 'off'), 'the conversation keeps the mark').toHaveText(['on']);

        await button(page, 'Skip').click();
        await myTurn(page, 'Elisabeth thanks you.');
        const skipped = lines(page).filter({ hasText: /^You/ }).last();
        await expect(marks(skipped, 'right')).toHaveCount(0);
        await expect(skipped.getByRole('button', { name: 'Listen to this reply' })).toBeVisible();
        for (const cue of ['Elisabeth thanks you.', 'Now Amena has helped you.']) {
          await myTurn(page, cue);
          await button(page, 'Skip').click();
        }
        await expect(page.getByText('0 of 4 replies were right at once.')).toBeVisible();
        await expect(verdict(page), 'no praise, and no blame').not.toHaveAttribute('data-verdict');
        await expectAccessible(page);
        await goOn(page);
        const { log, session } = await saved(page);
        expect(log.map((entry) => entry.slice(1))).toEqual([[`${unit.id}/bonjour`, 'aloud', 0.5]]);
        expect(session.first).toBe(0);
        expect(await currentStep(page), 'it does not come back by itself: “By heart” follows').toMatchObject({ talk: 'hello', heart: true });
      });
    });
  }

  test('questions are answered with the learner’s own name and town', async ({ page }) => {
    await open(page, 'answer', { id: SECOND });
    await button(page, 'Start').click();
    await myTurn(page, 'Say hello.');
    await answer(page, 'bonjour');
    await heardAs(page, 'right');
    await goOn(page);
    await myTurn(page, 'Say your name.');
    await expect(turn(page)).toContainText('say this, with your own name in place of Alex:');
    await expect(turn(page).locator('.own')).toHaveText('Alex');
    await answer(page, 'monsieur');
    await heardAs(page, 'again');
    expect(await notes(page)).toBe('I did not hear Je m’appelle …. Say the whole sentence, with your own name in it.');
    await answer(page, `audio/${SECOND}/je-mappelle-emma.mp3`, 'Say it again');
    await heardAs(page, 'right');
    await expect(turn(page).locator('.own'), 'the name is not judged').not.toHaveAttribute('data-mark');
    await goOn(page);
    await myTurn(page, 'Say where you are from.');
    expect(await said(lines(page).filter({ hasText: /^You/ }).last()), 'the app does not know the name').toBe('You Je m’appelle …. My name is …');
    await answer(page, `audio/${SECOND}/je-suis-de-nice.mp3`);
    await heardAs(page, 'right');
    await goOn(page);
    await expect(page.getByText('2 of 3 replies were right at once.')).toBeVisible();
    await expect(lines(page).last()).toHaveText(/I’m from …$/);
  });

  test('any age is a right answer, and a single reply is not counted', async ({ page }) => {
    await open(page, 'answer', { id: '05-jai-vingt-ans' });
    await button(page, 'Start').click();
    await myTurn(page, 'Say how old you are.');
    expect(await said(turn(page))).toContain('say this, with your own age in place of trente:');
    await answer(page, 'audio/05-jai-vingt-ans/jai-vingt-ans.mp3');
    await heardAs(page, 'right');
    await goOn(page);
    await expect(page.getByText('Your reply was right at once.')).toBeVisible();
  });

  test('by heart, the microphone opens by itself, and the conversation goes on without a tap', async ({ page }) => {
    await open(page, 'hello', { heart: true });
    const replies = ['bonjour-madame', 'bonjour', 'de-rien', 'merci'];
    await set(page, { says: recording(replies[0]) });
    await button(page, 'Start').click();
    for (const next of [...replies.slice(1), null]) {
      await expect(button(page, 'I am listening…')).toBeVisible({ timeout: 20_000 });
      await expect(turn(page).locator('.sounds'), 'the words are not on the screen').toHaveCount(0);
      await expect(lines(page).first()).toBeHidden();
      await set(page, { says: next && recording(next) });
      await expect(button(page, 'I am listening…')).toBeHidden();
      if (next) await expect(marks(turn(page), 'right').first(), 'afterwards, they are, with their marks').toBeVisible({ timeout: 20_000 });
    }
    await expect(page.getByText('4 of 4 replies were right at once.')).toBeVisible({ timeout: 20_000 });
    await heardAs(page, 'right');
    await expect(lines(page).first()).toBeVisible();
    await expectAccessible(page);
    const { log } = await saved(page);
    expect(log.map(([, id]) => id)).toEqual(['bonjour', 'madame', 'merci'].map((id) => `${unit.id}/${id}`));
  });

  test('by heart, the words come back when they are needed', async ({ page }) => {
    await open(page, 'hello', { heart: true });
    await set(page, { says: recording('salut') });
    await button(page, 'Start').click();
    await expectAccessible(page);
    await heardAs(page, 'again');
    await expect(turn(page)).toContainText('Bonjour, madame !');
    await set(page, { says: null });
    await goOn(page);
    await myTurn(page, 'This is Caroline.');
    await expect(button(page, 'Speak now')).toBeVisible();
    await button(page, 'Show me the words').click(); // the microphone waits
    await expect(turn(page)).toContainText('Tap “Reply”, and say one of these:');
    await answer(page, 'bonjour');
    await set(page, { says: null });
    await expect(turn(page).getByText('Elisabeth thanks you.'), 'and the conversation goes on by itself again').toBeVisible({ timeout: 20_000 });
    await expect(button(page, 'Speak now')).toBeVisible({ timeout: 10_000 });
    await button(page, 'Skip').click();
    await myTurn(page, 'Now Amena has helped you.');
    await button(page, 'Skip').click();
    await expect(page.getByText('0 of 4 replies were right at once.'), 'with help, it is not by heart').toBeVisible();
  });
});

test('without the listener, the learner compares by ear', async ({ page }) => {
  test.slow(); // four recordings
  await open(page, 'hello', { listener: false });
  await button(page, 'Start').click();
  await myTurn(page, 'Virginie says hello.');
  await answer(page, 'bonjour');
  await expect(page.locator('.notes')).toHaveText('Now compare: tap the speaker of your reply, then “You”.', { timeout: 15_000 });
  await expect(verdict(page)).not.toHaveAttribute('data-verdict');
  await turn(page).getByRole('button', { name: 'Listen to “Bonjour !”' }).click();
  await button(page, 'You').click();
  await expect(button(page, 'You')).toHaveAttribute('data-state', 'playing');
  await expect(button(page, 'You')).toHaveAttribute('data-state', 'ready');
  await goOn(page);
  for (const cue of ['This is Caroline.', 'Elisabeth thanks you.', 'Now Amena has helped you.']) {
    await myTurn(page, cue);
    await button(page, 'Skip').click();
  }
  await expect(heading(page, 'The whole conversation')).toBeVisible();
  await expect(page.getByText('right at once')).toHaveCount(0);
  await button(page, 'Hear it all, with your voice').click();
  await expect(lines(page).nth(1), 'after Virginie, the learner is heard').toHaveAttribute('data-on');
  await button(page, 'Stop').click();
  await expect(page.locator('[data-on]')).toHaveCount(0);
  await expect(button(page, 'Hear it all, with your voice')).toBeVisible();
  expect((await saved(page)).log).toEqual([]);
});

test('the film can be stopped, heard again and passed over', async ({ page }) => {
  test.slow(); // the films are
  await open(page, 'ask', { listener: false, crawl: true, id: SECOND });
  await button(page, 'Start').click();
  await myTurn(page, 'Say hello to her.'); // the learner speaks first
  await button(page, 'Skip').click();
  await button(page, 'Pause the film').click();
  await expect(button(page, 'Go on')).toBeVisible();
  await expect(heading(page, 'Your turn')).toHaveCount(0);
  await button(page, 'Go on').click();
  await myTurn(page, 'Ask her name.');
  await page.evaluate(() => { window.order = []; });
  await button(page, 'Play the film').click(); // what she said last
  await expect.poll(() => page.evaluate(() => window.order.map((line) => line.querySelector('.who').textContent))).toEqual(['Virginie']);
  await expect(film(page)).toHaveAttribute('data-state', 'ready');
  await button(page, 'Skip').click();
  await button(page, 'Pause the film').click();
  await button(page, 'Skip').click(); // the film and the reply
  await button(page, 'Pause the film').click();
  await button(page, 'Skip').click(); // at the end, there is no reply to skip
  await expect(heading(page, 'The whole conversation')).toBeVisible();
  await expect(lines(page).filter({ hasText: /^You/ })).toHaveCount(3);
});

test('a fast question can be heard again, and then slowly', async ({ page }) => {
  test.slow(); // the films take their time
  await page.addInitScript(() => { // how fast the film is, every time it starts
    window.speeds = [];
    const { play } = HTMLMediaElement.prototype;
    HTMLMediaElement.prototype.play = function () { if (this.localName === 'video') window.speeds.push(this.playbackRate); return play.call(this); };
  });
  await open(page, 'help', { listener: false, id: '07-je-ne-comprends-pas' });
  await button(page, 'Start').click();
  for (const cue of ['Ask the teacher to say it again.', 'Ask for more slowly.', 'Say that you are not hungry.', 'Say that you do not like coffee.']) {
    await myTurn(page, cue);
    await button(page, 'Skip').click();
  }
  await expect(heading(page, 'The whole conversation')).toBeVisible();
  expect(await page.evaluate(() => window.speeds)).toEqual([1, 1, 0.75, 1, 1]);
  await expect(lines(page).filter({ hasText: /^Interviewer Qu’est-ce que vous prenez/ }), 'with a capital, although the film has more before it').toHaveCount(3);
});

test('if the microphone is blocked, the app says what to do, and another tap tries again', async ({ page }) => {
  await open(page, 'hello', { listener: false, heart: true });
  await set(page, { error: 'NotAllowedError', permission: 'denied' });
  await button(page, 'Start').click();
  await expect(page.getByRole('status').getByText('Your browser blocks the microphone for this app.')).toBeVisible({ timeout: 10_000 });
  await expectAccessible(page);
  await set(page, { error: null, permission: 'granted', says: recording('bonjour') });
  await button(page, 'Reply').click();
  await expect(button(page, 'I am listening…')).toBeVisible();
  await expect(page.getByText('This is Caroline.'), 'without the listener, too, it goes on by itself').toBeVisible({ timeout: 15_000 });
});

test('the whole exercise can be skipped before it starts', async ({ page }) => {
  await open(page, 'hello', { listener: false });
  await button(page, 'Skip').click();
  expect(await currentStep(page)).toMatchObject({ talk: 'hello', heart: true });
  await expect(page.getByText('The same once more, without the words.')).toBeVisible();
});
