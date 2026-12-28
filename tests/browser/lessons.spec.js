// Plays the lessons from beginning to end.
import { answer, currentStep, exercisesIn, goOn, isCard, openLesson, prepare, saved, stepsOf, unit, verdict } from './learner.js';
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
    expect(log.every((entry) => entry[3] === 1 && unit.phrases[entry[1].split('/')[1]])).toBe(true);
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

test('the unit check asks 12 mixed questions, and new ones the next time', async ({ page }) => {
  await prepare(page, { lessons: { [`${unit.id}/1`]: 1, [`${unit.id}/2`]: 1, [`${unit.id}/3`]: 1, [`${unit.id}/watch`]: 1 } });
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
