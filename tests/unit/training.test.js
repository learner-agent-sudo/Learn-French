// The vowel trainings: what they consist of, what they remember, and which one comes next.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { heardIn, howBothSound, KEPT, lately, remembered, stillFits, trainingOf, trainingsFor, vowelOf, weakest } from '../../site/app/training.js';
import { plain } from '../../site/app/french.js';

const read = (name) => JSON.parse(readFileSync(new URL(`../../site/units/${name}.json`, import.meta.url), 'utf8'));
const content = { ...read('vowels'), letters: read('letters') };
const list = content.vowels;
const a = list.find(({ id }) => id === 'a');
const DAY = 86_400_000;

test('a training shows the vowel, warns of the usual mistake, lets the learner tell words apart, and then listens', () => {
  for (const vowel of list) {
    const steps = trainingOf(vowel);
    assert.deepEqual(steps.map((step) => step.do), ['mouth', 'trap', 'hear', 'hear', 'hear', 'aloud', 'aloud', 'aloud', 'aloud']);
    assert.ok(steps.every((step) => step.vowel === vowel.id));
    assert.deepEqual(steps.filter((step) => step.do === 'aloud').map(({ phrase }) => phrase), vowel.say);
    assert.deepEqual(steps.filter((step) => step.do === 'hear').map(({ options }) => options), vowel.pairs);
    assert.ok(steps.every(({ phrase, options }) => !options || options.includes(phrase)));
  }
});

test('which word is heard cannot be guessed: never the same side three times', () => {
  const seen = new Set();
  for (let i = 0; i < 200; i++) seen.add(trainingOf(a).filter((step) => step.do === 'hear').map(({ phrase, options }) => options.indexOf(phrase)).join(''));
  assert.deepEqual([...seen].sort(), ['001', '010', '011', '100', '101', '110']);
});

test('after a wrong choice, the learner is told how both vowels sound', () => {
  assert.equal(howBothSound(content, ['la', 'le']), 'In *la*, the vowel is like “ah”. In *le*, it is like a very short “uh”.');
  for (const [one, other] of list.flatMap(({ pairs }) => pairs)) {
    const text = howBothSound(content, [one, other]);
    assert.doesNotMatch(text, /undefined|null/, text);
    assert.ok(plain(`${text} Listen to both, one after the other.`).length <= 170, text);
    const [first, second] = [...text.matchAll(/like ([^.]+)/g)].map(([, clue]) => clue);
    assert.notEqual(first, second, text);
  }
});

test('a training that was begun can be continued, unless its words have changed', () => {
  const session = JSON.parse(JSON.stringify({ steps: trainingOf(a, () => 0.1) }));
  assert.ok(stillFits(session, a), 'whichever words are heard this time');
  assert.ok(!stillFits(session, list.find(({ id }) => id === 'ou')));
  assert.ok(!stillFits(session, { ...a, say: [...a.say].reverse() }));
  assert.ok(!stillFits(session, { ...a, pairs: [['la', 'removed'], ...a.pairs.slice(1)] }));
});

test('each sound belongs to its vowel', () => {
  assert.deepEqual(['a', 'u', 'y', 'e', 'ɛ', 'ə', 'ø', 'œ', 'ɔ', 'ɔ̃', 'œ̃'].map((sound) => vowelOf(list, sound).id), ['a', 'ou', 'u', 'e-acute', 'e-grave', 'eu', 'eu', 'eu', 'o', 'on', 'in']);
  assert.equal(vowelOf(list, 'ɔ̃'.normalize('NFC')), vowelOf(list, 'ɔ̃'.normalize('NFD')));
  assert.equal(vowelOf(list, 'm'), undefined);
});

test('what was heard is counted for each vowel, and nothing else', () => {
  const marks = [{ sound: 'm', mark: 'off', heard: 'n' }, { sound: 'a', mark: 'off', heard: 'ø' }, { sound: 'd', mark: 'right' }, { sound: 'a', mark: 'right' }, { sound: null, mark: 'right' }, { sound: 'ʁ', mark: 'free' }, { sound: 'u', mark: 'unsure', heard: '' }];
  assert.deepEqual(heardIn(list, marks), [['a', 'ø'], ['a', 1], ['ou', '']]);
});

test('after a correction, the trainings of at most two vowels are offered', () => {
  const names = (...faults) => trainingsFor(list, faults).map(({ id }) => id);
  assert.deepEqual(names('m', 'a', '[t]', 'a', 'y', 'ɔ̃'), ['a', 'u']);
  assert.deepEqual(names('ø', 'ə'), ['eu'], 'two sounds of the same training');
  assert.deepEqual(names('m', '[t]'), []);
});

test('of each vowel, the last tries are remembered', () => {
  const first = remembered({}, [['a', 'ø'], ['a', 1], ['ou', 1]], 5);
  assert.deepEqual(first, { a: [5, ['ø', 1]], ou: [5, [1]] });
  const second = remembered(first, [['a', 1]], 9);
  assert.deepEqual(second, { a: [9, ['ø', 1, 1]], ou: [5, [1]] });
  assert.deepEqual(first.a, [5, ['ø', 1]], 'nothing is changed behind the back of the storage');
  const many = remembered(second, Array(KEPT).fill(['a', 'e']), 10);
  assert.deepEqual(many.a[1], Array(KEPT).fill('e'), 'the oldest ones are forgotten');
});

test('how a vowel goes is judged by its last ten tries', () => {
  assert.equal(lately({}, 'a'), null);
  assert.deepEqual(lately({ a: [1, ['ø', 1, 1]] }, 'a'), { right: 2, of: 3, all: true });
  assert.deepEqual(lately({ a: [1, [...Array(6).fill('ø'), ...Array(9).fill(1), '']] }, 'a'), { right: 9, of: 10, all: false });
});

test('the vowel that goes worst comes first, or else the one that was trained the longest ago', () => {
  const worst = (vowels, lessons = {}) => weakest(list, { vowels, lessons }).id;
  const tries = (right, wrong) => [1, [...Array(wrong).fill('ø'), ...Array(right).fill(1)]];
  assert.equal(worst({}), list[0].id, 'at the beginning, the first in the list');
  assert.equal(worst({ a: tries(2, 2), ou: tries(1, 3), i: tries(9, 1) }), 'ou');
  assert.equal(worst({ ou: tries(0, 2) }), list[0].id, 'two tries say nothing yet');
  assert.equal(worst({ a: tries(9, 1), ou: tries(9, 1) }, { 'vowels/a': 3 * DAY }), list[1].id, 'nothing is weak: one that was not trained yet');
  assert.equal(worst({}, Object.fromEntries(list.map(({ id }, i) => [`vowels/${id}`, (i === 4 ? 1 : 5) * DAY]))), list[4].id);
});
