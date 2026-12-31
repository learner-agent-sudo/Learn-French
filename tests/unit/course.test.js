import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { lastUsed, nextPart, parts, resume, resumeReview, stepsOf } from '../../site/app/course.js';
import { dayOf } from '../../site/app/memory.js';
import { advance, begin, current, isReturning } from '../../site/app/session.js';

const read = (name) => JSON.parse(readFileSync(new URL(`../../site/units/${name}.json`, import.meta.url), 'utf8'));
const unit = { ...read('01-bonjour'), letters: read('letters'), vowels: read('vowels').vowels };
const state = (lessons = {}, session = null) => ({ lessons, session, log: [] });
const next = (...args) => nextPart(parts(unit, state(...args))).part;
const done = (...names) => Object.fromEntries(names.map((name) => [name === 'vowel' ? `vowels/${unit.vowel}` : `${unit.id}/${name}`, 1]));

test('the next part is what is in progress, then what is not done, then practice', () => {
  assert.ok(unit.watch && unit.conversation, 'this unit has a conversation and a video');
  assert.equal(next(), '1');
  assert.equal(next(done('1')), '2');
  assert.equal(next(done('1'), { id: `${unit.id}/3` }), '3', 'a lesson in progress comes first');
  assert.equal(next(done('1', '2', '3')), 'phonics');
  assert.equal(next(done('1', '2', '3', 'phonics')), 'vowel', 'first how a vowel is made');
  assert.equal(next(done('1', '2', '3', 'phonics', 'vowel')), 'aloud', 'then reading aloud, where the app judges it');
  assert.equal(next(done('1', '2', '3', 'phonics', 'vowel', 'aloud')), 'conversation');
  assert.equal(next(done('1', '2', '3', 'phonics', 'vowel', 'aloud', 'conversation')), 'watch');
  assert.equal(next(done('1', '2', '3', 'phonics', 'vowel', 'aloud', 'conversation', 'watch')), 'check');
  assert.equal(next(done('1', '2', '3', 'phonics', 'vowel', 'aloud', 'conversation', 'watch', 'check')), 'check', 'when all is done, practise');
  assert.equal(next(done('1', '2', '3', 'phonics', 'check')), 'check', 'who goes past the optional parts is not sent back to them');
  assert.equal(next(done('1', '2', '3', 'vowel', 'aloud', 'watch', 'check')), 'phonics', 'who finished the unit before it had phonics is told about it');
  assert.equal(next(done('1', '3', 'check')), '2', 'but a lesson that was passed over is still suggested');
  assert.equal(next(done('1'), { id: '02-other/1' }), '2', 'a session of another unit does not count');
});

test('a vowel training stands in the unit, but belongs to none: it is done once for the whole course', () => {
  const training = (progress) => parts(unit, progress).find(({ part }) => part === 'vowel');
  assert.deepEqual(training(state()), { part: 'vowel', id: 'vowels/a', address: '#/vowels/a', name: 'Vowel training', title: 'How to say *a*', minutes: 3, done: false, latest: false, open: false });
  assert.ok(training(state({ 'vowels/a': 1 })).done);
  assert.equal(next(done('1', '2', '3', 'phonics'), { id: 'vowels/a' }), 'vowel', 'it can be continued');
  assert.equal(next(done('1', '2', '3', 'phonics'), { id: 'vowels/ou' }), 'vowel', 'another one does not count');
  assert.equal(parts(unit, state())[0].address, `#/unit/${unit.id}/1`);
});

test('the unit in use is that of the latest session, or else of the part that was finished last', () => {
  assert.equal(lastUsed(state()), undefined);
  assert.equal(lastUsed(state({ '01-a/1': 5, '02-b/1': 9, '01-a/2': 7 })), '02-b');
  assert.equal(lastUsed(state({ '02-b/1': 9 }, { id: '01-a/2' })), '01-a');
  assert.equal(lastUsed(state({ '01-a/1': 5, '02-b/1': 7, 'vowels/a': 9 }, { id: 'vowels/ou' })), '02-b', 'a vowel training belongs to no unit');
  assert.equal(lastUsed(state({ 'vowels/a': 9 })), undefined);
});

test('practice in the middle of a lesson leads back to the lesson', () => {
  const session = (part) => ({ id: `${unit.id}/${part}` });
  const after = (lessons, latest, ...aside) => nextPart(parts(unit, { ...state(lessons, latest && session(latest)), aside: Object.fromEntries(aside.map((part) => [`${unit.id}/${part}`, session(part)])) })).part;
  assert.equal(after({}, 'phonics', '1'), '1');
  assert.equal(after(done('1'), 'aloud', '2', 'phonics'), '2');
  assert.equal(after(done('1', '2', '3'), 'phonics', 'aloud'), 'phonics', 'without such a lesson, what was in progress last goes on');
  assert.equal(after(done('1'), '1'), '1', 'also a lesson that is repeated');
  assert.equal(after(done('1'), '2', '1'), '2', 'but not if the learner has turned to a new one');
  assert.equal(after(done('1', '2'), null, '1', 'phonics'), '3', 'and what was set aside does not hold up the course');
  const [first, , , quiz, , aloud] = parts(unit, { ...state({}, session('phonics')), aside: { [`${unit.id}/1`]: session('1') } });
  assert.deepEqual([first.open, quiz.open, aloud.open], [true, true, false], 'both can be continued');
});

test('a unit without the optional parts goes from its lessons to the check', () => {
  const { watch, aloud, conversation, vowel, ...without } = unit;
  assert.deepEqual(parts(without, state()).map((item) => item.part), ['1', '2', '3', 'phonics', 'check']);
  assert.equal(nextPart(parts(without, state(done('1', '2', '3', 'phonics')))).part, 'check');
});

test('a saved session is continued, if it belongs to this part', () => {
  for (const part of ['1', 'phonics', 'watch', 'aloud', 'conversation', 'check']) {
    const session = JSON.parse(JSON.stringify(begin(`${unit.id}/${part}`, stepsOf(unit, part, state()))));
    if (part === 'aloud') session.faults = ['y'];
    assert.equal(resume(session, unit, part), session, part);
    assert.equal(resume(session, unit, '2'), null);
    assert.equal(resume(null, unit, part), null);
  }
  const gone = [['check', { do: 'write', phrase: 'removed' }], ['check', { do: 'mean', phrase: 'salut', options: ['salut', 'removed'] }], ['check', { do: 'boxes', phrase: 'salut', extra: ['removed'] }], ['check', { do: 'gap', line: 'removed', hide: 'te', options: ['te', 'toi'] }], ['check', { do: 'sort', items: { salut: 'A friend' } }],
    ['phonics', { do: 'says', phrase: 'salut', key: 'removed', options: ['a'] }], ['phonics', { do: 'missing', phrase: 'salut', key: 'a', options: ['a', 'removed'] }]];
  for (const [part, step] of gone) assert.equal(resume(begin(`${unit.id}/${part}`, [step]), unit, part), null, `a question about something that is gone: ${JSON.stringify(step)}`);
});

test('a lesson that has changed since then goes on at the same place, with its new steps first', () => {
  const steps = stepsOf(unit, '1', state());
  const isNew = (step) => ['sounds', 'boxes'].includes(step.do); // as when phonics came
  let session = begin(`${unit.id}/1`, steps.filter((step) => !isNew(step)));
  const wrong = ['hear', 'match'];
  while (current(session).do !== 'write') session = advance(session, !wrong.includes(current(session).do));
  const went = resume(session, unit, '1');
  assert.deepEqual(went.steps, steps);
  const names = went.queue.map((index) => `${steps[index].do} ${steps[index].phrase ?? ''}`.trim());
  assert.deepEqual(names, [
    'sounds bonjour', 'boxes bonjour', 'sounds salut', 'boxes salut', 'write bonjour', 'write salut', 'talk', // still ahead, in the order of the lesson
    'hear salut', 'hear bonsoir', 'match', // these came back
  ]);
  assert.equal(went.first, session.first);
  assert.ok(isReturning({ ...went, queue: went.queue.slice(-1) }));
});

test('a lesson of which nothing is left starts from the beginning', () => {
  const session = advance(begin(`${unit.id}/1`, [{ do: 'write', phrase: 'removed' }, { do: 'write', phrase: 'bonjour' }]), true);
  assert.equal(resume(session, unit, '1'), null);
});

test('a memory review is continued on the same day, as long as its questions are still in the course', () => {
  const noon = new Date(2026, 0, 10, 12).getTime();
  const asking = (...steps) => ({ ...begin('review', steps), day: dayOf(noon) });
  const review = asking({ do: 'recall', phrase: 'salut', unit: unit.id }, { do: 'says', phrase: 'salut', key: 'a', options: ['a', 'english'], unit: unit.id }, { ...unit.lessons[1].steps.find((step) => step.do === 'gap'), unit: unit.id });
  assert.equal(resumeReview(JSON.parse(JSON.stringify(review)), [unit], noon + 11 * 3600_000).steps.length, 3);
  assert.equal(resumeReview(review, [unit], noon + 13 * 3600_000), null, 'the next day brings a new one');
  assert.equal(resumeReview(review, [], noon), null, 'its unit has left the course');
  assert.equal(resumeReview(asking({ do: 'recall', phrase: 'removed', unit: unit.id }), [unit], noon), null);
  assert.equal(resumeReview(null, [unit], noon), null);
});
