// What happens around the exercises: sound, going back later, small slips, and browsers that do not cooperate.
import { answer, check, currentStep, goOn, heard, isCard, learnerOf, listenIn, openLesson, prepare, said, saved, sessionAt, startAt as start, stepAt as at, stepsOf, unit, verdict } from './learner.js';
import { expect, test } from './watch.js';

test.describe('sound', () => {
  test('a new phrase is said by itself, and again at normal or slow speed', async ({ page }) => {
    await listenIn(page);
    await page.goto('./');
    await page.getByRole('link', { name: 'Start', exact: true }).click();
    await expect.poll(() => heard(page)).toEqual(['bonjour.mp3']);
    await page.getByRole('button', { name: 'Slowly' }).click();
    await expect.poll(() => heard(page)).toEqual(['bonjour.mp3', 'bonjour-slow.mp3']);
    await page.getByRole('button', { name: 'Listen', exact: true }).click();
    await expect.poll(() => heard(page)).toEqual(['bonjour.mp3', 'bonjour-slow.mp3', 'bonjour.mp3']);
    await expect(page.getByRole('button', { name: 'Listen', exact: true })).toHaveAttribute('data-state', 'playing');
    await expect(page.getByRole('button', { name: 'Listen', exact: true })).toHaveAttribute('data-state', 'ready', { timeout: 5_000 });
  });

  test('when the browser wants a tap before any sound, the learner is told', async ({ page }) => {
    await page.addInitScript(() => { HTMLMediaElement.prototype.play = () => Promise.reject(new DOMException('Not yet', 'NotAllowedError')); });
    await openLesson(page, 1);
    await expect(page.getByText('Tap “Listen” to hear it.')).toBeVisible();
    await goOn(page);
    await expect(page.getByRole('heading', { level: 1, name: 'Salut !' })).toBeFocused();
  });

  test('“I can’t listen now” turns listening into reading, until sound is switched on again', async ({ page }) => {
    await listenIn(page);
    await start(page, 1, at(1, 'hear', 'salut'));
    await page.getByRole('button', { name: 'I can’t listen now' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'What does this mean?' })).toBeFocused();
    const before = await heard(page);
    await page.getByRole('radio', { name: 'Hi! (also: Bye!)' }).check();
    await check(page);
    await expect(verdict(page)).toHaveAttribute('data-verdict', 'right');
    await goOn(page);
    for (let step = await currentStep(page); step.do !== 'write'; step = await currentStep(page)) {
      if (!isCard(step)) await answer(page, step.do === 'hear' ? { ...step, do: 'mean', options: [] } : step);
      await goOn(page);
    }
    await expect(page.getByRole('heading', { name: 'Type this in French.' })).toBeVisible();
    expect(await heard(page), 'nothing is said while sound is off').toEqual(before);
    expect((await saved(page)).log.filter((entry) => entry[2] === 'hear'), 'reading is not logged as listening').toEqual([]);
    await expect(page.getByRole('switch', { name: 'Sound' })).not.toBeChecked();
    await page.getByRole('switch', { name: 'Sound' }).click();
    await expect(page.getByRole('switch', { name: 'Sound' })).toBeChecked();
    await expect(page.getByRole('heading', { name: 'Type what you hear.' })).toBeVisible();
    await expect.poll(async () => (await heard(page)).at(-1)).toBe('bonjour.mp3');
  });

  test('switching the sound on or off keeps the pairs that are already found', async ({ page }) => {
    await listenIn(page);
    await start(page, 1, at(1, 'match'), { quiet: true });
    const tile = (name) => page.getByRole('button', { name, exact: true });
    await tile('Bonjour !').click();
    await tile(unit.phrases.bonjour.en).click();
    await expect(page.locator('.pair')).toHaveCount(2);
    expect(await heard(page)).toEqual([]);
    await page.getByRole('switch', { name: 'Sound' }).click();
    await expect(page.locator('.pair')).toHaveCount(2);
    await tile('Bonsoir !').click();
    await expect.poll(() => heard(page)).toEqual(['bonsoir.mp3']);
  });

  test.describe('without a connection', () => {
    test.use({ onPurpose: /Failed to load resource|ERR_FAILED/ });
    test('a recording that cannot be loaded is explained, and the lesson goes on', async ({ page }) => {
      await page.route('**/audio/**', (route) => route.abort());
      await openLesson(page, 1);
      await page.getByRole('button', { name: 'Listen', exact: true }).click();
      await expect(page.getByText('The recording could not be loaded.')).toBeVisible();
      await goOn(page);
      await expect(page.getByRole('heading', { level: 1, name: 'Salut !' })).toBeVisible();
    });
  });
});

test.describe('writing', () => {
  const accents = (page) => page.getByRole('group', { name: 'Accents and signs' });

  test('the screen says that the answer is typed, and extra keys only appear when they are wanted', async ({ page }) => {
    await start(page, 1, at(1, 'write', 'bonjour'));
    const box = page.getByRole('textbox', { name: 'Type what you hear.' });
    const wanted = page.getByRole('button', { name: 'Need an accent, like é or ç?' });
    await expect(box).toHaveAttribute('placeholder', 'Type with your keyboard');
    await expect(box, 'the hint is English').toHaveAttribute('lang', 'en');
    await expect(accents(page), 'a learner took them for the list of answers').toBeHidden();
    await wanted.click();
    await expect(wanted).toHaveAttribute('aria-expanded', 'true');
    await expect(box, 'or the keyboard of a phone would close').toBeFocused();
    await accents(page).getByRole('button', { name: 'ç' }).click();
    await expect(box).toHaveValue('ç');
    await expect(box, 'the answer is French').toHaveAttribute('lang', 'fr');
    await box.fill('bonjour');
    await check(page);
    await expect(accents(page)).toHaveCount(0);
    await goOn(page);
    await expect(accents(page), 'they stay as the learner left them').toBeVisible();
    await wanted.click();
    await expect(accents(page)).toBeHidden();
    await box.fill('sal ut');
    await check(page);
    await expect(verdict(page)).toHaveAttribute('data-verdict', 'nearly');
    await expect(accents(page), 'none of them would help').toBeHidden();
  });

  test('a missing accent is almost right: it can be corrected at once, with the accent keys', async ({ page }) => {
    await start(page, 3, at(3, 'write', 'ca-va'));
    const box = page.getByRole('textbox', { name: 'Type what you hear.' });
    await expect(box).toBeFocused();
    await expect(accents(page)).toBeHidden();
    await expect(page.getByRole('button', { name: 'Check' })).toBeDisabled();
    await box.fill('ca va');
    await check(page);
    await expect(verdict(page)).toHaveAttribute('data-verdict', 'nearly');
    const advice = 'Write ça with ç: the small tail makes the c sound like s.';
    await expect(page.locator('.notes')).toHaveText(advice);
    await expect(page.locator('#announce'), 'a screen reader says it too').toHaveText(`Almost. ${advice}`);
    await expect(box).toBeFocused();
    await box.evaluate((input) => input.setSelectionRange(0, 1));
    await page.getByRole('button', { name: 'ç', exact: true }).click();
    await expect(box).toHaveValue('ça va');
    await expect(box).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(verdict(page)).toHaveAttribute('data-verdict', 'right');
    const { log, session } = await saved(page);
    expect(log.map((entry) => entry.slice(1))).toEqual([[`${unit.id}/ca-va`, 'write', 0.5]]);
    expect(session.first, 'it needed a hint, so it was not right first time').toBe(0);
    expect(session.queue, 'it does not come back').not.toContain(at(3, 'write', 'ca-va'));
  });

  test('a second slip shows the right spelling and brings the word back', async ({ page }) => {
    await start(page, 3, at(3, 'write', 'ca-va'));
    await page.getByRole('textbox').fill('ca va');
    await check(page);
    await check(page);
    await expect(verdict(page)).toHaveAttribute('data-verdict', 'wrong');
    await expect(page.locator('.right-answer')).toContainText('Ça va');
    await expect(page.getByText('This one comes back before the end.')).toBeVisible();
  });

  test('wrong letters are corrected one by one, and capitals and end signs do not matter', async ({ page }) => {
    await start(page, 1, at(1, 'write', 'bonjour'));
    await page.getByRole('textbox').fill('BONGOUR');
    await check(page);
    await expect(page.locator('.correction s')).toHaveText('g');
    await expect(page.locator('.correction b')).toHaveText('j');
    await goOn(page);
    await page.getByRole('textbox').fill('  SALUT!! ');
    await check(page);
    await expect(verdict(page)).toHaveAttribute('data-verdict', 'right');
  });

  test('“I don’t know” shows the answer, and holding Enter does not skip it', async ({ page }) => {
    await start(page, 1, at(1, 'write', 'bonjour'));
    await page.getByRole('button', { name: 'I don’t know' }).click();
    await expect(page.locator('.right-answer')).toContainText('Bonjour');
    await goOn(page);
    await page.getByRole('textbox').fill('salu');
    await page.keyboard.down('Enter');
    await page.keyboard.down('Enter'); // the keyboard repeats a key that is held
    await page.keyboard.up('Enter');
    await expect(page.locator('.notes')).toHaveText('You cannot hear the t in salut, but it is written.');
  });
});

test.describe('typing a word that is missing', () => {
  const second = learnerOf('02-je-mappelle');
  const sentence = (page) => page.locator('#sentence');

  /** The exercise about one sentence. */
  async function open(page, line) {
    const part = second.unit.lessons.findIndex(({ steps }) => steps.some((step) => step.do === 'form' && step.line === line)) + 1;
    await second.startAt(page, part, second.stepsOf(part).findIndex((step) => step.do === 'form' && step.line === line));
  }

  test('it appears in the sentence as it is typed, and the whole sentence is said afterwards', async ({ page }) => {
    await listenIn(page);
    await open(page, 'nous-sommes-de-nice');
    await expect(page.getByRole('heading', { level: 1, name: 'Type the missing word.' })).toBeVisible();
    await expect(page.getByText('We’re from Nice.')).toBeVisible();
    // A word with a silent letter is on the page twice, whole for the ear and drawn for the eye: this leaves a space after it.
    await expect(page.getByRole('textbox')).toHaveAccessibleDescription(/We’re from Nice\. Nous gap .*de Nice\. Use être ?, “to be”\./);
    await page.getByRole('textbox').fill('sommes');
    expect(await said(sentence(page))).toBe('Nous sommes de Nice.');
    expect(await heard(page), 'the recording would give the answer away').toEqual([]);
    await check(page);
    await expect(verdict(page)).toHaveAttribute('data-verdict', 'right');
    await expect.poll(() => heard(page)).toEqual(['nous-sommes-de-nice.mp3']);
    expect((await saved(page)).log.map((entry) => entry.slice(1))).toEqual([[`${second.unit.id}/nous-sommes-de-nice`, 'form', 1]]);
  });

  test('another form of the same verb is explained, and the right one takes its place', async ({ page }) => {
    await open(page, 'nous-sommes-de-nice');
    await page.getByRole('textbox').fill('êtes');
    await check(page);
    await expect(verdict(page)).toHaveAttribute('data-verdict', 'wrong');
    expect(await said(page.locator('.notes li').first())).toBe('êtes goes with vous.');
    expect(await said(page.locator('.notes li').last())).toBe('With nous, the form is sommes, with two m’s.');
    expect(await said(sentence(page))).toBe('Nous sommes de Nice.');
    await expect(page.getByText('You wrote: êtes')).toBeVisible();
  });

  test('a missing accent can be corrected at once', async ({ page }) => {
    await open(page, 'vous-etes-fatigues');
    await page.getByRole('textbox').fill('etes');
    await check(page);
    await expect(verdict(page)).toHaveAttribute('data-verdict', 'nearly');
    await page.getByRole('textbox').evaluate((input) => input.setSelectionRange(0, 1));
    await page.getByRole('button', { name: 'ê', exact: true }).click();
    expect(await said(sentence(page))).toBe('Vous êtes fatigués ?');
    await page.keyboard.press('Enter');
    await expect(verdict(page)).toHaveAttribute('data-verdict', 'right');
    expect((await saved(page)).log.at(-1).at(-1)).toBe(0.5);
  });

  test('above the keyboard of a phone, everything that is needed is in view', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'phones only');
    await page.setViewportSize({ width: 360, height: 471 });
    await open(page, 'nous-sommes-de-nice');
    for (const part of [page.locator('#meaning'), sentence(page), page.locator('#hint'), page.getByRole('textbox'), page.getByRole('button', { name: 'I don’t know' }), page.getByRole('button', { name: 'Check' })]) {
      await expect(part).toBeInViewport({ ratio: 1 });
    }
    const [field, foot] = await Promise.all([page.getByRole('textbox').boundingBox(), page.locator('.lesson-foot').boundingBox()]);
    expect(field.y + field.height, 'the buttons do not cover the field').toBeLessThanOrEqual(foot.y);
  });
});

test.describe('silent letters', () => {
  test('a letter that is said does not count as silent, even next to the right answer', async ({ page }) => {
    await start(page, 1, at(1, 'silent', 'salut'));
    const word = page.getByRole('group', { name: 'Salut' });
    await word.getByRole('button', { name: 't', exact: true }).click();
    await word.getByRole('button', { name: 'S', exact: true }).click();
    await check(page);
    await expect(verdict(page)).toHaveAttribute('data-verdict', 'wrong');
    await expect(page.locator('.notes')).toHaveText('Look only at the last letter of each word.');
  });

  test('a last letter that is said is explained by name', async ({ page }) => {
    await start(page, 3, at(3, 'silent', 'comment-allez-vous'));
    for (const word of ['Comment', 'allez', 'vous']) {
      await page.getByRole('group', { name: word }).getByRole('button').last().click();
    }
    await check(page);
    await expect(verdict(page)).toHaveAttribute('data-verdict', 'wrong');
    await expect(page.locator('.notes')).toHaveText('You do hear the t at the end of Comment here.');
  });

  test('a letter that was tapped by mistake can be tapped again', async ({ page }) => {
    await start(page, 1, at(1, 'silent', 'salut'));
    const letters = page.getByRole('group', { name: 'Salut' }).getByRole('button');
    await letters.first().click();
    await letters.first().click();
    await expect(page.getByRole('button', { name: 'Check' })).toBeDisabled();
    await letters.last().click();
    await check(page);
    await expect(verdict(page)).toHaveAttribute('data-verdict', 'right');
  });
});

test.describe('progress', () => {
  test('a lesson can be left and continued later at the same place', async ({ page }) => {
    await openLesson(page, 1);
    await goOn(page);
    await goOn(page);
    await expect(page.getByRole('heading', { name: 'Which one do you hear?' })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Which one do you hear?' })).toBeVisible();
    await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '2');
    await page.getByRole('link', { name: 'Close this lesson' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Bonjour !' })).toBeFocused();
    await expect(page.getByRole('link', { name: /Lesson 1.*Continue/ })).toBeVisible();
    await page.getByRole('link', { name: 'Back to your units' }).click();
    await page.getByRole('link', { name: 'Continue', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Which one do you hear?' })).toBeVisible();
  });

  test('after a lesson the next one is offered, on the last screen and at home', async ({ page }) => {
    const last = unit.lessons[0].steps.length - 1;
    await start(page, 1, last);
    await answer(page, unit.lessons[0].steps[last]);
    await goOn(page);
    await expect(page.getByRole('link', { name: 'Lesson 2: Please and thank you' })).toBeVisible();
    await page.goto('./');
    await expect(page.getByRole('region', { name: 'Bonjour !' })).toContainText('Lesson 2, 7 minutes');
    await page.getByRole('link', { name: 'All lessons and phrases' }).click();
    await expect(page.getByRole('link', { name: /Lesson 1.*Done/ })).toBeVisible();
  });

  test('a lesson that got new steps since it was saved goes on at the same place, with the new steps first', async ({ page }) => {
    const steps = stepsOf(1).filter((step) => !['sounds', 'boxes'].includes(step.do)); // the lesson before phonics came
    const here = steps.findIndex((step) => step.do === 'write');
    const missed = steps.findIndex((step) => step.do === 'match');
    const queue = [...steps.keys()].slice(here).concat(missed);
    await prepare(page, { session: { ...sessionAt(1, 0), steps, queue, tries: steps.map((_, index) => Number(index < here)), first: 3 } });
    await openLesson(page, 1);
    await expect(page.getByRole('heading', { name: 'How to write Bonjour' })).toBeVisible();
    await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuenow', String(here - 1));
    await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuemax', String(stepsOf(1).length));
    const seen = [];
    for (let step = await currentStep(page); step; step = await currentStep(page)) {
      seen.push(`${step.do} ${step.phrase ?? ''}`.trim());
      if (step.do === 'match') break;
      if (isCard(step)) await goOn(page);
      else {
        await answer(page, step, true);
        await goOn(page);
      }
    }
    expect(seen).toEqual(['sounds bonjour', 'boxes bonjour', 'sounds salut', 'boxes salut', 'write bonjour', 'write salut', 'talk', 'match']);
    await expect(page.locator('.step-label')).toHaveText('Once more');
  });

  test('the phonics quiz in the middle of a lesson: the learner keeps their place in both', async ({ page }) => {
    await prepare(page, { session: sessionAt(1, at(1, 'write', 'bonjour')) });
    await page.goto('./');
    await page.getByRole('link', { name: 'Phonics' }).click();
    await page.getByRole('link', { name: 'Quiz: 10 questions' }).click();
    await expect(page.getByRole('button', { name: 'Check' })).toBeVisible();
    await answer(page, await currentStep(page));
    await goOn(page);
    const quiz = (await saved(page)).session;
    expect(quiz.queue).toHaveLength(9);
    await page.goto('./');
    await expect(page.getByText('Lesson 1, 7 minutes')).toBeVisible();
    await page.getByRole('link', { name: 'Continue' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Type what you hear.' })).toBeVisible();
    expect(await currentStep(page)).toEqual({ do: 'write', phrase: 'bonjour' });
    await page.goto('./#/phonics');
    await page.getByRole('link', { name: 'Continue the quiz' }).click();
    await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '1');
    expect((await saved(page)).session).toEqual(quiz);
    for (let step = await currentStep(page); step; step = await currentStep(page)) {
      await answer(page, step);
      await goOn(page);
    }
    await page.getByRole('link', { name: 'Lesson 1: Hello and goodbye' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Type what you hear.' })).toBeVisible();
  });

  test('progress can be deleted, but only after a confirmation', async ({ page }) => {
    await prepare(page, { session: sessionAt(2, 3), lessons: { [`${unit.id}/1`]: 1 } });
    await page.goto('./#/about');
    page.once('dialog', (dialog) => dialog.dismiss());
    await page.getByRole('button', { name: 'Delete my progress' }).click();
    expect((await saved(page)).lessons).toEqual({ [`${unit.id}/1`]: 1 });
    page.once('dialog', (dialog) => dialog.accept());
    await page.getByRole('button', { name: 'Delete my progress' }).click();
    await expect(page.locator('main').getByText('Your progress is deleted.')).toBeVisible();
    await page.getByRole('link', { name: 'Back to your units' }).click();
    await expect(page.getByRole('link', { name: 'Start', exact: true })).toBeVisible();
  });

  test('unreadable progress does not stop the app', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('learn-french', '{broken'));
    await page.goto('./');
    await expect(page.getByRole('link', { name: 'Start', exact: true })).toBeVisible();
  });

  test('a browser that keeps nothing can still do a lesson, and says so at the end', async ({ page }) => {
    await page.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('Blocked', 'SecurityError'); } }));
    await openLesson(page, 1);
    for (const step of unit.lessons[0].steps) {
      if (!isCard(step)) await answer(page, step);
      await goOn(page);
    }
    await expect(page.getByText('Your browser is not keeping your progress.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Lesson 2: Please and thank you' })).toBeVisible();
  });
});

test('a conversation with one wrong reply comes back, even if it ends well', async ({ page }) => {
  await start(page, 1, at(1, 'talk'));
  const { lines } = unit.lessons[0].steps[at(1, 'talk')];
  const [first, second] = lines.filter((line) => line.choices);
  const wrong = first.choices.find((choice) => choice !== first.answer);
  await page.locator(`input[value="${wrong}"]`).check();
  await check(page);
  await goOn(page);
  await page.locator(`input[value="${second.answer}"]`).check();
  await check(page);
  await expect(verdict(page)).toHaveAttribute('data-verdict', 'right');
  await expect(page.getByText('This conversation comes back before the end, because of an earlier reply.')).toBeVisible();
});

test.describe('when a part of the app cannot be loaded', () => {
  test.use({ onPurpose: /Failed to load resource|ERR_FAILED|Failed to fetch|Load failed|Blocked by Web Inspector/ });

  test('a page without its lesson file says so, and works again later', async ({ page }) => {
    await page.addInitScript(() => sessionStorage.setItem('learn-french-again', String(Date.now()))); // start.js has just tried its remedy
    await page.route('**/units/01-bonjour.json', (route) => route.abort());
    await page.goto('./');
    await expect(page.getByRole('heading', { level: 1, name: 'This page could not be loaded' })).toBeVisible();
    await page.unroute('**/units/01-bonjour.json');
    await page.goto('./#/unit/01-bonjour');
    await expect(page.getByRole('heading', { level: 1, name: 'Bonjour !' })).toBeVisible();
  });

  test('the page says so instead of staying empty', async ({ page }) => {
    await page.route('**/app/lesson.js', (route) => route.abort());
    await page.goto('./');
    await expect(page.getByRole('heading', { name: 'The app is still loading' })).toBeHidden();
    await expect(page.getByRole('heading', { name: 'The app is still loading' })).toBeVisible({ timeout: 5_000 });
  });
});

test('addresses that do not exist lead to a useful page', async ({ page }) => {
  await page.goto('./#/unit/99-nothing');
  await expect(page.getByRole('heading', { level: 1, name: 'Learn French' })).toBeVisible();
  await page.goto('./#/unit/01-bonjour/99');
  await expect(page.getByRole('heading', { level: 1, name: 'Bonjour !' })).toBeVisible();
});
