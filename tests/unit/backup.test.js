// The backup file: does everything come back, does nothing get lost, and is a wrong file refused?
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { backupOf, contentOf, nameOf, together } from '../../site/app/backup.js';
import { remember } from '../../site/app/memory.js';
import { after, course, DAY } from '../learned.js';

const NOON = new Date(2026, 4, 20, 12).getTime();
const ALL = 3000;
const learner = (lessons, days, score) => ({ version: 1, session: { id: 'x' }, quiet: true, vowels: { a: [NOON - days * DAY, ['ø', 1, 1]], 'e-acute': [NOON - days * DAY, ['']] }, ...after(lessons, { when: NOON - days * DAY, score }) });
const of = ({ lessons, log, memory, vowels }) => ({ lessons, log, memory, vowels });
const nothing = { lessons: {}, log: [], memory: {}, vowels: {} };

test('a backup of the whole course comes back as it was', () => {
  const mine = learner(course, 30, (name) => [1, 0, 0.5][name.length % 3]);
  const text = backupOf(mine);
  assert.deepEqual(contentOf(text, NOON), of(mine));
  assert.deepEqual(together(nothing, contentOf(text, NOON), ALL), of(mine), 'also in a new browser');
  assert.match(text, /^This is a backup of your progress in the app Learn French\.\n/, 'whoever opens it can read what it is');
  assert.doesNotMatch(text, /session|quiet/, 'only what was learned is in it');
});

test('it survives a change of line ends, and words that a mail program adds', () => {
  const mine = learner(course.slice(0, 1), 3);
  assert.deepEqual(contentOf(`\ufeff${backupOf(mine).replaceAll('\n', '\r\n')}\r\n--\r\nSent from my phone`, NOON), of(mine));
});

test('the name of the file has the date of the learner’s calendar', () => {
  assert.equal(nameOf(new Date(2026, 0, 5, 0, 10).getTime()), 'learn-french-2026-01-05.txt');
  assert.equal(nameOf(new Date(2026, 11, 31, 23, 50).getTime()), 'learn-french-2026-12-31.txt');
});

test('two phones become one: every answer is kept once, and the later result counts', () => {
  const [name, other, third] = ['01-bonjour/salut', '01-bonjour/bonjour', '01-bonjour/merci'];
  const day = (count) => NOON - count * DAY;
  const phone = (log, lessons, vowels) => ({ lessons, log, memory: remember({}, log), vowels });
  const old = phone([[day(9), name, 'hear', 1], [day(8), other, 'hear', 1]], { '01-bonjour/1': day(9), '01-bonjour/2': day(8) }, { a: [day(9), ['ø']], ou: [day(8), [1]] });
  const recent = phone([[day(9), name, 'hear', 1], [day(2), name, 'write', 0], [day(1), third, 'mean', 1]], { '01-bonjour/1': day(2), '01-bonjour/3': day(1) }, { a: [day(2), [1, 1]] });
  for (const both of [together(old, recent, ALL), together(recent, old, ALL)]) {
    assert.deepEqual(both.lessons, { '01-bonjour/1': day(2), '01-bonjour/2': day(8), '01-bonjour/3': day(1) });
    assert.deepEqual(both.log.map(([time]) => time), [day(9), day(8), day(2), day(1)]);
    assert.deepEqual(both.memory, { [name]: recent.memory[name], [other]: old.memory[other], [third]: recent.memory[third] });
    assert.deepEqual(both.vowels, { a: [day(2), [1, 1]], ou: [day(8), [1]] });
  }
  assert.deepEqual(together(recent, recent, ALL), of(recent), 'the same file twice changes nothing');
  assert.equal(together(old, recent, 3).log.length, 3, 'the log does not grow without end');
  assert.deepEqual(together(old, recent, 3).log.at(-1), recent.log.at(-1));
});

test('answers given here after the backup was made also count', () => {
  const before = learner(course.slice(0, 1), 9);
  const later = [[NOON - DAY, '01-bonjour/salut', 'mean', 1]];
  const now = { ...before, log: [...before.log, ...later], memory: remember(before.memory, later) };
  assert.deepEqual(together(now, contentOf(backupOf(before), NOON), ALL), of(now));
});

test('a backup from before the app knew vowels is still good', () => {
  const { vowels, ...before } = learner(course.slice(0, 1), 3);
  const text = backupOf(before);
  assert.doesNotMatch(text, /vowels/);
  assert.deepEqual(contentOf(text, NOON), of({ ...before, vowels: {} }));
  assert.deepEqual(together({ ...nothing, vowels }, contentOf(text, NOON), ALL).vowels, vowels, 'what was heard here stays');
});

test('a clock that was fast on the other phone does not hide later answers', () => {
  const ahead = learner(course.slice(0, 1), -400);
  const found = contentOf(backupOf(ahead), NOON);
  assert.ok([...found.log.map(([time]) => time), ...Object.values(found.lessons), ...Object.values(found.memory).map(([, , last]) => last), ...Object.values(found.vowels).map(([last]) => last)].every((time) => time === NOON));
});

test('anything else is refused', () => {
  const good = JSON.parse(backupOf(learner(course.slice(0, 1), 3)).split('\n\n')[1]);
  const text = (changes) => JSON.stringify({ ...good, ...changes });
  assert.ok(contentOf(text({}), NOON));
  for (const wrong of ['', 'Dear Sir,', '{}', '{"app":"learn-french"}', '{"version":1}', 'null', '[1, 2]', '{broken', backupOf(good).slice(0, -40), text({ app: 'other' }), text({ version: 2 }),
    text({ lessons: null }), text({ lessons: [1] }), text({ lessons: { '01-bonjour/1': 'yesterday' } }), text({ lessons: { bonjour: 1 } }),
    text({ log: {} }), text({ log: [[1, '01-bonjour/salut', 'hear', 7]] }), text({ log: [[1, '01-bonjour/salut', 'hear']] }), text({ log: [['1', '01-bonjour/salut', 'hear', 1]] }), text({ log: ['x'] }), text({ log: [[1, '<b>x</b>/y', 'hear', 1]] }),
    text({ memory: { '01-bonjour/salut': [0, 5, 1] } }), text({ memory: { '01-bonjour/salut': [1, 50, 1] } }), text({ memory: { '01-bonjour/salut': [1, 5] } }), text({ memory: { '01-bonjour/salut': [1, 5, null] } }), text({ memory: 3 }),
    text({ vowels: [] }), text({ vowels: { a: [1] } }), text({ vowels: { a: ['1', [1]] } }), text({ vowels: { a: [1, [0]] } }), text({ vowels: { a: [1, ['<b>x</b>']] } }), text({ vowels: { a: [1, Array(21).fill(1)] } }), text({ vowels: { '<b>': [1, [1]] } })]) {
    assert.equal(contentOf(wrong, NOON), null, wrong.slice(0, 90));
  }
});
