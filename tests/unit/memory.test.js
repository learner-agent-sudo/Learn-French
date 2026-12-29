// The timing of the memory review: does it agree with the makers of the method, and do days begin where the learner is?
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { fsrs } from 'ts-fsrs'; // version 5.4.2, whose standard method is FSRS-6, with the same settings
import { chance, dayOf, dueDay, learn, remember } from '../../site/app/memory.js';

const HOUR = 3_600_000;
const NOON = Date.UTC(2026, 0, 1, 12);
const { TZ } = process.env;
afterEach(() => { if (TZ) process.env.TZ = TZ; else delete process.env.TZ; });

/** After how many days something comes back, if each of these answers is given on the day it is asked. */
function pauses(scores) {
  let memory;
  let now = NOON;
  return scores.map((score) => {
    memory = learn(memory, score, now);
    if (!score) memory = learn(memory, 1, now); // a wrong answer comes back before the end, and then it is right
    const days = dueDay(memory) - dayOf(now);
    now += days * 24 * HOUR;
    return days;
  });
}

test('what is known comes back later and later, what was missed comes back soon', () => { // the numbers in specs/0005-memory-review.md
  assert.deepEqual(pauses([1, 1, 1, 1]), [2, 11, 46, 163]);
  assert.deepEqual(pauses([0, 1, 1, 1, 1]), [1, 2, 6, 18, 45]);
  assert.deepEqual(pauses([1, 1, 1, 0]), [2, 11, 46, 3]);
  assert.ok(pauses([0.5, 0.5, 0.5]).at(-1) < pauses([1, 1, 1]).at(-1), 'with a hint, it comes back earlier');
});

test("the timing agrees with the makers' own program", () => {
  let seed = 5;
  const random = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const theirs = fsrs({ request_retention: 0.9, enable_fuzz: false, enable_short_term: true });
  const near = (mine, right, what) => assert.ok(Math.abs(mine - right) <= Math.max(0.0005, right * 0.005), `${what}: ${mine}, not ${right}`);
  for (let series = 0; series < 1000; series++) {
    let memory;
    let state = null;
    let now = NOON;
    for (let answer = 0; answer < 12; answer++) {
      const score = [0, 0.5, 1, 1, 1][Math.floor(random() * 5)];
      const days = memory && random() > 0.3 ? Math.floor(random() * 3 * Math.max(1, memory[0])) : 0; // too early, in time or too late
      now += days * 24 * HOUR;
      if (memory) near(chance(memory, days), theirs.forgetting_curve(days, state.stability), 'chance');
      memory = learn(memory, score, now);
      state = theirs.next_state(state, days, 1 + 2 * score);
      near(memory[0], state.stability, 'stability');
      near(memory[1], state.difficulty, 'difficulty');
      assert.ok(Math.abs(dueDay(memory) - dayOf(now) - theirs.next_interval(state.stability, 0)) <= 1, 'the same day, or a neighbour when it is just between two');
    }
  }
});

test('something comes back when the chance to know it has fallen to 90%', () => {
  for (const stability of [1, 2.3065, 40, 700]) assert.ok(Math.abs(chance([stability], stability) - 0.9) < 1e-9);
  assert.equal(chance([5], 0), 1);
});

test('a day begins at midnight where the learner is', () => {
  for (const zone of ['America/Los_Angeles', 'Europe/Paris', 'Pacific/Auckland']) {
    process.env.TZ = zone;
    const evening = new Date(2026, 2, 7, 23, 50).getTime();
    assert.equal(dueDay(learn(undefined, 0, evening)), dayOf(evening + 20 * 60_000), `${zone}: twenty minutes later it is the next day`);
    for (let day = 1; day < 400; day++) { // also on the days with 23 or 25 hours
      assert.equal(dayOf(new Date(2026, 0, 1 + day, 0, 1).getTime()) - dayOf(new Date(2026, 0, day, 23, 59).getTime()), 1, `${zone}, day ${day}`);
    }
  }
});

test('each answer counts once, and reading aloud does not count', () => {
  const log = [[NOON, 'x/a', 'hear', 1], [NOON + 1, 'x/a', 'aloud', 0], [NOON + 2, 'x/a', 'write', 0]];
  const memories = remember({}, log);
  assert.deepEqual(memories, { 'x/a': learn(learn(undefined, 1, NOON), 0, NOON + 2) });
  assert.deepEqual(remember(memories, log), memories, 'the same answers again change nothing');
  assert.deepEqual(remember(remember({}, log.slice(0, 1)), log), memories, 'only the newer ones are added');
});
