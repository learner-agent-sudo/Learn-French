// The memory review: can today's questions be answered with what the finished lessons have taught, whenever the learner comes back?
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fits } from '../../site/app/course.js';
import { boxesOf, isTaught } from '../../site/app/letters.js';
import { tested } from '../../site/app/practice.js';
import { comesBack, daysToNext, reviewOf } from '../../site/app/questions.js';
import { after, course, DAY, letters, unitOf, units } from '../learned.js';

const START = Date.UTC(2026, 0, 1, 12);
const dice = (seed) => () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const learned = (lessons, score) => after(lessons, { when: START, score });

/** The review contains nothing that these lessons have not taught, and every question has an answer. skipped: lessons in between are missing. */
function check({ steps }, lessons, { skipped = false } = {}) {
  const met = new Set(lessons.flatMap(([unit, , lesson]) => lesson.steps.filter((step) => step.do === 'meet').map((step) => `${unit.id}/${step.phrase}`)));
  const explained = new Set(lessons.flatMap(([, , lesson]) => lesson.steps.filter((step) => step.do === 'sounds').flatMap((step) => step.new)));
  const questions = new Set(lessons.flatMap(([unit, , lesson]) => lesson.steps.map((step) => JSON.stringify([unit.id, step]))));
  assert.ok(steps.length <= 20);
  assert.equal(new Set(steps.map((step) => JSON.stringify(step))).size, steps.length);
  for (const { unit: id, ...step } of steps) {
    const unit = unitOf(id);
    const text = `${id}: ${JSON.stringify(step)}`;
    assert.ok(fits(unit, step), `${text} can be continued later`);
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
    const progress = learned(lessons, (name) => [1, 0, 1, 0.5][name.length % 4]);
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
    check(reviewOf(units, learned(lessons), START + 3 * DAY, random), lessons, { skipped: true });
  }
});

test('each thing that a lesson has taught comes back, and the better it is known, the harder it is asked', () => {
  const progress = learned(course);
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
      const unit = unitOf(where);
      if (unit?.phrases[id] && isTaught(unit, id)) assert.ok(kinds.includes(step.do), `${name} at ${stability} days: ${step.do}`);
    }
    for (const kind of kinds) assert.ok(seen.has(kind), `${kind} at ${stability} days`);
  }
});

test('a phrase is not asked twice in the same way, and the kinds of questions take turns', () => {
  const lessons = course.slice(0, 3);
  const progress = learned(lessons);
  const again = START + 2 * DAY;
  const first = reviewOf(units, progress, again, dice(3)).steps;
  const count = Object.groupBy(first.filter((step) => ['mean', 'hear', 'choose'].includes(step.do)), (step) => step.do);
  for (const kind of ['mean', 'hear', 'choose']) assert.ok(count[kind]?.length > 1, kind);
  const answers = first.flatMap((step) => tested(unitOf(step.unit), step).map((name) => [again, name.includes('/') ? name : `${step.unit}/${name}`, step.do, 0]));
  const asked = { ...progress, log: [...progress.log, ...answers] };
  const second = reviewOf(units, asked, again, dice(4)).steps;
  const latest = Object.fromEntries(answers.map(([, name, kind]) => [name, kind]));
  const choices = second.filter((step) => ['mean', 'hear', 'choose'].includes(step.do));
  assert.ok(choices.length > 3);
  for (const step of choices) assert.notEqual(step.do, latest[`${step.unit}/${step.phrase ?? step.answer}`], step.phrase ?? step.answer);
});

test('if too much is waiting, what is most likely still known comes first, and the rest is counted', () => {
  const progress = learned(course.slice(0, 9));
  const known = Object.keys(progress.memory).slice(0, 12);
  for (const name of known) progress.memory[name] = [20, 5, START]; // known better than all others
  const later = START + 25 * DAY;
  const { steps, waiting } = reviewOf(units, progress, later, dice(2));
  assert.equal(steps.length, 20);
  const asked = new Set(steps.flatMap((step) => tested(unitOf(step.unit), step).map((name) => (name.includes('/') ? name : `${step.unit}/${name}`))));
  for (const name of known) assert.ok(asked.has(name), name);
  const due = Object.values(comesBack(units, progress, later)).filter((days) => days === 0).length;
  assert.equal(waiting, due - [...asked].filter((name) => progress.memory[name]).length);
});

test('a lesson that is not finished is not asked about, and neither is anything that has left the course', () => {
  const [, second] = course;
  const progress = learned(course.slice(0, 2));
  delete progress.lessons[`${second[0].id}/${second[1]}`];
  progress.memory['01-bonjour/gone'] = [2, 5, START];
  progress.memory['99-gone/salut'] = [2, 5, START];
  check(reviewOf(units, progress, START + 5 * DAY, dice(8)), course.slice(0, 1));
  assert.deepEqual(reviewOf(units, { lessons: {}, log: [], memory: {} }), { steps: [], waiting: 0 });
});

test('the app knows when the next questions come', () => {
  assert.equal(daysToNext(units, { lessons: {}, log: [], memory: {} }, START), undefined);
  assert.equal(daysToNext(units, learned(course.slice(0, 1), (name) => Number(name !== '01-bonjour/salut')), START), 1);
  assert.equal(daysToNext(units, learned(course.slice(0, 1)), START), 2);
  assert.equal(daysToNext(units, learned(course.slice(0, 1)), START + 9 * DAY), 0, 'they are waiting');
});
