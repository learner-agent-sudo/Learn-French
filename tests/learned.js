// The whole course for the tests, and what the app would have saved after some of its lessons.
import { readFileSync } from 'node:fs';
import { phrasesIn } from '../site/app/french.js';
import { boxesOf } from '../site/app/letters.js';
import { remember } from '../site/app/memory.js';
import { tested } from '../site/app/practice.js';

const read = (name) => JSON.parse(readFileSync(new URL(`../site/units/${name}.json`, import.meta.url), 'utf8'));
export const letters = read('letters');
export const units = read('index').filter((unit) => unit.ready).map(({ id }) => ({ ...read(id), letters }));
export const unitOf = (id) => units.find((unit) => unit.id === id);
export const DAY = 86_400_000;

/** All lessons of the course in order: [unit, number, lesson]. */
export const course = units.flatMap((unit) => unit.lessons.map((lesson, index) => [unit, index + 1, lesson]));

/** What an exercise of a lesson tells the app about. */
function namesIn(unit, step) {
  if (step.do === 'talk') return step.lines.filter((line) => line.choices).flatMap((line) => phrasesIn(unit, line.answer));
  if (step.do === 'match') return step.phrases;
  if (step.do === 'choose') return phrasesIn(unit, step.answer);
  if (step.do === 'boxes') return [step.phrase, ...boxesOf(unit, step.phrase).flat().filter((box) => letters[box.key]?.mix).map((box) => `letters/${box.key}`)];
  return ['hear', 'mean', 'gap', 'form', 'build', 'sort', 'silent', 'write'].includes(step.do) ? tested(unit, step) : [];
}

/** What store.js keeps after these lessons and a phonics quiz about all their letters. when: the time of the first answer. score(name): how each answer was. */
export function after(lessons, { when, score = () => 1 }) {
  const answers = lessons.flatMap(([unit, , { steps }]) => steps.flatMap((step) => namesIn(unit, step).map((name) => [name.includes('/') ? name : `${unit.id}/${name}`, step.do])));
  const quiz = lessons.flatMap(([, , { steps }]) => steps.filter((step) => step.do === 'sounds').flatMap((step) => step.new)).map((key, index) => [`letters/${key}`, ['says', 'missing'][index % 2]]);
  const log = [...answers, ...quiz].map(([name, kind], index) => [when + index, name, kind, score(name)]);
  return { lessons: Object.fromEntries(lessons.map(([unit, number], index) => [`${unit.id}/${number}`, when + index])), log, memory: remember({}, log) };
}
