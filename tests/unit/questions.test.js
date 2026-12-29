// The memory review: can today's questions be answered with what the finished lessons have taught, whenever the learner comes back?
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fits } from '../../site/app/course.js';
import { phrasesIn } from '../../site/app/french.js';
import { boxesOf, isTaught } from '../../site/app/letters.js';
import { remember } from '../../site/app/memory.js';
import { tested } from '../../site/app/practice.js';
import { comesBack, reviewOf } from '../../site/app/questions.js';

const read = (name) => JSON.parse(readFileSync(new URL(`../../site/units/${name}.json`, import.meta.url), 'utf8'));
const letters = read('letters');
const units = read('index').filter((unit) => unit.ready).map(({ id }) => ({ ...read(id), letters }));
const DAY = 86_400_000;
const START = Date.UTC(2026, 0, 1, 12);
const dice = (seed) => () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };

/** All lessons of the course in order: [unit, number, lesson]. */
const course = units.flatMap((unit) => unit.lessons.map((lesson, index) => [unit, index + 1, lesson]));

/** What an exercise of a lesson tells the app about. */
function namesIn(unit, step) {
  if (step.do === 'talk') return step.lines.filter((line) => line.choices).flatMap((line) => phrasesIn(unit, line.answer));
  if (step.do === 'match') return step.phrases;
  if (step.do === 'choose') return phrasesIn(unit, step.answer);
  if (step.do === 'boxes') return [step.phrase, ...boxesOf(unit, step.phrase).flat().filter((box) => letters[box.key]?.mix).map((box) => `letters/${box.key}`)];
  return ['hear', 'mean', 'gap', 'form', 'build', 'sort', 'silent', 'write'].includes(step.do) ? tested(unit, step) : [];
}

/** What store.js keeps after some lessons. score(name): how each answer was. */
function after(lessons, { when = START, score = () => 1 } = {}) {
  const log = lessons.flatMap(([unit, , { steps }]) => steps.flatMap((step) => namesIn(unit, step).map((name) => {
    const whole = name.includes('/') ? name : `${unit.id}/${name}`;
    return [when, whole, step.do, score(whole)];
  }))).map(([time, ...rest], index) => [time + index, ...rest]);
  // the phonics quiz asks all letters that the cards have explained
  const quiz = lessons.flatMap(([, , { steps }]) => steps.filter((step) => step.do === 'sounds').flatMap((step) => step.new)).map((key, index) => [when + log.length + index, `letters/${key}`, ['says', 'missing'][index % 2], score(`letters/${key}`)]);
  return { lessons: Object.fromEntries(lessons.map(([unit, number]) => [`${unit.id}/${number}`, when])), log: [...log, ...quiz], memory: remember({}, [...log, ...quiz]) };
}

/** The review contains nothing that these lessons have not taught, and every question has an answer. skipped: lessons in between are missing. */
function check({ steps }, lessons, { skipped = false } = {}) {
  const met = new Set(lessons.flatMap(([unit, , lesson]) => lesson.steps.filter((step) => step.do === 'meet').map((step) => `${unit.id}/${step.phrase}`)));
  const explained = new Set(lessons.flatMap(([, , lesson]) => lesson.steps.filter((step) => step.do === 'sounds').flatMap((step) => step.new)));
  const questions = new Set(lessons.flatMap(([unit, , lesson]) => lesson.steps.map((step) => JSON.stringify([unit.id, step]))));
  assert.ok(steps.length <= 20);
  assert.equal(new Set(steps.map((step) => JSON.stringify(step))).size, steps.length);
  for (const { unit: id, ...step } of steps) {
    const unit = units.find((one) => one.id === id);
    const text = `${id}: ${JSON.stringify(step)}`;
    assert.ok(fits(unit, { unit: id, ...step }), `${text} can be continued later`);
    if (!questions.has(JSON.stringify([id, step]))) { // it does not stand in a lesson
      const { do: kind, phrase, answer, options = [], key } = step;
      const english = skipped && kind === 'mean'; // whoever skips lessons may have met too few phrases for two wrong meanings. These are in English.
      for (const one of [phrase ?? answer, ...(key || english ? [] : options)]) assert.ok(met.has(`${id}/${one}`), `${text}: ${one} was met`);
      if (key) assert.ok(explained.has(key), `${text}: ${key} was explained`);
      if (['mean', 'hear', 'choose'].includes(kind)) {
        assert.equal(new Set(options).size, 3, text);
        assert.ok(options.includes(phrase ?? answer), text);
        assert.equal(new Set(options.map((one) => unit.phrases[one][kind === 'hear' ? 'ipa' : 'en'])).size, 3, `${text}: the options differ`);
      }
      if (['missing', 'says'].includes(kind)) assert.ok(options.includes(key) && new Set(options).size === options.length && options.length > 1, text);
      if (['write', 'recall', 'boxes'].includes(kind)) {
        for (const box of boxesOf(unit, phrase).flat()) assert.ok(box.silent || !letters[box.key].like || explained.has(box.key), `${text}: ${box.letters} was explained`);
      }
    }
  }
  const about = steps.map(({ unit, key, phrase, line, answer }) => (key ? `letters/${key}` : `${unit}/${phrase ?? line ?? answer}`)).filter((name) => !name.endsWith('undefined')); // those who sort have several
  assert.equal(new Set(about).size, about.length, 'nothing is asked twice');
}

test('after every lesson of the course, each review of the following months can be answered', () => {
  for (let count = 1; count <= course.length; count++) {
    const lessons = course.slice(0, count);
    const progress = after(lessons, { score: (name) => [1, 0, 1, 0.5][name.length % 4] });
    assert.deepEqual(reviewOf(units, progress, START), { steps: [], waiting: 0 }, 'nothing comes back on the same day');
    for (const days of [1, 2, 4, 30]) {
      const review = reviewOf(units, progress, START + days * DAY, dice(count * 100 + days));
      assert.ok(review.steps.length > 0, `lesson ${count}, day ${days}`);
      check(review, lessons);
    }
  }
});

test('it also works for someone who does not take the lessons in their order', () => {
  const random = dice(11);
  for (let round = 0; round < 60; round++) {
    const lessons = course.filter(() => random() < 0.2);
    if (!lessons.length) continue;
    check(reviewOf(units, after(lessons), START + 3 * DAY, random), lessons, { skipped: true });
  }
});

test('each thing that a lesson has taught comes back, and the better it is known, the harder it is asked', () => {
  const progress = after(course);
  const names = Object.keys(progress.memory);
  assert.deepEqual(Object.keys(comesBack(units, progress, START)), names, 'everything is known to the review');
  const easy = ['mean', 'hear', 'choose', 'gap', 'sort', 'says', 'missing'];
  const hard = { 2: easy, 11: ['write', 'build', 'boxes', 'form', 'silent'], 46: ['recall', 'write', 'form'] };
  for (const [stability, kinds] of Object.entries(hard)) {
    const seen = new Set();
    for (const [index, name] of names.entries()) {
      const start = START + index * DAY; // another kind comes first each day
      const memory = { [name]: [Number(stability), 5, start] };
      const { steps: [step] } = reviewOf(units, { ...progress, memory }, start + stability * DAY, dice(1));
      seen.add(step.do);
      const [where, id] = name.split('/');
      const unit = units.find((one) => one.id === where);
      if (unit?.phrases[id] && isTaught(unit, id)) assert.ok(kinds.includes(step.do), `${name} at ${stability} days: ${step.do}`);
    }
    for (const kind of kinds) assert.ok(seen.has(kind), `${kind} at ${stability} days`);
  }
});

test('a phrase is not asked twice in the same way, and the kinds of questions take turns', () => {
  const lessons = course.slice(0, 3);
  const progress = after(lessons);
  const again = START + 2 * DAY;
  const first = reviewOf(units, progress, again, dice(3)).steps;
  const count = Object.groupBy(first.filter((step) => ['mean', 'hear', 'choose'].includes(step.do)), (step) => step.do);
  for (const kind of ['mean', 'hear', 'choose']) assert.ok(count[kind]?.length > 1, kind);
  const answers = first.flatMap((step) => tested(units.find((unit) => unit.id === step.unit), step).map((name) => [again, name.includes('/') ? name : `${step.unit}/${name}`, step.do, 0]));
  const asked = { ...progress, log: [...progress.log, ...answers] };
  const second = reviewOf(units, asked, again, dice(4)).steps;
  const latest = Object.fromEntries(answers.map(([, name, kind]) => [name, kind]));
  const choices = second.filter((step) => ['mean', 'hear', 'choose'].includes(step.do));
  assert.ok(choices.length > 3);
  for (const step of choices) assert.notEqual(step.do, latest[`${step.unit}/${step.phrase ?? step.answer}`], step.phrase ?? step.answer);
});

test('if too much is waiting, what is most likely still known comes first, and the rest is counted', () => {
  const progress = after(course.slice(0, 9));
  const known = Object.keys(progress.memory).slice(0, 12);
  for (const name of known) progress.memory[name] = [20, 5, START]; // known better than all others
  const later = START + 25 * DAY;
  const { steps, waiting } = reviewOf(units, progress, later, dice(2));
  assert.equal(steps.length, 20);
  const asked = new Set(steps.flatMap((step) => tested(units.find((unit) => unit.id === step.unit), step).map((name) => (name.includes('/') ? name : `${step.unit}/${name}`))));
  for (const name of known) assert.ok(asked.has(name), name);
  const due = Object.values(comesBack(units, progress, later)).filter((days) => days === 0).length;
  assert.equal(waiting, due - [...asked].filter((name) => progress.memory[name]).length);
});

test('a lesson that is not finished is not asked about, and neither is anything that has left the course', () => {
  const [, second] = course;
  const progress = after(course.slice(0, 2));
  delete progress.lessons[`${second[0].id}/${second[1]}`];
  progress.memory['01-bonjour/gone'] = [2, 5, START];
  progress.memory['99-gone/salut'] = [2, 5, START];
  check(reviewOf(units, progress, START + 5 * DAY, dice(8)), course.slice(0, 1));
  assert.deepEqual(reviewOf(units, { lessons: {}, log: [], memory: {} }), { steps: [], waiting: 0 });
});
