// The order of things: which lesson comes next, and whether a lesson in progress can be continued.
import { unitCheck } from './practice.js';

/** The parts of a unit: its lessons, then the unit check. Each one knows whether it is done or in progress. */
export function parts(unit, { lessons, session }) {
  const list = unit.lessons.map(({ title, minutes }, index) => ({ part: String(index + 1), name: `Lesson ${index + 1}`, title, minutes }));
  list.push({ part: 'check', name: 'Unit check', title: 'Mixed questions, weakest phrases first', minutes: 4 });
  return list.map((item) => {
    const id = `${unit.id}/${item.part}`;
    return { ...item, id, address: `#/unit/${id}`, done: Boolean(lessons[id]), open: session?.id === id };
  });
}

/** What to do now: finish what is in progress, or else the first part that is not done, or else practise. */
export const nextPart = (list) => list.find((item) => item.open) ?? list.find((item) => !item.done) ?? list.at(-1);

/** The steps of a part. The unit check is made afresh each time. */
export const stepsOf = (unit, part, log) => (part === 'check' ? unitCheck(unit, log) : unit.lessons[part - 1].steps);

/** Can this saved session be continued? Not if its lesson has changed since it was saved. */
export function canResume(session, unit, part) {
  if (session?.id !== `${unit.id}/${part}`) return false;
  if (part !== 'check') return JSON.stringify(session.steps) === JSON.stringify(unit.lessons[part - 1].steps);
  return session.steps.every((step) => [step.phrase ?? step.answer, ...(step.options ?? [])].every((id) => unit.phrases[id]));
}
