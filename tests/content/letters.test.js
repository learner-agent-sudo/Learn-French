// The phonics table: which letters write which sound, with a clue for each. All units share it.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import dictionary from 'dictionary-fr';
import nspell from 'nspell';
import { phrases as pieces, plain } from '../../site/app/french.js';
import { join } from '../../site/app/letters.js';

const table = JSON.parse(readFileSync(new URL('../../site/units/letters.json', import.meta.url), 'utf8'));
const entries = Object.entries(table);

test('all letters can write their sound, and no pair is listed twice', () => {
  for (const [key, { write, ipa }] of entries) assert.ok(join(write, ipa), `${key}: *${write}* does not write [${ipa}]`);
  assert.equal(new Set(entries.map(([, { write, ipa }]) => `${write} ${ipa.normalize('NFD')}`)).size, entries.length);
});

test('only letters that sound about as in English have no clue', () => {
  assert.deepEqual(entries.filter(([, { like }]) => !like).map(([, { write }]) => write).sort(), [...'bdlmnpstv']);
});

test('clues are short, and their French is spelled correctly', () => {
  const spelling = nspell(dictionary);
  const groups = new Set(entries.map(([, { write }]) => write));
  for (const [key, { like = '', more = '' }] of entries) {
    assert.ok(like.length <= 40, `${key}: ${like}`);
    assert.ok(plain(more).length <= 100, `${key}: ${more}`);
    for (const { french } of pieces(more)) assert.ok(!french || groups.has(french) || spelling.correct(plain(french)), `${key}: ${french}`);
  }
});
