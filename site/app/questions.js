// Which questions the memory review asks today. They come from all finished lessons, and contain no phrase that these have not taught.
import { isTaught } from './letters.js';
import { chance, dayOf, dueDay } from './memory.js';
import { letterMakers, makers, shuffle, tested, withPhrases } from './practice.js';

const MOST = 20; // questions in one review
const SETTLED = 7; // once something is known for so many days, the questions become harder…
const FIRM = 21; // …and then harder again

/** Kinds of questions, from easy to hard: recognise it, work with it, produce it. */
const LEVELS = [
  ['mean', 'hear', 'choose', 'gap', 'sort', 'says', 'missing'],
  ['write', 'build', 'boxes', 'form', 'silent'],
  ['recall', 'write', 'form'],
];

/** The same list, starting at another place each day. */
const turned = (list, day) => [...list.slice(day % list.length), ...list.slice(0, day % list.length)];

/** Questions that stand in a lesson and can be asked again as they are. */
const isQuestion = (step) => LEVELS.flat().includes(step.do);
const isAbout = (step, id) => (step.items ? id in step.items : step.line === id);

/** What the finished lessons have taught, unit by unit: the phrases so far and the questions about sentences. Each unit also knows all letters that a card has explained. */
function taughtSoFar(units, lessons) {
  const course = units.map((unit) => {
    const steps = unit.lessons.filter((_, index) => lessons[`${unit.id}/${index + 1}`]).flatMap((lesson) => lesson.steps);
    return { whole: unit, unit: withPhrases(unit, steps.filter((step) => step.do === 'meet').map((step) => step.phrase)), steps };
  }).filter(({ steps }) => steps.length);
  const letters = new Set(course.flatMap(({ steps }) => steps.filter((step) => step.do === 'sounds').flatMap((step) => step.new)));
  return course.map(({ whole, unit, steps }) => ({ whole, unit: { ...unit, taught: letters }, steps: steps.filter(isQuestion) }));
}

/** Has a finished lesson taught this? name: "01-bonjour/salut", a phrase or a sentence, or "letters/ou". */
function isKnown(course, name) {
  const [where, id] = name.split('/');
  if (where === 'letters') return Boolean(course[0]?.unit.taught.has(id));
  return course.some(({ unit, steps }) => unit.id === where && (unit.phrases[id] || steps.some((step) => isAbout(step, id))));
}

/** A question of one kind about something, with the name of its unit, or null if there is none. */
function ask(course, name, kind, random) {
  const [where, id] = name.split('/');
  if (where === 'letters') {
    if (!letterMakers[kind]) return null;
    for (const { unit } of shuffle(course, random)) { // in a word of any unit
      const step = letterMakers[kind](unit, id, random);
      if (step) return { ...step, unit: unit.id };
    }
    return null;
  }
  const { whole, unit, steps } = course.find((one) => one.unit.id === where);
  const make = {
    ...makers,
    mean: () => makers.mean(unit, id, random) ?? makers.mean(whole, id, random), // whoever skips lessons may not have met enough phrases for wrong answers
    recall: () => (isTaught(unit, id) ? { do: 'recall', phrase: id } : null),
  }[kind];
  const step = steps.find((one) => one.do === kind && isAbout(one, id)) ?? (unit.phrases[id] && make?.(unit, id, random));
  return step ? { ...step, unit: where } : null;
}

/**
 * In how many days each thing comes back that the finished lessons have taught: { "01-bonjour/salut": 3, "letters/ou": 0 }. 0: today.
 * progress: what store.js keeps. units: at least all units in which a lesson is finished.
 */
export function comesBack(units, { memory, lessons }, now = Date.now(), course = taughtSoFar(units, lessons)) {
  return Object.fromEntries(Object.entries(memory).filter(([name]) => isKnown(course, name))
    .map(([name, one]) => [name, Math.max(0, dueDay(one) - dayOf(now))]));
}

/**
 * The review of today: { steps, waiting }. steps: its questions, each with the name of its unit. waiting: how many things are due that they do not ask about.
 * The better something is known, the harder its question. If too much is due, what is most likely still known comes first: it is the quickest to save.
 */
export function reviewOf(units, progress, now = Date.now(), random = Math.random) {
  const course = taughtSoFar(units, progress.lessons);
  const today = dayOf(now);
  const latest = Object.fromEntries(progress.log.filter(([, , kind]) => kind !== 'aloud').map(([, name, kind]) => [name, kind])); // how it was asked last
  const due = Object.entries(comesBack(units, progress, now, course)).filter(([, days]) => days === 0).map(([name]) => name);
  const likely = Object.fromEntries(due.map((name) => [name, chance(progress.memory[name], today - dayOf(progress.memory[name][2]))]));
  const asked = new Set();
  const used = {};
  const steps = [];
  for (const name of due.sort((a, b) => likely[b] - likely[a])) {
    if (steps.length === MOST) break;
    if (asked.has(name)) continue; // a question before this one tells it, too
    const [days] = progress.memory[name];
    const level = days < SETTLED ? 0 : days < FIRM ? 1 : 2;
    const wear = (kind) => (used[kind] ?? 0) + (kind === latest[name] ? MOST : 0); // the kinds take turns, and nothing is asked the same way twice in a row
    const kinds = [...LEVELS.slice(0, level + 1).reverse(), ...LEVELS.slice(level + 1)].flatMap((some) => turned(some, today).sort((a, b) => wear(a) - wear(b)));
    let step;
    for (const kind of kinds) if ((step = ask(course, name, kind, random))) break;
    if (!step) throw new Error(`No question can be made for ${name}`);
    steps.push(step);
    used[step.do] = (used[step.do] ?? 0) + 1;
    const { whole } = course.find((one) => one.unit.id === step.unit);
    for (const one of tested(whole, step)) asked.add(one.includes('/') ? one : `${step.unit}/${one}`);
  }
  return { steps: shuffle(steps, random), waiting: due.filter((name) => !asked.has(name)).length };
}

/** After how many days something comes back again, if nothing is due today. Undefined if there is nothing to come back. */
export function daysToNext(units, progress, now = Date.now()) {
  const days = Object.values(comesBack(units, progress, now));
  return days.length ? Math.min(...days) : undefined;
}
