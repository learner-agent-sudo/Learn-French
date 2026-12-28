// Every phrase and line needs a normal and a slow recording. Whether they say the right thing is checked by tools/audio/check.py.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { test } from 'node:test';

const site = new URL('../../site/', import.meta.url);
const units = readdirSync(new URL('units/', site)).filter((name) => /^\d/.test(name)).map((name) => JSON.parse(readFileSync(new URL(`units/${name}`, site), 'utf8')));

for (const unit of units) {
  test(`unit ${unit.number} has a normal and a slow recording of every phrase, and no others`, () => {
    const folder = new URL(`audio/${unit.id}/`, site);
    const wanted = Object.keys({ ...unit.phrases, ...unit.lines }).flatMap((id) => [`${id}.mp3`, `${id}-slow.mp3`]);
    const found = readdirSync(folder);
    assert.deepEqual(found.sort(), wanted.sort());
    for (const name of found) {
      const { size } = statSync(new URL(name, folder));
      assert.ok(size > 4_000 && size < 60_000, `${name} is ${size} bytes`);
      assert.ok(readFileSync(new URL(name, folder)).subarray(0, 200).some((byte, at, bytes) => byte === 0xff && bytes[at + 1] >= 0xe0), `${name} is an MP3 file`);
    }
  });
}
