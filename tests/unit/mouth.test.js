// The drawings of the mouth: do they show what the numbers say, for every vowel and at every moment on the way to it?
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { between, frontView, sideView } from '../../site/app/mouth.js';

const { vowels } = JSON.parse(readFileSync(new URL('../../site/units/vowels.json', import.meta.url), 'utf8'));
const ways = vowels.flatMap(({ id, from, mouth }) => Array.from({ length: 11 }, (_, i) => ({ name: `${id}, ${i} of 10`, mouth: between(from.mouth, mouth, i / 10) })));

/** Points on a line, close to each other. The line may consist of M, C, Q, L and Z, as all of these drawings do except for the teeth and the tongue from the front. */
function points(path) {
  const found = [];
  let now;
  for (const [, letter, rest] of path.matchAll(/([A-Z])([^A-Z]*)/g)) {
    const numbers = rest.trim() ? rest.trim().split(/\s+/).map(Number) : [];
    assert.ok('MCQLZ'.includes(letter) && numbers.every(Number.isFinite), path);
    const size = { M: 2, L: 2, Q: 4, C: 6, Z: 1 }[letter];
    for (let i = 0; i < numbers.length; i += size) {
      const line = [now, ...Array.from({ length: size / 2 }, (_, k) => numbers.slice(i + 2 * k, i + 2 * k + 2))].filter(Boolean);
      for (let t = 0; t <= 1; t += 0.05) {
        let some = line;
        while (some.length > 1) some = some.slice(1).map(([x, y], k) => [some[k][0] + (x - some[k][0]) * t, some[k][1] + (y - some[k][1]) * t]);
        found.push(some[0]);
      }
      now = line.at(-1);
    }
  }
  return found;
}
const reach = (list, axis) => [Math.min(...list.map((point) => point[axis])), Math.max(...list.map((point) => point[axis]))];

test('a movement begins with the known sound and ends with the new one', () => {
  const [from, to] = [{ open: 0.2, round: 1, front: 0.4, high: 0 }, { open: 0.6, round: 0, front: 0.4, high: 1, nose: 1 }];
  assert.deepEqual(between(from, to, 0), { ...from, nose: 0 });
  assert.deepEqual(between(from, to, 1), to);
  assert.deepEqual(between(from, to, 0.5), { open: 0.4, round: 0.5, front: 0.4, high: 0.5, nose: 0.5 });
});

test('at every moment, all lines stay in the picture', () => {
  assert.ok(ways.length > 100);
  for (const { name, mouth } of ways) {
    const front = frontView(mouth);
    for (const path of [...Object.values(sideView(mouth)), ...Object.values(front)]) assert.doesNotMatch(path, /NaN|undefined|Infinity/, name);
    for (const [part, path] of Object.entries(sideView(mouth))) {
      const [[left, right], [top, bottom]] = [0, 1].map((axis) => reach(points(path), axis));
      assert.ok(left >= 14 && right <= 170 && top >= 0 && bottom <= 188, `${name}: ${part} from the side: ${[left, right, top, bottom]}`);
    }
    const [[left, right], [top, bottom]] = [0, 1].map((axis) => reach(points(front.lips), axis));
    assert.ok(left >= 0 && right <= 120 && top >= 12 && bottom <= 124, `${name}: the lips from the front: ${[left, right, top, bottom]}`);
  }
});

test('the tongue goes neither through the roof of the mouth nor through the teeth', () => {
  for (const { name, mouth } of ways) {
    const { tongue, roof, toothDown } = sideView(mouth);
    const above = points(roof);
    const near = (x) => above.reduce((a, b) => (Math.abs(b[0] - x) < Math.abs(a[0] - x) ? b : a));
    for (const [x, y] of points(tongue)) if (x > 58 && x < 140) assert.ok(y > near(x)[1] + 4, `${name}: at ${x}, the tongue is at ${y} and the roof at ${near(x)[1]}`);
    assert.ok(reach(points(tongue), 0)[0] > reach(points(toothDown), 0)[0], name);
  }
});

test('the drawings show what the numbers say', () => {
  const middle = { open: 0.4, round: 0.4, front: 0.5, high: 0.5, nose: 0 };
  const look = (change) => {
    const side = sideView({ ...middle, ...change });
    const front = frontView({ ...middle, ...change });
    const tongue = points(side.tongue).filter(([x]) => x < 148);
    return {
      jaw: reach(points(side.toothDown), 1)[0], lips: reach(points(side.lipUp), 0)[0], top: tongue.reduce((a, b) => (b[1] < a[1] ? b : a)), palate: points(side.roof).at(-1)[1],
      width: reach(points(front.hole), 0)[1] - reach(points(front.hole), 0)[0], height: reach(points(front.hole), 1)[1] - reach(points(front.hole), 1)[0],
    };
  };
  const [shut, wide] = [look({ open: 0.1 }), look({ open: 1 })];
  assert.ok(wide.jaw > shut.jaw + 20 && wide.height > shut.height + 10, 'an open mouth');
  const [flat, round] = [look({ round: 0 }), look({ round: 1 })];
  assert.ok(round.lips < flat.lips - 8 && round.width < flat.width / 2, 'round lips come forward, and leave a small hole');
  const [back, front] = [look({ front: 0 }), look({ front: 1 })];
  assert.ok(front.top[0] < back.top[0] - 20, 'the tongue is highest further forward');
  const [low, high] = [look({ high: 0 }), look({ high: 1 })];
  assert.ok(high.top[1] < low.top[1] - 20, 'the tongue is higher');
  assert.ok(look({ nose: 1 }).palate > look({ nose: 0 }).palate + 15, 'the soft end of the roof hangs down, and lets the air into the nose');
});

test('the drawing of each vowel fits its text', () => {
  const by = Object.fromEntries(vowels.map(({ id, mouth }) => [id, mouth]));
  assert.ok(Object.values(by).every(({ open }) => open <= by.a.open), 'the jaw is lowest for a');
  assert.ok(by.i.high === Math.max(...Object.values(by).map(({ high }) => high)) && by.i.front >= 0.9 && by.i.round === 0, 'i: the tongue high and far forward, no round lips');
  assert.ok(Math.abs(by.u.front - by.i.front) <= 0.1 && Math.abs(by.u.high - by.i.high) <= 0.1 && by.u.round >= 0.9, 'u: the tongue of i, the lips of ou');
  assert.ok(by.ou.front <= 0.2 && by.ou.high >= 0.7 && by.ou.round >= 0.9, 'ou: the tongue far back, round lips');
  assert.ok(by['e-acute'].open < by['e-grave'].open && by['e-acute'].high > by['e-grave'].high, 'è is more open than é');
  assert.ok(by.eu.round >= 0.6 && Math.abs(by.eu.front - by['e-acute'].front) <= 0.2, 'eu: the tongue of é, round lips');
  assert.ok(by.on.round > by.an.round && by.an.round >= by.in.round && by.in.front > by.an.front, 'the lips are round for on, and the tongue is forward for in');
});
