// Every phrase and line needs a normal and a slow recording. Whether they say the right thing is checked by tools/audio/check.py.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { test } from 'node:test';
import { soundsIn } from '../../site/app/letters.js';

const site = new URL('../../site/', import.meta.url);
const units = readdirSync(new URL('units/', site)).filter((name) => /^\d/.test(name)).map((name) => JSON.parse(readFileSync(new URL(`units/${name}`, site), 'utf8')));

/** The recordings in a folder are exactly the wanted ones, and each looks like an MP3 file of a sensible size. */
function compare(folder, wanted, smallest, largest) {
  const found = readdirSync(folder);
  assert.deepEqual(found.sort(), wanted.map((name) => `${name}.mp3`).sort());
  for (const name of found) {
    const { size } = statSync(new URL(name, folder));
    assert.ok(size > smallest && size < largest, `${name} is ${size} bytes`);
    assert.ok(readFileSync(new URL(name, folder)).subarray(0, 200).some((byte, at, bytes) => byte === 0xff && bytes[at + 1] >= 0xe0), `${name} is an MP3 file`);
  }
}

test('every single sound of the phonics table has a recording, and there are no others', () => {
  const table = JSON.parse(readFileSync(new URL('units/letters.json', site), 'utf8'));
  compare(new URL('audio/sounds/', site), [...new Set(Object.entries(table).map(([key, { say = key }]) => say))], 4_000, 12_000);
});

test('every word of the vowel trainings, and every mistake that they warn of, has a normal and a slow recording, and there are no others', () => {
  const { phrases, mistakes } = JSON.parse(readFileSync(new URL('units/vowels.json', site), 'utf8'));
  compare(new URL('audio/vowels/', site), Object.keys({ ...phrases, ...mistakes }).flatMap((id) => [id, `${id}-slow`]), 4_000, 60_000);
});

for (const unit of units) {
  test(`unit ${unit.number} has a normal and a slow recording of every phrase, and no others`, () => {
    compare(new URL(`audio/${unit.id}/`, site), Object.keys({ ...unit.phrases, ...unit.lines }).flatMap((id) => [id, `${id}-slow`]), 4_000, 60_000);
  });

  test(`unit ${unit.number}: it is known when each sound begins in the slow recordings`, () => {
    const times = JSON.parse(readFileSync(new URL(`audio/${unit.id}.json`, site), 'utf8'));
    assert.deepEqual(Object.keys(times), Object.keys(unit.phrases));
    for (const [id, starts] of Object.entries(times)) {
      assert.equal(starts.length, soundsIn(unit.phrases[id].ipa).length, id);
      assert.ok(starts.every((start, i) => i === 0 || start > starts[i - 1]), `${id}: ${starts}`);
    }
  });
}
