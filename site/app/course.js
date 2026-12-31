// The order of things: which lesson comes next, and whether a lesson in progress can be continued.
import { dayOf } from './memory.js';
import { phonicsQuiz, unitCheck } from './practice.js';
import { carry } from './session.js';

/** Parts that need more than a finger and an ear: not everyone can speak now, or wants to use YouTube. */
const OPTIONAL = ['vowel', 'aloud', 'conversation', 'watch'];

/** The parts of a unit: its lessons, phonics, a vowel training, reading aloud, a conversation and a video if it has them, then the unit check. Each one knows whether it is done or in progress. */
export function parts(unit, { lessons, session, aside = {} }) {
  const list = unit.lessons.map(({ title, minutes }, index) => ({ part: String(index + 1), name: `Lesson ${index + 1}`, title, minutes }));
  list.push({ part: 'phonics', name: 'Phonics quiz', title: 'Which letters write which sound?', minutes: 3 });
  if (unit.vowel) {
    const { id, sound } = unit.vowels.find((vowel) => vowel.id === unit.vowel);
    list.push({ part: 'vowel', id: `vowels/${id}`, name: 'Vowel training', title: `How to say *${unit.letters[sound].write}*`, minutes: 3 }); // it belongs to no unit: see vowels.js
  }
  if (unit.aloud) list.push({ part: 'aloud', name: 'Read aloud', title: unit.aloud.title, minutes: unit.aloud.minutes });
  if (unit.conversation) list.push({ part: 'conversation', name: 'Conversation', title: unit.conversation.title, minutes: unit.conversation.minutes });
  if (unit.watch) list.push({ part: 'watch', name: 'Listening', title: unit.watch.title, minutes: unit.watch.minutes });
  list.push({ part: 'check', name: 'Unit check', title: 'Mixed questions, weakest first', minutes: 4 });
  return list.map((item) => {
    const { id = `${unit.id}/${item.part}` } = item;
    const latest = session?.id === id;
    return { ...item, id, address: item.id ? `#/${id}` : `#/unit/${id}`, done: Boolean(lessons[id]), latest, open: latest || id in aside };
  });
}

/**
 * What to do now: finish a new lesson that is in progress, or else what was in progress last, or else the first part that is not done, or else practise.
 * So practice in the middle of a lesson leads back to that lesson.
 * Once the unit check is done, the optional parts are no longer suggested.
 */
export function nextPart(list) {
  const check = list.at(-1);
  return list.find((item) => item.open && !item.done && Number(item.part)) ?? list.find((item) => item.latest)
    ?? list.find((item) => !item.done && !(OPTIONAL.includes(item.part) && check.done)) ?? check;
}

/** The unit in which the learner did something last: that of the latest session, or else of the part that was finished last. A vowel training belongs to no unit. */
export function lastUsed({ session, lessons }) {
  const finished = Object.entries(lessons).sort(([, a], [, b]) => b - a).map(([id]) => id);
  return [session?.id, ...finished].find((id) => id && !id.startsWith('vowels/'))?.split('/')[0];
}

const written = (unit, part) => (unit[part] ?? unit.lessons[part - 1]).steps; // part: 'aloud', 'conversation', 'watch' or the number of a lesson

/** Parts that are made afresh each time, from what the learner knows least. */
const MADE = { phonics: phonicsQuiz, check: (unit, { log }) => unitCheck(unit, log) };

/** The steps of a part. progress: what store.js keeps. */
export const stepsOf = (unit, part, progress) => MADE[part]?.(unit, progress) ?? written(unit, part);

/** Is a question that was made or taken earlier still part of its unit? One about a sentence has to be in a lesson as it was, and one about a phrase needs all its options. */
export function fits({ phrases, letters, lessons }, step) {
  const asIs = JSON.stringify(step);
  if (lessons.some(({ steps }) => steps.some((other) => JSON.stringify(other) === asIs))) return true;
  const { phrase, answer, options = [], key, extra = [] } = step;
  if (step.line || step.items) return false;
  return [phrase ?? answer, ...(key ? [] : options)].every((id) => phrases[id]) && [key, ...extra, ...(key ? options : [])].every((name) => !name || name === 'english' || letters[name]);
}

/** The memory review in progress, to be continued, or null. The next day brings a new one, with everything that this one has not asked. */
export function resumeReview(review, units, now = Date.now()) {
  const known = ({ unit: id, ...step }) => units.some((unit) => unit.id === id && fits(unit, step));
  return review?.day === dayOf(now) && review.steps.every(known) ? review : null;
}

/** The saved session of a part, to be continued, or null if the part has to start from the beginning. */
export function resume(session, unit, part) {
  if (session?.id !== `${unit.id}/${part}`) return null;
  if (MADE[part]) return session.steps.every((step) => fits(unit, step)) ? session : null;
  const steps = written(unit, part);
  if (JSON.stringify(session.steps) === JSON.stringify(steps)) return session;
  const carried = carry(session, steps); // the lesson has changed since then
  return carried.tries.some(Boolean) ? carried : null;
}
