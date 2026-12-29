// Plays every unit after the first one, at phone size: each exercise wrong at first, then right.
// Unit 1 is played in every browser, and in more detail, by lessons.spec.js.
import { currentStep, goOn, isCard, learnerOf, prepare, ready, saved, verdict } from './learner.js';
import { expect, expectAccessible, test } from './watch.js';

test.use({ contextOptions: { reducedMotion: 'reduce' } });

const all = (id) => Object.fromEntries(['1', '2', '3', 'phonics', 'aloud', 'watch', 'check'].map((part) => [`${id}/${part}`, 1]));

for (const { id, number, title } of ready.slice(1)) {
  const { unit, openLesson, answer } = learnerOf(id);

  test.describe(`unit ${number}`, () => {
    for (const part of unit.lessons.map((_, index) => index + 1)) {
      test(`lesson ${part}: every wrong answer is explained, and every right one is accepted`, async ({ page }) => {
        test.slow(); // each exercise twice
        await openLesson(page, part);
        const missed = new Set();
        for (let step = await currentStep(page); step; step = await currentStep(page)) {
          if (!isCard(step)) {
            const text = JSON.stringify(step);
            const again = missed.has(text);
            missed.add(text);
            await answer(page, step, again);
            await expect(verdict(page), text).toHaveAttribute('data-verdict', again ? 'right' : 'wrong');
            if (!again) expect(await page.locator('.right-answer, .notes li').count(), text).toBeGreaterThan(0);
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
          await answer(page, step);
          await expect(verdict(page), JSON.stringify(step)).toHaveAttribute('data-verdict', 'right');
          await goOn(page);
        }
        await expect(page.getByRole('heading', { level: 1, name: `${name} is done` })).toBeVisible();
        await expect(page.getByText(`${count} of ${count} exercises right first time.`)).toBeVisible();
      });
    }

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
