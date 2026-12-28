import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { canResume, nextPart, parts, stepsOf } from '../../site/app/course.js';
import { begin } from '../../site/app/session.js';

const unit = JSON.parse(readFileSync(new URL('../../site/units/01-bonjour.json', import.meta.url), 'utf8'));
const state = (lessons = {}, session = null) => ({ lessons, session, log: [] });
const next = (...args) => nextPart(parts(unit, state(...args))).part;
const done = (...names) => Object.fromEntries(names.map((name) => [`${unit.id}/${name}`, 1]));

test('the next part is what is in progress, then what is not done, then practice', () => {
  assert.ok(unit.watch, 'this unit has a video');
  assert.equal(next(), '1');
  assert.equal(next(done('1')), '2');
  assert.equal(next(done('1'), { id: `${unit.id}/3` }), '3', 'a lesson in progress comes first');
  assert.equal(next(done('1', '2', '3')), 'aloud');
  assert.equal(next(done('1', '2', '3', 'aloud')), 'watch');
  assert.equal(next(done('1', '2', '3', 'aloud', 'watch')), 'check');
  assert.equal(next(done('1', '2', '3', 'aloud', 'watch', 'check')), 'check', 'when all is done, practise');
  assert.equal(next(done('1', '2', '3', 'check')), 'check', 'who goes past reading aloud and the video is not sent back to them');
  assert.equal(next(done('1', '3', 'check')), '2', 'but a lesson that was passed over is still suggested');
  assert.equal(next(done('1'), { id: '02-other/1' }), '2', 'a session of another unit does not count');
});

test('a unit without a video and reading aloud goes from its lessons to the check', () => {
  const { watch, aloud, ...without } = unit;
  assert.deepEqual(parts(without, state()).map((item) => item.part), ['1', '2', '3', 'check']);
  assert.equal(nextPart(parts(without, state(done('1', '2', '3')))).part, 'check');
});

test('a session is only continued if its lesson is still the same', () => {
  const session = begin(`${unit.id}/1`, stepsOf(unit, '1', []));
  assert.ok(canResume(JSON.parse(JSON.stringify(session)), unit, '1'));
  assert.ok(!canResume(session, unit, '2'));
  assert.ok(!canResume(null, unit, '1'));
  assert.ok(!canResume({ ...session, steps: session.steps.slice(1) }, unit, '1'));
  const listening = begin(`${unit.id}/watch`, stepsOf(unit, 'watch', []));
  assert.ok(canResume(JSON.parse(JSON.stringify(listening)), unit, 'watch'));
  assert.ok(!canResume({ ...listening, steps: listening.steps.slice(1) }, unit, 'watch'));
  const reading = begin(`${unit.id}/aloud`, stepsOf(unit, 'aloud', []));
  assert.ok(canResume({ ...JSON.parse(JSON.stringify(reading)), faults: ['y'] }, unit, 'aloud'));
  const check = begin(`${unit.id}/check`, stepsOf(unit, 'check', []));
  assert.ok(canResume(check, unit, 'check'));
  assert.ok(!canResume({ ...check, steps: [{ do: 'write', phrase: 'removed' }] }, unit, 'check'));
});
