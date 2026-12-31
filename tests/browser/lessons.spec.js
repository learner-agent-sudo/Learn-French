// Plays the lessons from beginning to end.
import { answer, currentStep, exercisesIn, goOn, hurryFilms, isCard, openLesson, prepare, saved, stepsOf, trainee, unit, verdict, without } from './learner.js';
import { expect, test } from './watch.js';

test.use({ contextOptions: { reducedMotion: 'reduce' } }); // long tests need not wait for animations

for (const [part, name] of [[1, 'Lesson 1'], [2, 'Lesson 2'], [3, 'Lesson 3'], ['watch', 'Listening']]) {
  const steps = stepsOf(part);

  test(`${name}: every right answer is accepted`, async ({ page }) => {
    await openLesson(page, part);
    for (const step of steps) {
      expect(await currentStep(page)).toEqual(step);
      if (!isCard(step)) {
        await answer(page, step);
        await expect(verdict(page), JSON.stringify(step)).toHaveAttribute('data-verdict', 'right');
      }
      await goOn(page);
    }
    await expect(page.getByRole('heading', { level: 1, name: `${name} is done` })).toBeFocused();
    const count = exercisesIn(steps);
    await expect(page.getByText(`${count} of ${count} exercises right first time.`)).toBeVisible();
    await expect(page.getByText('Worth another look')).toBeHidden();
    const { lessons, session, log } = await saved(page);
    expect(Object.keys(lessons)).toEqual([`${unit.id}/${part}`]);
    expect(session).toBeNull();
    expect(log.length).toBeGreaterThan(part === 'watch' ? 3 : 10);
    const known = ([where, name]) => (where === 'letters' ? unit.letters : { ...unit.phrases, ...unit.lines })[name];
    expect(log.every(([, name, , result]) => result === 1 && known(name.split('/')))).toBe(true);
  });

  test(`${name}: every wrong answer is explained and comes back`, async ({ page }) => {
    await openLesson(page, part);
    const seen = new Set();
    for (let step = await currentStep(page); step; step = await currentStep(page)) {
      if (isCard(step)) { await goOn(page); continue; }
      const text = JSON.stringify(step);
      const again = seen.has(text);
      if (again) await expect(page.getByText('Once more')).toBeVisible();
      seen.add(text);
      await answer(page, step, again);
      await expect(verdict(page), text).toHaveAttribute('data-verdict', again ? 'right' : 'wrong');
      if (!again) {
        await expect(page.getByText('This one comes back before the end.'), text).toBeVisible();
        // the learner sees what was right, or why the answer was wrong
        expect(await page.locator('.right-answer, .notes li').count(), text).toBeGreaterThan(0);
      }
      await goOn(page);
    }
    const count = exercisesIn(steps);
    expect(seen.size).toBe(count);
    await expect(page.getByText(`0 of ${count} exercises right first time.`)).toBeVisible();
    await expect(page.getByRole('region', { name: 'Worth another look' }).getByRole('listitem').first()).toBeVisible();
  });
}

test('the phonics quiz: every right answer is accepted', async ({ page }) => {
  await prepare(page, { lessons: Object.fromEntries([1, 2, 3].map((part) => [`${unit.id}/${part}`, 1])) });
  await page.goto('./');
  await expect(page.getByText('Phonics quiz, 3 minutes')).toBeVisible();
  await page.getByRole('link', { name: 'Start', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Check' })).toBeVisible();
  const { session } = await saved(page);
  expect(session.steps).toHaveLength(10);
  for (const step of session.steps) {
    await answer(page, step);
    await expect(verdict(page), JSON.stringify(step)).toHaveAttribute('data-verdict', 'right');
    await goOn(page);
  }
  await expect(page.getByRole('heading', { level: 1, name: 'Phonics quiz is done' })).toBeFocused();
  await expect(page.getByText('10 of 10 exercises right first time.')).toBeVisible();
  const { log } = await saved(page);
  expect(log.map(([, name, , result]) => [name, result])).toEqual(session.steps.map((step) => [`letters/${step.key}`, 1]));
  await expect(page.getByRole('link', { name: 'Vowel training: How to say a' })).toBeVisible();
});

test('the phonics quiz: every wrong answer is explained and comes back, and the last screen lists the letters', async ({ page }) => {
  await prepare(page, { lessons: { [`${unit.id}/1`]: 1 } });
  await openLesson(page, 'phonics');
  const { session } = await saved(page);
  for (const [index, step] of [...session.steps, ...session.steps].entries()) {
    const again = index >= session.steps.length;
    expect(await currentStep(page)).toEqual(step);
    await answer(page, step, again);
    await expect(verdict(page), JSON.stringify(step)).toHaveAttribute('data-verdict', again ? 'right' : 'wrong');
    if (!again) await expect(page.locator('.notes li'), JSON.stringify(step)).toHaveCount(1);
    await goOn(page);
  }
  await expect(page.getByText('0 of 10 exercises right first time.')).toBeVisible();
  const lines = page.getByRole('region', { name: 'Worth another look' }).getByRole('listitem');
  await expect(lines).toHaveCount(new Set(session.steps.map((step) => step.key)).size);
  await expect(lines.first().getByRole('button', { name: /^Listen to “/ })).toBeVisible();
});

test('the unit check asks 12 mixed questions, and new ones the next time', async ({ page }) => {
  await prepare(page, { lessons: Object.fromEntries([1, 2, 3, 'phonics', 'aloud', 'conversation', 'watch'].map((part) => [`${unit.id}/${part}`, 1]).concat([[`vowels/${unit.vowel}`, 1]])) });
  await page.goto('./');
  await expect(page.getByText('Unit check, 4 minutes')).toBeVisible();
  await page.getByRole('link', { name: 'Start', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Check' })).toBeVisible();
  const rounds = [];
  for (let round = 0; round < 2; round++) {
    const { session } = await saved(page);
    expect(session.steps).toHaveLength(12);
    rounds.push(JSON.stringify(session.steps));
    for (const step of session.steps) {
      await answer(page, step);
      await expect(verdict(page), JSON.stringify(step)).toHaveAttribute('data-verdict', 'right');
      await goOn(page);
    }
    await expect(page.getByText('12 of 12 exercises right first time.')).toBeVisible();
    if (round === 0) await page.getByRole('button', { name: 'Practise again' }).click();
  }
  expect(rounds[0]).not.toBe(rounds[1]);
  await page.getByRole('link', { name: 'Back to the unit' }).click();
  await expect(page.getByRole('link', { name: /Unit check.*Done/ })).toBeVisible();
});

test('the whole unit can be done by following what the app suggests, from the first tap to the last', async ({ page }) => {
  test.setTimeout(180_000); // three lessons, phonics, a vowel, reading aloud, the conversation, the video and the check in one go: more than a minute on a slow computer
  await hurryFilms(page);
  await page.goto('./');
  await page.getByRole('link', { name: 'Start', exact: true }).click();
  const done = [];
  const next = page.locator('.finish-next a.button');
  for (;;) {
    await verdict(page).or(without(page)).waitFor(); // the next lesson is open, and no longer the last screen of the one before
    if (await without(page).isVisible()) await without(page).click(); // a learner on a train cannot speak aloud
    let mistake = true; // one mistake in each part, as a learner would make
    for (let step = await currentStep(page); step; step = await currentStep(page)) {
      if (step.do === 'aloud') {
        await page.getByRole('button', { name: 'Skip' }).click();
        continue;
      }
      if (step.do === 'reply') await answer(page, step);
      else if (!isCard(step)) {
        await (step.vowel ? trainee : { answer }).answer(page, step, !mistake);
        await expect(verdict(page), JSON.stringify(step)).toHaveAttribute('data-verdict', mistake ? 'wrong' : 'right');
        mistake = false;
      }
      await goOn(page);
    }
    done.push(await page.getByRole('heading', { level: 1, name: / is done$/ }).innerText());
    const href = await next.getAttribute('href');
    if (![`#/unit/${unit.id}/`, '#/vowels/'].some((part) => href.startsWith(part))) break; // it leads out of this unit
    await next.click();
  }
  expect(done).toEqual(['Lesson 1 is done', 'Lesson 2 is done', 'Lesson 3 is done', 'Phonics quiz is done', 'Vowel training is done', 'Read aloud is done', 'Conversation is done', 'Listening is done', 'Unit check is done']);
  await expect(next).toHaveText('Unit 2: Je m’appelle…');
  await expect(page.getByRole('button', { name: 'Practise again' })).toBeVisible();
  await page.goto('./');
  await expect(page.getByRole('region', { name: 'Je m’appelle…' }), 'the next notebook lies open').toContainText('Lesson 1, 7 minutes');
});
