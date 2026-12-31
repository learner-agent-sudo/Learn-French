// The vowel trainings: the page with all vowels, what each training shows and asks, and the way there from a correction and back.
import { plain } from '../../site/app/french.js';
import { howBothSound, trainingOf } from '../../site/app/training.js';
import { currentStep, goOn, heard, isCard, listenIn, openLesson, prepare, said, saved, sessionAt, stepsOf, trainee, unit, verdict } from './learner.js';
import { pretendMicrophone, read, recording, set } from './microphone.js';
import { expect, expectAccessible, test } from './watch.js';

test.use({ contextOptions: { reducedMotion: 'reduce' } });

const { vowels, letters, phrases } = trainee.unit;
const vowelOf = (id) => vowels.find((vowel) => vowel.id === id);
const nameOf = ({ sound }) => letters[sound].write;
const button = (page, name) => page.getByRole('button', { name, exact: true });
const slider = (page) => page.getByRole('slider');
const marked = (page, mark) => page.locator(`.stage > .sounds [data-mark="${mark}"]`);

/** A training that stands at one of its steps: 0 the mouth, 1 the usual mistake, 2 to 4 listening, 5 to 8 speaking. */
function trainingAt(id, index) {
  const steps = trainingOf(vowelOf(id), () => 0.4);
  return { id: `vowels/${id}`, steps, began: 0, queue: steps.map((_, i) => i).slice(index), tries: steps.map((_, i) => Number(i < index)), first: 0 };
}

/** Opens a training on a phone without the listener. */
async function open(page, id) {
  await page.goto(`./#/vowels/${id}`);
  await button(page, 'Practise without it').click();
  await verdict(page).waitFor();
}

test.describe('the page with all vowels', () => {
  for (const colorScheme of ['light', 'dark']) {
    test(`it opens from the first screen, and is accessible in ${colorScheme} colours`, async ({ page }) => {
      await page.emulateMedia({ colorScheme });
      await page.goto('./');
      await expectAccessible(page);
      await page.getByRole('link', { name: 'Vowels', exact: true }).click();
      await expect(page.getByRole('heading', { level: 1, name: 'Vowels' })).toBeFocused();
      await expect(page).toHaveTitle('Vowels');
      await expect(page.getByRole('link', { name: 'Start with a' })).toHaveAttribute('href', '#/vowels/a');
      await expect(page.locator('.vowels > li')).toHaveCount(vowels.length);
      await expect(page.locator('.vowels a').first()).toHaveAccessibleName('a as in madame');
      await expectAccessible(page);
      await page.getByRole('link', { name: 'Start with a' }).click();
      await expect(page.getByRole('heading', { level: 1, name: 'Vowel training' })).toBeFocused();
      await expect(page.getByText('It is one download of 111 MB')).toBeVisible();
      await expectAccessible(page);
      await page.getByRole('link', { name: 'Close' }).click();
      await expect(page.getByRole('heading', { level: 1, name: 'Vowels' })).toBeFocused();
    });
  }

  test('it says how each vowel goes, and which one to practise now, also on a very small screen', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await prepare(page, { vowels: { a: [2, [1, 1, 1]], ou: [3, ['y', 'o', 'o', 1]], on: [1, Array(12).fill(1)] }, lessons: { 'vowels/a': 2 }, aside: { 'vowels/eu': trainingAt('eu', 3) } });
    await page.goto('./#/vowels');
    await expect(page.getByText('The one to practise now is ou: right 1 of 4.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Practise ou' })).toHaveAttribute('href', '#/vowels/ou');
    const row = (id) => page.locator(`.vowels a[href="#/vowels/${id}"]`);
    await expect(row('a')).toHaveAccessibleName('a as in madame Right 3 of 3 Done');
    await expect(row('ou')).toHaveAccessibleName('ou as in vous Right 1 of 4');
    await expect(row('on')).toHaveAccessibleName(/ Right 10 of the last 10$/);
    await expect(row('eu')).toHaveAccessibleName(/ Begun$/);
    await expect(row('i')).toHaveAccessibleName('i as in merci');
    await expectAccessible(page);
  });
});

test('a training shows the mouth and the usual mistake, trains the ear, and lets the learner speak', async ({ page }) => {
  test.slow(); // four recordings
  await pretendMicrophone(page);
  await listenIn(page);
  await open(page, 'a');
  const played = async (...files) => expect.poll(() => heard(page)).toEqual(files);

  await expect(page.getByRole('heading', { level: 1, name: 'How to say a' })).toBeFocused();
  await expect(page.getByRole('img', { name: /^A mouth, from the side and from the front/ })).toBeVisible();
  await expect(slider(page)).toHaveAttribute('aria-valuetext', 'a');
  await played('a.mp3');
  await button(page, 'The word').click();
  await played('a.mp3', 'madame.mp3');
  await expect(page.locator('dl.facts dt')).toHaveText(Object.keys(vowelOf('a').how));
  await goOn(page);

  await expect(page.getByRole('heading', { level: 1, name: 'Not “muh-dam”' })).toBeFocused();
  expect(await Promise.all((await page.locator('.trap > li').all()).map(said))).toEqual(['Right: Madame !Madam!', 'The mistake: “muh-dam”']);
  await played('a.mp3', 'madame.mp3', 'madame.mp3', 'muh-dam.mp3');
  await goOn(page);

  for (const right of [false, true, true]) {
    const step = await currentStep(page);
    await trainee.answer(page, step, right);
    await expect(verdict(page)).toHaveAttribute('data-verdict', right ? 'right' : 'wrong');
    if (!right) await expect(page.locator('.notes')).toHaveText(`${plain(howBothSound(trainee.unit, step.options)).replaceAll('*', '')} Listen to both, one after the other.`);
    await goOn(page);
  }

  for (const id of vowelOf('a').say) {
    await expect(page.getByRole('heading', { level: 1, name: 'Listen, then say it.' })).toBeFocused();
    await expect(page.getByRole('img', { name: 'The mouth for a' })).toBeVisible();
    await expect.poll(async () => (await heard(page)).at(-1), 'the phrase is heard first').toBe(`${id}.mp3`);
    if (id === 'la') await say(page, 'la');
    else {
      await button(page, 'Skip').click();
      continue;
    }
    await expect(page.locator('.notes')).toHaveText('Now compare: tap “Listen”, then “You”.', { timeout: 15_000 });
    await goOn(page);
  }
  await trainee.answer(page, await currentStep(page)); // the wrong one comes back
  await goOn(page);

  await expect(page.getByRole('heading', { level: 1, name: 'Vowel training is done' })).toBeFocused();
  await expect(page.getByText('2 of 3 listening questions right first time. Without the listener, nothing that you said was marked.')).toBeVisible();
  await expectAccessible(page);
  const { lessons, log, vowels: history } = await saved(page);
  expect(Object.keys(lessons)).toEqual(['vowels/a']);
  expect([log, history], 'nothing that the app would ask again, and nothing that it has not heard').toEqual([[], {}]);
  await expect(page.getByRole('link', { name: 'Lesson 1: Hello and goodbye' })).toBeVisible();
  await button(page, 'Practise again').click();
  await expect(page.getByRole('heading', { level: 1, name: 'How to say a' })).toBeFocused();
});

/** Tap the button, and say a word of the trainings, or a mistake. */
async function say(page, name, words = 'Say it') {
  await set(page, { says: `audio/vowels/${name}.mp3` });
  await button(page, words).click();
}

for (const vowel of vowels) {
  test(`the training of ${nameOf(vowel)}: every wrong choice is explained, and nothing is wider than a very small screen`, async ({ page, isMobile }) => {
    test.skip(!isMobile, 'phones only');
    await page.setViewportSize({ width: 320, height: 568 });
    const narrow = async (step) => expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), JSON.stringify(step)).toBeLessThanOrEqual(0);
    await prepare(page, { quiet: true });
    await open(page, vowel.id);
    await expect(page.getByRole('heading', { level: 1, name: `How to say ${nameOf(vowel)}` })).toBeVisible();
    const asked = new Set();
    for (let step = await currentStep(page); step; step = await currentStep(page)) {
      await narrow(step);
      if (step.do === 'aloud') {
        await expect(page.locator('.stage > .sounds')).toContainText(plain(phrases[step.phrase].fr).replaceAll("'", '’').replace(/ (?=[!?])/g, '\u00a0'));
        await button(page, 'Skip').click();
        continue;
      }
      if (!isCard(step)) {
        const again = asked.has(step.phrase + step.options);
        asked.add(step.phrase + step.options);
        await trainee.answer(page, step, again);
        await expect(verdict(page), JSON.stringify(step)).toHaveAttribute('data-verdict', again ? 'right' : 'wrong');
        if (!again) await expect(page.locator('.notes li')).toHaveText(/^In .+, the vowel is like .+\. In .+, it is like .+\. Listen to both/);
        await narrow(step);
      }
      await goOn(page);
    }
    expect(asked.size).toBe(3);
    await expect(page.getByText('0 of 3 listening questions right first time.')).toBeVisible();
    await expect(page.getByRole('img', { name: `The mouth for ${nameOf(vowel)}` })).toBeVisible();
    await narrow('the last screen');
  });
}

for (const [name, options, id] of [['light colours', {}, 'a'], ['dark colours', { colorScheme: 'dark' }, 'on'], ['a very small screen', { viewport: { width: 320, height: 568 } }, 'eu']]) {
  test.describe(name, () => {
    test.use(options);
    test('every screen of a training is accessible, before and after an answer', async ({ page }) => {
      test.slow(); // each screen is checked twice
      await prepare(page, { session: trainingAt(id, 0) });
      await open(page, id);
      for (const index of [0, 1, 2, 3, 4, 5]) {
        await expectAccessible(page);
        const step = await currentStep(page);
        if (step.do === 'aloud') break;
        if (!isCard(step)) {
          await trainee.answer(page, step, index === 3);
          await expect(verdict(page)).toHaveAttribute('data-verdict', index === 3 ? 'right' : 'wrong');
          if (index < 4) await expectAccessible(page);
        }
        await goOn(page);
      }
    });
  });
}

test('with the sound off, nothing is played before a tap, and a listening question can be passed over', async ({ page }) => {
  await prepare(page, { quiet: true });
  await listenIn(page);
  await open(page, 'u');
  await expect(slider(page)).toHaveAttribute('aria-valuetext', 'u');
  await goOn(page);
  await expect(page.locator('.trap')).toBeVisible();
  await goOn(page);
  await expect(page.getByRole('heading', { level: 1, name: 'Which one do you hear?' })).toBeVisible();
  const { phrase } = await currentStep(page);
  await page.waitForTimeout(500);
  expect(await heard(page)).toEqual([]);
  await button(page, 'Listen').click();
  await expect.poll(() => heard(page)).toEqual([`${phrase}.mp3`]);
  for (let i = 0; i < 3; i++) await button(page, 'I can’t listen now').click();
  await expect(page.getByRole('heading', { level: 1, name: 'Listen, then say it.' })).toBeVisible();
  expect((await saved(page)).quiet).toBe(true);
});

test('a training that was begun goes on where it was, and does not disturb a lesson in progress', async ({ page }) => {
  await prepare(page, { session: sessionAt(1, 4) });
  await open(page, 'ou');
  await goOn(page);
  await goOn(page);
  const step = await currentStep(page);
  await page.reload();
  await button(page, 'Practise without it').click();
  await expect(page.getByRole('heading', { level: 1, name: 'Which one do you hear?' })).toBeVisible();
  expect(await currentStep(page)).toEqual(step);
  await page.getByRole('link', { name: 'Close this training' }).click();
  await expect(page.locator('.vowels a[href="#/vowels/ou"]')).toContainText('Begun');
  await page.goto('./');
  await expect(page.locator('.book-next')).toContainText('Lesson 1');
  await page.getByRole('link', { name: 'Continue', exact: true }).click();
  await expect.poll(async () => (await saved(page)).session.queue[0]).toBe(4);
  expect((await saved(page)).aside['vowels/ou'].queue[0]).toBe(2);
});

test('it is a part of the unit, and the last screen of reading aloud leads to it', async ({ page }) => {
  await prepare(page, { quiet: true, session: { ...sessionAt('aloud', stepsOf('aloud').length - 1), faults: ['y', 'm', 'y', '[t]'] } });
  await page.goto(`./#/unit/${unit.id}`);
  await expect(page.getByRole('link', { name: 'Vowel training How to say a 3 minutes' })).toHaveAttribute('href', '#/vowels/a');
  await openLesson(page, 'aloud');
  await button(page, 'Practise without it').click();
  await button(page, 'Skip').click();
  const advice = page.getByRole('region', { name: 'Your sounds to practise' }).getByRole('listitem');
  await expect(advice).toHaveCount(1);
  await advice.getByRole('link', { name: 'Practise u' }).click();
  await button(page, 'Practise without it').click();
  await expect(page.getByRole('heading', { level: 1, name: 'How to say u' })).toBeFocused();
});

test.describe('the picture', () => {
  test.use({ contextOptions: { reducedMotion: 'no-preference' } });

  test('it moves from the sound that the learner knows to the new one, and then the sound is played', async ({ page }) => {
    await listenIn(page);
    await open(page, 'a');
    await expect(slider(page)).toHaveAttribute('aria-valuetext', '“uh”');
    expect(await heard(page)).toEqual([]);
    const tongue = page.locator('.moving .mouth-tongue').first();
    const before = await tongue.getAttribute('d');
    await expect(slider(page)).toHaveAttribute('aria-valuetext', 'a');
    await expect.poll(() => heard(page)).toEqual(['a.mp3']);
    expect(await tongue.getAttribute('d')).not.toBe(before);
  });

  test('a finger on the slider stops it, and at the end of the slider the sound is played', async ({ page }) => {
    await listenIn(page);
    await open(page, 'a');
    await slider(page).fill('40');
    await page.waitForTimeout(2200); // by itself, it would have arrived
    await expect(slider(page)).toHaveValue('40');
    await expect(slider(page)).toHaveAttribute('aria-valuetext', 'in between');
    expect(await heard(page)).toEqual([]);
    await slider(page).fill('100');
    await expect.poll(() => heard(page)).toEqual(['a.mp3']);
  });
});

test('the keyboard is enough, and the focus is never lost', async ({ page, isMobile }) => {
  test.skip(isMobile, 'computers only');
  await open(page, 'i');
  const has = (locator) => locator.evaluate((element) => element === document.activeElement);
  const tabTo = async (locator) => {
    for (let presses = 0; !(await has(locator)); presses++) {
      if (presses > 30) throw new Error(`The keyboard cannot reach ${locator}`);
      await page.keyboard.press('Tab');
    }
  };
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
  await tabTo(slider(page));
  await page.keyboard.press('Home');
  await expect(slider(page)).toHaveValue('0');
  await page.keyboard.press('ArrowRight');
  await expect(slider(page)).toHaveValue('1');
  await page.keyboard.press('End');
  await expect(slider(page)).toHaveAttribute('aria-valuetext', 'i');
  for (let i = 0; i < 2; i++) {
    await tabTo(button(page, 'Continue'));
    await page.keyboard.press('Enter');
    await expect.poll(() => page.evaluate(() => document.activeElement.matches('h1, input'))).toBe(true);
  }
  const { phrase } = await currentStep(page);
  const first = page.getByRole('radio').first();
  await tabTo(first);
  await page.keyboard.press(await first.inputValue() === phrase ? 'Space' : 'ArrowDown'); // the options stand in any order
  await tabTo(button(page, 'Check'));
  await page.keyboard.press('Enter');
  await expect(verdict(page)).toHaveAttribute('data-verdict', 'right');
  await expect(button(page, 'Continue')).toBeFocused();
});

test.describe('with the listener', () => {
  test.slow(); // each test downloads the listener, and the recordings take their time
  test.describe.configure({ mode: 'default' }); // one after another: the listener alone keeps a computer busy

  /** Opens the app with the listener, as on a later visit. */
  async function start(page, address, state) {
    await pretendMicrophone(page);
    await prepare(page, { quiet: true, ...state });
    await page.goto('./#/about');
    await page.evaluate(async () => { await (await import('./app/listener.js')).download(() => {}); });
    await page.goto(`./#/${address}`);
    await verdict(page).waitFor();
  }
  const judged = (page, result) => expect(verdict(page)).toHaveAttribute('data-verdict', result, { timeout: 30_000 });

  test('the app judges this vowel only: a mistake is explained, and a doubt is not good enough', async ({ page }) => {
    await start(page, 'vowels/a', { session: trainingAt('a', 5) });
    const advice = 'English weakens vowels like this, French does not. Drop your jaw and say a full “ah”.';
    await say(page, 'le');
    await judged(page, 'wrong');
    await expect(page.locator('.notes')).toHaveText(`a sounded like “uh”. ${advice}`);
    await expect(marked(page, 'off')).toHaveText(['a']);
    await expect(page.getByRole('link', { name: 'Practise a' }), 'the learner is there already').toHaveCount(0);
    await expectAccessible(page);
    await say(page, 'la', 'Say it again');
    await judged(page, 'right');
    await goOn(page);
    await say(page, 'ca-va');
    await judged(page, 'right');
    await expect(marked(page, 'right'), 'nothing is said about the other sounds').toHaveText(['a', 'a']);
    await goOn(page);
    await say(page, 'muh-dam'); // for "madame", which the listener knows so well that it nearly overhears this
    await judged(page, 'nearly');
    await expect(marked(page, 'unsure')).toHaveText(['a']);
    await expect(page.locator('.notes')).toHaveText(`I am not sure about the first a. It was close to “uh”. ${advice}`);
    await expectAccessible(page);
    await say(page, 'madame', 'Say it again');
    await judged(page, 'right');
    await goOn(page);
    await say(page, 'cafe'); // but the screen says "Bonjour, madame !"
    await judged(page, 'again');
    await expect(page.locator('.notes')).toHaveText('I could not match this with the phrase. Listen to it first, then read it a little more slowly.');
    await say(page, 'bonjour-madame', 'Say it again');
    await judged(page, 'right');
    await goOn(page);
    await expect(page.getByRole('heading', { level: 1, name: 'Vowel training is done' })).toBeFocused();
    await expect(page.getByText('Your a: right 8 of 10.')).toBeVisible();
    const { log, vowels: { a: [, history] } } = await saved(page);
    expect(history).toEqual(['ø', 1, 1, 1, 'ø', 1, 1, 1, 1, 1]);
    expect(log).toEqual([]);
  });

  test('a correction in “Read aloud” leads to the training, and the training back to the phrase', async ({ page }) => {
    await start(page, `unit/${unit.id}/aloud`, { session: sessionAt('aloud', stepsOf('aloud').findIndex(({ phrase }) => phrase === 'salut')) });
    await read(page, 'salut-oo');
    await judged(page, 'nearly');
    expect((await saved(page)).vowels.u[1]).toHaveLength(1);
    expect((await saved(page)).vowels.a[1], 'what is right counts, too').toEqual([1]);
    await expectAccessible(page);
    await page.getByRole('link', { name: 'Practise u' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'How to say u' })).toBeFocused();
    for (let step = await currentStep(page); step; step = await currentStep(page)) {
      if (step.do === 'aloud') await button(page, 'Skip').click();
      else {
        if (!isCard(step)) await trainee.answer(page, step);
        await goOn(page);
      }
    }
    await page.getByRole('link', { name: 'Go on reading aloud' }).click();
    await expect(page.locator('.stage > .sounds')).toContainText('Salut');
    expect((await saved(page)).session.id).toBe(`${unit.id}/aloud`);
  });

  test('a weak a in “Read aloud” is no mistake, but a doubt, and that leads to the training, too', async ({ page }) => {
    await start(page, `unit/${unit.id}/aloud`, { session: sessionAt('aloud', stepsOf('aloud').findIndex(({ line }) => line === 'bonjour-madame')) });
    await read(page, 'bonjour-muh-dam');
    await judged(page, 'right');
    await expect(marked(page, 'unsure')).toHaveText(['a']);
    await expect(page.locator('.notes')).toContainText('I am not sure about the first a in madame');
    await expect(page.locator('.notes')).toContainText('It was close to “uh”. English weakens vowels like this, French does not. Drop your jaw and say a full “ah”.');
    expect((await saved(page)).vowels.a[1], 'a doubt counts neither as right nor as wrong').toEqual([1]);
    await expectAccessible(page);
    await page.getByRole('link', { name: 'Practise a' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'How to say a' })).toBeFocused();
  });

  /** What the app says to recordings that are said in a training: [vowel, the word on the screen, the recording] -> { "a: madame <- muh-dam": 'nearly' } */
  const answers = (page, list) => page.evaluate(async ([content, all]) => {
    const [{ hear }, { correctVowel }, { join, soundsIn }, { evenOut, resample }, { vowelOf: belongs }] = await Promise.all(['listener', 'coach', 'letters', 'speech', 'training'].map((name) => import(`./app/${name}.js`)));
    const context = new AudioContext();
    const found = {};
    for (const [id, phrase, name] of all) {
      const sound = await context.decodeAudioData(await (await fetch(name.includes('/') ? name : `audio/vowels/${name}.mp3`)).arrayBuffer());
      const samples = resample(evenOut(sound.getChannelData(0)), context.sampleRate, 16_000);
      const { fr, ipa } = content.phrases[phrase];
      const groups = join(fr, ipa);
      const heardNow = await hear(samples, { groups, sounds: soundsIn(ipa), strict: true }, []);
      const asked = heardNow.marks.filter((one) => one.sound && belongs(content.vowels, one.sound)?.id === id);
      found[`${id}: ${phrase} <- ${name}`] = correctVowel(groups, heardNow, asked).verdict;
    }
    return found;
  }, [trainee.unit, list]);

  test.describe('the app’s own voice', () => {
    test.skip(({ isMobile }) => isMobile, 'once is enough: the listener does not depend on the screen');

    for (const speed of ['', '-slow']) {
      test(`every word of the trainings is accepted${speed && ', also when it is said slowly'}`, async ({ page }) => {
        await start(page, 'vowels/a', {});
        const list = vowels.flatMap(({ id, say: words }) => words.map((word) => [id, word, word + speed]));
        const wrong = Object.entries(await answers(page, list)).filter(([, verdictNow]) => verdictNow !== 'right');
        expect(Object.fromEntries(wrong)).toEqual({});
      });
    }

    test('every usual mistake is noticed', async ({ page }) => {
      await start(page, 'vowels/a', {});
      const list = [...vowels.flatMap(({ id, trap: { right, wrong } }) => ['', '-slow'].map((speed) => [id, right, wrong + speed])), ['a', 'bonjour-madame', recording('bonjour-muh-dam')]];
      const missed = Object.entries(await answers(page, list)).filter(([, verdictNow]) => verdictNow === 'right');
      expect(Object.fromEntries(missed)).toEqual({});
    });
  });
});
