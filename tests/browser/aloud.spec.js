// Reading aloud, from the microphone to the correction, with the real listener and a pretend microphone.
import { createHash } from 'node:crypto';
import { goOn, openLesson, prepare, saved, sessionAt, stepsOf, unit, verdict } from './learner.js';
import { pretendMicrophone, read, recording, set } from './microphone.js';
import { expect, expectAccessible, test } from './watch.js';

test.use({ contextOptions: { reducedMotion: 'reduce' } });

const steps = stepsOf('aloud');
const at = (id) => steps.findIndex((step) => (step.phrase ?? step.line) === id);
const button = (page, name) => page.getByRole('button', { name, exact: true });
const marked = (page, mark) => page.locator(`.stage > .sounds [data-mark="${mark}"]`);
const announced = (page) => page.locator('#announce'); // what a screen reader says

/** Opens the part at a phrase. The listener is downloaded first, as on an earlier visit. */
async function start(page, id, { listener = true, ...state } = {}) {
  await pretendMicrophone(page);
  await prepare(page, { session: sessionAt('aloud', at(id)), quiet: true, ...state });
  if (listener) {
    await page.goto('./#/about');
    await page.evaluate(async () => { await (await import('./app/listener.js')).download(() => {}); });
    await openLesson(page, 'aloud');
  } else {
    await openLesson(page, 'aloud');
    await button(page, 'Practise without it').click();
  }
}

test.describe('with the listener', () => {
  test.slow(); // each test downloads the listener, and the recordings take their time
  test.describe.configure({ mode: 'default' }); // one after another: the listener alone keeps a computer busy

  test('the first visit: the app explains, downloads the listener once, and hears the first phrases', async ({ page, browserName }) => {
    await pretendMicrophone(page);
    await page.goto('./');
    await page.getByRole('link', { name: 'Read aloud' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Read aloud' })).toBeFocused();
    await expect(page.getByText('It is one download of 111 MB')).toBeVisible();
    await expectAccessible(page);
    await button(page, 'Download (111 MB)').click();
    await expect(page.getByRole('progressbar', { name: 'Download of the listener' })).toBeVisible();
    await expect(page.getByText('The listener is ready.')).toBeVisible({ timeout: 60_000 });
    await expectAccessible(page);
    await button(page, 'Start reading').click();
    await expect(page.getByRole('heading', { level: 1, name: 'Read this aloud.' })).toBeFocused();

    await read(page, 'oui');
    await expect(button(page, 'I am listening…')).toBeVisible();
    await expect(button(page, 'Skip')).toBeDisabled();
    await expect(verdict(page)).toHaveAttribute('data-verdict', 'right', { timeout: 30_000 });
    await expect(marked(page, 'right')).toHaveText(['Ou', 'i']);
    await expect(button(page, 'Continue')).toBeFocused();
    await expectAccessible(page);
    await button(page, 'You').click();
    await expect(button(page, 'You')).toHaveAttribute('data-state', 'playing');
    await expect(button(page, 'You')).toHaveAttribute('data-state', 'ready');
    await goOn(page);

    await read(page, 'madame'); // but the screen says "Merci."
    await expect(verdict(page)).toHaveAttribute('data-verdict', 'again', { timeout: 30_000 });
    await expect(announced(page)).toHaveText('That sounded like Madame ! Read what is on the screen.');
    await expect(marked(page, 'right')).toHaveCount(0);
    await expect(button(page, 'Say it again')).toBeFocused();
    await read(page, 'merci', 'Say it again');
    await expect(verdict(page)).toHaveAttribute('data-verdict', 'right', { timeout: 30_000 });
    await expect(marked(page, 'right'), 'the r is not judged').toHaveText(['M', 'e', 'c', 'i']);
    await goOn(page);

    const { log, session } = await saved(page);
    expect(log.map((entry) => entry.slice(1))).toEqual([[`${unit.id}/oui`, 'aloud', 1], [`${unit.id}/merci`, 'aloud', 0.5]]);
    expect(session.first, 'only the first one was right first time').toBe(1);
    if (browserName === 'webkit') return; // tests run in a private window, and there Safari forgets the listener when the page closes
    await page.reload();
    await expect(page.locator('.stage > .sounds')).toContainText('Salut !');
    await expect(page.getByRole('progressbar', { name: 'Progress in this lesson' })).toHaveAttribute('aria-valuenow', '2');
  });

  for (const [name, options] of [['light colours', {}], ['dark colours', { colorScheme: 'dark' }], ['a very small screen', { viewport: { width: 320, height: 568 } }]]) {
    test.describe(name, () => {
      test.use(options);
      test('a mistake is marked and explained, and one more try can put it right', async ({ page }) => {
        await start(page, 'salut');
        await expectAccessible(page);
        await read(page, 'salut-oo');
        await expect(verdict(page)).toHaveAttribute('data-verdict', 'nearly', { timeout: 30_000 });
        await expect(marked(page, 'off')).toHaveText(['u']);
        await expect(marked(page, 'right')).toHaveText(['S', 'a', 'l']);
        const advice = 'u sounded like “o[oh]”\\. Say “ee”, keep your tongue there, and round your lips as if to blow out a candle\\.';
        await expect(page.locator('.notes')).toHaveText(new RegExp(`^${advice}$`));
        await expect(announced(page)).toHaveText(new RegExp(`^Almost\\. 3 of 4 sounds were right\\. ${advice}$`));
        await expect(page.locator('.remark')).toContainText('Almost! 3 of 4 sounds were right.');
        await expect(page.getByText('This one comes back before the end.')).toBeVisible();
        await page.getByText('What do the marks mean?').click();
        await expect(page.getByText('I heard something else.')).toBeVisible();
        await expectAccessible(page);
        await goOn(page);
        expect((await saved(page)).session.queue.at(-1)).toBe(at('salut'));

        await read(page, 'bonjour-n');
        await expect(verdict(page)).toHaveAttribute('data-verdict', 'nearly', { timeout: 30_000 });
        await expect(marked(page, 'off')).toHaveText(['on']);
        await expect(page.locator('.notes')).toContainText('I heard an n after on.');
        await expect(button(page, 'Say it again')).toBeFocused();
        await read(page, 'bonjour', 'Say it again');
        await expect(page.locator('.notes'), 'the advice stays while the learner tries again').toContainText('I heard an n after on.');
        await expect(verdict(page)).toHaveAttribute('data-verdict', 'right', { timeout: 30_000 });
        await expect(marked(page, 'off')).toHaveCount(0);
        await goOn(page);
        const { log, session } = await saved(page);
        expect(log.map((entry) => entry.slice(1))).toEqual([[`${unit.id}/salut`, 'aloud', 0.5], [`${unit.id}/bonjour`, 'aloud', 0.5]]);
        expect(session.queue).not.toContain(at('bonjour'));
        expect(session.faults).toHaveLength(2);
      });
    });
  }

  test('saying it again never makes a good result worse, and the last screen names the sounds to practise', async ({ page }) => {
    const last = sessionAt('aloud', at('salut'));
    await start(page, 'salut', { session: { ...last, queue: [at('salut'), at('comment-allez-vous')], faults: ['y', '[t]'] } });
    await read(page, 'salut');
    await expect(verdict(page)).toHaveAttribute('data-verdict', 'right', { timeout: 30_000 });
    await read(page, 'salut-oo', 'Say it again');
    await expect(verdict(page)).toHaveAttribute('data-verdict', 'nearly', { timeout: 30_000 });
    await expect(page.getByText('This one comes back before the end.')).toBeHidden();
    await goOn(page);
    await read(page, 'vous-s');
    await expect(verdict(page)).toHaveAttribute('data-verdict', 'nearly', { timeout: 30_000 });
    await expect(marked(page, 'off')).toHaveText(['s']);
    await expect(announced(page)).toHaveText('Almost. All the sounds were right. I heard the s at the end of vous. It is silent.');
    await goOn(page);
    await read(page, 'comment-allez-vous');
    await expect(verdict(page)).toHaveAttribute('data-verdict', 'right', { timeout: 30_000 });
    await goOn(page);
    await expect(page.getByRole('heading', { level: 1, name: 'Read aloud is done' })).toBeFocused();
    await expect(page.getByText('1 of 16 exercises right first time.')).toBeVisible();
    await expect(page.getByRole('region', { name: 'Your sounds to practise' }).getByRole('listitem')).toHaveText([/^u, as in Salut.*Say “ee”/, /^Letters in grey pencil are silent/]);
    await expectAccessible(page);
    expect((await saved(page)).log.map((entry) => entry.slice(1))).toEqual([[`${unit.id}/salut`, 'aloud', 1], [`${unit.id}/comment-allez-vous`, 'aloud', 0.5], [`${unit.id}/comment-allez-vous`, 'aloud', 1]]);
  });

  test('whoever begins to speak too early is told so, unless all is well', async ({ page }) => {
    const early = 'You may have begun before I was listening. Wait for “Speak now”.';
    await start(page, 'salut');
    await set(page, { after: -0.2 }); // the recording itself begins with 0.12 seconds of silence
    await read(page, 'salut-oo');
    await expect(verdict(page)).toHaveAttribute('data-verdict', 'nearly', { timeout: 30_000 });
    await expect(page.locator('.notes li')).toHaveText([early, /^u sounded like/]);
    await read(page, 'bonsoir', 'Say it again');
    await expect(verdict(page)).toHaveAttribute('data-verdict', 'again', { timeout: 30_000 });
    await expect(page.locator('.notes li')).toHaveText([early, /^That sounded like Bonsoir/]);
    await set(page, { after: 0.4 });
    await read(page, 'salut-oo', 'Say it again');
    await expect(verdict(page)).toHaveAttribute('data-verdict', 'nearly', { timeout: 30_000 });
    await expect(page.locator('.notes li')).toHaveText([/^u sounded like/]);
  });

  test('the longest recording fits into the memory that the listener may use', async ({ page, isMobile }) => {
    test.skip(isMobile, 'once is enough: the listener does not depend on the screen');
    await start(page, 'oui');
    const { marks } = await page.evaluate(async () => {
      const { hear } = await import('./app/listener.js');
      return hear(new Float32Array(13 * 16_000).map((_, i) => Math.sin(i / 10) / 10), { groups: [{ letters: 'oui', sounds: ['w', 'i'] }], sounds: ['w', 'i'] }, []);
    });
    expect(marks).toHaveLength(2);
  });

  test.describe('the app’s own voice', () => {
    test.skip(({ isMobile }) => isMobile, 'once is enough: the listener does not depend on the screen');
    for (const speed of ['', '-slow']) {
      test(`every phrase of the part is accepted${speed && ', also when it is said slowly'}`, async ({ page }) => {
        await start(page, 'oui');
        const ids = [...new Set(steps.map((step) => step.phrase ?? step.line))];
        const answers = await page.evaluate(async ([content, phrases]) => {
          const [{ hear }, { correct }, { join, soundsIn }, { evenOut, resample }] = await Promise.all(['listener', 'coach', 'letters', 'speech'].map((name) => import(`./app/${name}.js`)));
          const all = { ...content.phrases, ...content.lines };
          const others = Object.entries(all).map(([id, { ipa }]) => [id, soundsIn(ipa)]);
          const context = new AudioContext();
          const answers = {};
          for (const [id, file] of phrases) {
            const sound = await context.decodeAudioData(await (await fetch(file)).arrayBuffer());
            const samples = resample(evenOut(sound.getChannelData(0)), context.sampleRate, 16_000);
            const { fr, ipa } = all[id];
            const groups = join(fr, ipa);
            const { verdict, notes } = correct(groups, await hear(samples, { groups, sounds: soundsIn(ipa) }, others));
            answers[id] = [verdict, ...notes];
          }
          return answers;
        }, [unit, ids.map((id) => [id, recording(id + speed)])]);
        expect(answers).toEqual(Object.fromEntries(ids.map((id) => [id, ['right']])));
      });
    }
  });
});

test.describe('without the listener', () => {
  test('learners compare their voice with the app’s by ear, and nothing is marked', async ({ page }) => {
    await start(page, 'oui', { listener: false, lessons: Object.fromEntries([...[1, 2, 3, 'phonics'].map((part) => `${unit.id}/${part}`), `vowels/${unit.vowel}`].map((name) => [name, 1])) });
    await expect(page.getByRole('heading', { level: 1, name: 'Read this aloud.' })).toBeFocused();
    await set(page, { travels: true });
    await read(page, 'oui');
    await expect(page.locator('.notes')).toHaveText('Now compare: tap “Listen”, then “You”.', { timeout: 15_000 });
    await expect(verdict(page)).not.toHaveAttribute('data-verdict');
    await expect(marked(page, 'right')).toHaveCount(0);
    await expect(button(page, 'Continue')).toBeFocused();
    await expectAccessible(page);
    await button(page, 'You').click();
    await expect(button(page, 'You')).toHaveAttribute('data-state', 'playing');
    await goOn(page);
    for (const _ of steps.slice(1)) await button(page, 'Skip').click();
    await expect(page.getByText('Nothing was marked this time, so there is no score.')).toBeVisible();
    await expect(page.getByRole('link', { name: `Conversation: ${unit.conversation.title}` })).toBeVisible();
    expect((await saved(page)).log).toEqual([]);
  });

  test('a problem with the microphone is explained, and trying again works', async ({ page }) => {
    test.slow(); // silence takes seven seconds
    await start(page, 'oui', { listener: false });
    for (const [state, text] of [
      [{ error: 'NotAllowedError', permission: 'prompt' }, 'The microphone is still off.'],
      [{ error: 'NotAllowedError', permission: 'denied' }, 'Your browser blocks the microphone for this app.'],
      [{ error: 'NotFoundError' }, 'I cannot reach a microphone.'],
      [{ error: 'NotReadableError' }, 'Another app is using the microphone.'],
      [{ dead: true }, 'Your phone sends only silence.'],
      [{ dead: false }, 'I did not hear you.'],
      [{ noise: 0.3, says: recording('comment-allez-vous') }, 'It is too noisy here'],
    ]) {
      await set(page, { error: null, permission: 'granted', says: null, ...state });
      await button(page, 'Read aloud').click();
      await expect(page.getByRole('status').filter({ hasText: text })).toBeVisible({ timeout: 15_000 });
      await expect(button(page, 'Read aloud')).toBeFocused();
      await expect(button(page, 'Skip')).toBeEnabled();
    }
    await expectAccessible(page);
    await set(page, { noise: 0.001 });
    await read(page, 'oui');
    await expect(page.locator('.notes')).toContainText('Now compare', { timeout: 15_000 });
    const states = await page.evaluate(() => window.microphone.streams.map((stream) => stream.getTracks()[0].readyState));
    expect(states, 'the microphone is off after each recording').toEqual(['ended', 'ended', 'ended', 'ended']);
  });

  test('leaving the page switches the microphone off', async ({ page }) => {
    await start(page, 'oui', { listener: false });
    await button(page, 'Read aloud').click();
    await expect(button(page, 'Speak now')).toBeVisible();
    await page.getByRole('link', { name: 'Close this lesson' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Bonjour !' })).toBeFocused();
    await expect.poll(() => page.evaluate(() => window.microphone.streams[0].getTracks()[0].readyState)).toBe('ended');
  });

  test('a tap ends the recording before the pause does, and the keyboard is enough', async ({ page, isMobile }) => {
    test.skip(isMobile, 'computers only');
    await start(page, 'merci-monsieur', { listener: false });
    await expect(page.getByRole('listitem').filter({ hasText: 'Waiter' })).toContainText('Voilà');
    await set(page, { says: recording('merci-monsieur') });
    await button(page, 'Read aloud').focus();
    await page.keyboard.press('Enter');
    await expect(button(page, 'I am listening…')).toBeFocused();
    await page.waitForTimeout(700); // the learner speaks
    await page.keyboard.press('Enter');
    await expect(button(page, 'Continue')).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(button(page, 'Say it again')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(button(page, 'I am listening…')).toBeFocused();
    await expect(button(page, 'Continue')).toBeFocused({ timeout: 15_000 });
    await page.keyboard.press('Enter');
    await expect(page.locator('.stage > .sounds')).toContainText('Et toi');
  });
});

test.describe('the download', () => {
  test.use({ onPurpose: /Failed to load resource|ERR_FAILED|TypeError|QuotaExceededError|Load failed|access control|is damaged/ });

  /** A small listener in the place of the real one: three files that can be held back, broken or damaged. asked: the files that were asked for. */
  async function smallListener(page) {
    const bodies = { 'one.bin': 'a'.repeat(3e6), 'two.bin': 'b'.repeat(3e6), 'three.bin': 'c'.repeat(3e6) };
    const small = { asked: [], broken: null, damaged: null, gate: Promise.resolve() };
    await page.route('**/listener/files.json', (route) => route.fulfill({ json: Object.entries(bodies).map(([name, body]) => ({ name, size: body.length, sha256: createHash('sha256').update(body).digest('hex') })) }));
    await page.route('**/listener/*.bin', async (route) => {
      const name = route.request().url().split('/').at(-1);
      small.asked.push(name);
      await small.gate;
      const body = small.damaged === name ? bodies[name].replace('c', 'd') : bodies[name];
      return (small.broken === name ? route.abort() : route.fulfill({ body })).catch(() => {}); // it may have been stopped meanwhile
    });
    return small;
  }

  test('a download that breaks goes on where it stopped', async ({ page }) => {
    const small = await smallListener(page);
    small.broken = 'two.bin';
    await openLesson(page, 'aloud');
    await button(page, 'Download (9 MB)').click();
    await expect(page.getByText('The download stopped. Check your connection')).toBeVisible({ timeout: 15_000 });
    await expectAccessible(page);
    expect(small.asked, 'each file is tried three times').toEqual(['one.bin', 'two.bin', 'two.bin', 'two.bin']);
    Object.assign(small, { broken: null, damaged: 'three.bin' });
    await button(page, 'Go on').click();
    await expect(page.getByText('You can use the rest of the app while you wait.')).toBeVisible();
    await expect(page.getByText('The download stopped. Check your connection'), 'a damaged file is not kept').toBeVisible({ timeout: 15_000 });
    small.damaged = null;
    small.asked.length = 0;
    await button(page, 'Go on').click();
    await expect(page.getByText('The listener is ready.')).toBeVisible();
    expect(small.asked).toEqual(['three.bin']);
  });

  test('it can be paused, and it goes on while the learner visits other pages', async ({ page }) => {
    const small = await smallListener(page);
    let open;
    small.gate = new Promise((resolve) => { open = resolve; });
    await openLesson(page, 'aloud');
    await button(page, 'Download (9 MB)').click();
    await button(page, 'Pause').click();
    await expect(page.getByText('Paused. What is already here is kept.')).toBeVisible();
    await button(page, 'Go on').click();
    await page.getByRole('link', { name: 'Close' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Bonjour !' })).toBeFocused();
    await page.getByRole('link', { name: /^Read aloud/ }).click();
    await expect(button(page, 'Pause'), 'the download is still going on').toBeVisible();
    open();
    await expect(button(page, 'Start reading')).toBeVisible();
    await expect(page.getByText('9 of 9 MB')).toBeVisible();
  });

  test('the listener can be deleted on the page about the app', async ({ page }) => {
    await smallListener(page);
    await page.goto('./#/about');
    await expect(page.getByRole('heading', { name: 'Known limits' })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Delete the listener/ })).toBeHidden();
    await openLesson(page, 'aloud');
    await button(page, 'Download (9 MB)').click();
    await expect(page.getByText('The listener is ready.')).toBeVisible();
    await page.goto('./#/about');
    page.on('dialog', (dialog) => dialog.accept());
    await button(page, 'Delete the listener (9 MB)').click();
    await expect(page.locator('main').getByText('The listener is deleted.')).toBeVisible();
    await expectAccessible(page);
    await openLesson(page, 'aloud');
    await expect(button(page, 'Download (9 MB)')).toBeVisible();
  });

  test('a phone without enough room is told so', async ({ page }) => {
    await smallListener(page);
    await page.addInitScript(() => { Cache.prototype.put = async () => { throw new DOMException('full', 'QuotaExceededError'); }; });
    await openLesson(page, 'aloud');
    await button(page, 'Download (9 MB)').click();
    await expect(page.getByText('There is not enough room for it. It needs 9 MB')).toBeVisible();
    await expect(button(page, 'Practise without it')).toBeVisible();
  });
});
