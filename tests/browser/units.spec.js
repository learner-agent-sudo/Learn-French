// Plays every unit after the first one on a small phone: each exercise wrong at first, then right. Nothing may be wider than the screen.
// Unit 1 is played in every browser, and in more detail, by lessons.spec.js.
import { currentStep, goOn, hurryFilms, isCard, learnerOf, prepare, ready, saved, verdict } from './learner.js';
import { expect, expectAccessible, test } from './watch.js';

test.use({ contextOptions: { reducedMotion: 'reduce' }, viewport: { width: 320, height: 640 } });

const expectNarrow = async (page, step) => expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `pixels wider than the screen: ${JSON.stringify(step)}`).toBeLessThanOrEqual(0);

/** Beside or below its French form, each meaning in a verb table has room for more than one word in a line. */
const expectRoom = async (page, step) => {
  for (const width of await page.locator('.forms .meaning').evaluateAll((all) => all.map((meaning) => meaning.getBoundingClientRect().width))) expect(width, JSON.stringify(step)).toBeGreaterThan(75);
};

const all = (id) => Object.fromEntries(['1', '2', '3', 'phonics', 'aloud', 'conversation', 'watch', 'check'].map((part) => [`${id}/${part}`, 1]));

for (const { id, number, title } of ready.slice(1)) {
  const { unit, openLesson, answer } = learnerOf(id);

  test.describe(`unit ${number}`, () => {
    for (const part of unit.lessons.map((_, index) => index + 1)) {
      test(`lesson ${part}: every wrong answer is explained, and every right one is accepted`, async ({ page }) => {
        test.slow(); // each exercise twice
        await openLesson(page, part);
        const missed = new Set();
        for (let step = await currentStep(page); step; step = await currentStep(page)) {
          await expectNarrow(page, step);
          await expectRoom(page, step);
          if (!isCard(step)) {
            const text = JSON.stringify(step);
            const again = missed.has(text);
            missed.add(text);
            await answer(page, step, again);
            await expect(verdict(page), text).toHaveAttribute('data-verdict', again ? 'right' : 'wrong');
            if (!again) expect(await page.locator('.right-answer, .notes li').count(), text).toBeGreaterThan(0);
            await expectNarrow(page, step);
          }
          await goOn(page);
        }
        await expect(page.getByRole('heading', { level: 1, name: `Lesson ${part} is done` })).toBeVisible();
        await expect(page.getByText(`0 of ${missed.size} exercises right first time.`)).toBeVisible();
      });
    }

    for (const [part, name, count] of [['phonics', 'Phonics quiz', 10], ['check', 'Unit check', 12]]) {
      test(`the ${name.toLowerCase()}`, async ({ page }) => {
        await prepare(page, { lessons: { [`${id}/1`]: 1, [`${id}/2`]: 1, [`${id}/3`]: 1 } });
        await openLesson(page, part);
        const { steps } = (await saved(page)).session;
        expect(steps).toHaveLength(count);
        for (const step of steps) {
          await expectNarrow(page, step);
          await answer(page, step);
          await expect(verdict(page), JSON.stringify(step)).toHaveAttribute('data-verdict', 'right');
          await goOn(page);
        }
        await expect(page.getByRole('heading', { level: 1, name: `${name} is done` })).toBeVisible();
        await expect(page.getByText(`${count} of ${count} exercises right first time.`)).toBeVisible();
      });
    }

    test('the conversation', async ({ page }) => {
      test.slow(); // films
      await hurryFilms(page);
      await openLesson(page, 'conversation');
      const missed = new Set();
      for (let step = await currentStep(page); step; step = await currentStep(page)) {
        await expectNarrow(page, step);
        if (step.do === 'grasp') {
          const text = JSON.stringify(step);
          const again = missed.has(text);
          missed.add(text);
          await answer(page, step, again);
          await expect(verdict(page), text).toHaveAttribute('data-verdict', again ? 'right' : 'wrong');
          await expect(verdict(page), 'a sentence ends with one full stop').not.toContainText('.”.');
        } else if (!isCard(step)) await answer(page, step, true, () => expectNarrow(page, step));
        await expectNarrow(page, step);
        await goOn(page);
      }
      await expect(page.getByRole('heading', { level: 1, name: 'Conversation is done' })).toBeVisible();
      await expect(page.getByText(`0 of ${missed.size} exercises right first time.`), 'without the listener, replies are not counted').toBeVisible();
    });

    test('with the sound off, every listening question can be answered by reading', async ({ page }) => {
      const steps = unit.lessons.flatMap((lesson) => lesson.steps).filter((step) => step.do === 'hear')
        .map((step) => (step.line ? step : { ...step, options: [step.phrase] })); // for a phrase, the app draws other meanings by lot
      await prepare(page, { quiet: true, session: { id: `${id}/check`, steps, began: 0, queue: steps.map((_, index) => index), tries: steps.map(() => 0), first: 0 } });
      await openLesson(page, 'check');
      for (const step of steps) {
        expect(await currentStep(page)).toEqual(step);
        await expect(page.getByRole('heading', { name: 'What does this mean?' })).toBeVisible();
        await answer(page, { ...step, do: 'mean' });
        await expect(verdict(page), JSON.stringify(step)).toHaveAttribute('data-verdict', 'right');
        await goOn(page);
      }
      await expect(page.getByRole('heading', { level: 1, name: 'Unit check is done' })).toBeVisible();
    });

    // the unit check draws lots, and this is the exercise in which a long word needs the most room
    test('the letters of every phrase fit the screen', async ({ page }) => {
      const steps = Object.entries(unit.phrases).filter(([, { fr }]) => /\]/.test(fr)).map(([phrase]) => ({ do: 'silent', phrase }));
      await prepare(page, { lessons: { [`${id}/1`]: 1, [`${id}/2`]: 1, [`${id}/3`]: 1 }, session: { id: `${id}/check`, steps, began: 0, queue: steps.map((_, index) => index), tries: steps.map(() => 0), first: 0 } });
      await openLesson(page, 'check');
      for (const step of steps) {
        expect(await currentStep(page)).toEqual(step);
        await expectNarrow(page, step);
        await page.getByRole('button', { name: 'I don’t know' }).click();
        await expectNarrow(page, step);
        await goOn(page);
      }
    });

    test('its page and its rules are accessible', async ({ page }) => {
      await page.goto(`./#/unit/${id}`);
      await expect(page.getByRole('heading', { level: 1, name: title.replace(/'/g, '’') })).toBeVisible();
      await page.locator('details').evaluateAll((list) => { for (const one of list) one.open = true; });
      await expectAccessible(page);
    });
  });
}

test('a finished unit leads to the next one, and the first screen goes on in the unit that was used last', async ({ page }) => {
  const [first, second] = ready;
  await prepare(page, { lessons: all(first.id) });
  await page.goto(`./#/unit/${first.id}`);
  await page.getByRole('link', { name: `Go on to Unit ${second.number}` }).click();
  await expect(page.getByRole('heading', { level: 1, name: second.title.replace(/'/g, '’') })).toBeVisible();
  await page.getByRole('link', { name: /^Lesson 1/ }).click();
  await expect(page.locator('.lesson h1')).toBeVisible();
  await goOn(page).catch(() => {}); // a lesson may begin with a question
  await page.goto('./');
  const notebook = page.getByRole('region', { name: second.title.replace(/'/g, '’') });
  await expect(notebook).toContainText('Lesson 1');
  await expect(notebook.getByRole('link', { name: 'Continue', exact: true })).toBeVisible();
  await expect(page.getByRole('region', { name: 'More units' }).getByRole('link').first()).toContainText('Bonjour');
});
