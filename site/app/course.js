// The order of things: which lesson comes next, and whether a lesson in progress can be continued.
import { unitCheck } from './practice.js';
import { carry } from './session.js';

/** The parts of a unit: its lessons, reading aloud and a video if it has them, then the unit check. Each one knows whether it is done or in progress. */
export function parts(unit, { lessons, session }) {
  const list = unit.lessons.map(({ title, minutes }, index) => ({ part: String(index + 1), name: `Lesson ${index + 1}`, title, minutes }));
  if (unit.aloud) list.push({ part: 'aloud', name: 'Read aloud', title: unit.aloud.title, minutes: unit.aloud.minutes });
  if (unit.watch) list.push({ part: 'watch', name: 'Listening', title: unit.watch.title, minutes: unit.watch.minutes });
  list.push({ part: 'check', name: 'Unit check', title: 'Mixed questions, weakest phrases first', minutes: 4 });
  return list.map((item) => {
    const id = `${unit.id}/${item.part}`;
    return { ...item, id, address: `#/unit/${id}`, done: Boolean(lessons[id]), open: session?.id === id };
  });
}

/**
 * What to do now: finish what is in progress, or else the first part that is not done, or else practise.
 * Once the unit check is done, reading aloud and the video are no longer suggested: not everyone can speak now, or wants to use YouTube.
 */
export function nextPart(list) {
  const check = list.at(-1);
  return list.find((item) => item.open) ?? list.find((item) => !item.done && !(['aloud', 'watch'].includes(item.part) && check.done)) ?? check;
}

const written = (unit, part) => (unit[part] ?? unit.lessons[part - 1]).steps; // part: 'aloud', 'watch' or the number of a lesson

/** The steps of a part. The unit check is made afresh each time. */
export const stepsOf = (unit, part, log) => (part === 'check' ? unitCheck(unit, log) : written(unit, part));

/** The saved session of a part, to be continued, or null if the part has to start from the beginning. */
export function resume(session, unit, part) {
  if (session?.id !== `${unit.id}/${part}`) return null;
  if (part === 'check') return session.steps.every((step) => [step.phrase ?? step.answer, ...(step.options ?? [])].every((id) => unit.phrases[id])) ? session : null;
  const steps = written(unit, part);
  if (JSON.stringify(session.steps) === JSON.stringify(steps)) return session;
  const carried = carry(session, steps); // the lesson has changed since then
  return carried.tries.some(Boolean) ? carried : null;
}
