// The phonics table: which letters write which sound, with a clue for each. All units share it.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import dictionary from 'dictionary-fr';
import nspell from 'nspell';
import { phrases as pieces, plain } from '../../site/app/french.js';
import { join, whyNot, whyNotLike } from '../../site/app/letters.js';

const folder = new URL('../../site/units/', import.meta.url);
const read = (name) => JSON.parse(readFileSync(new URL(name, folder), 'utf8'));
const table = read('letters.json');
const entries = Object.entries(table);

test('all letters can write their sound, and no pair is listed twice', () => {
  for (const [key, { write, ipa }] of entries) assert.ok(join(write, ipa), `${key}: *${write}* does not write [${ipa}]`);
  assert.equal(new Set(entries.map(([, { write, ipa }]) => `${write} ${ipa.normalize('NFD')}`)).size, entries.length);
});

test('the table knows in which unit a card teaches each letter', () => {
  const taught = readdirSync(folder).filter((name) => /^\d/.test(name)).map(read)
    .flatMap(({ number, lessons }) => lessons.flatMap(({ steps }) => steps).filter((step) => step.do === 'sounds').flatMap((step) => step.new.map((key) => [key, number])));
  assert.deepEqual(Object.fromEntries(entries.filter(([, { unit }]) => unit).map(([key, { unit }]) => [key, unit])), Object.fromEntries(taught));
});

test('only letters that sound about as in English have no clue', () => {
  assert.deepEqual(entries.filter(([, { like }]) => !like).map(([, { write }]) => write).sort(), [...'bdflmnpstv']);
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

test('letters that are asked in the quiz have enough wrong answers, and each one is explained briefly', () => {
  const clear = (text, about) => assert.ok(!/undefined|\s{2}/.test(text) && plain(text).length <= 170, `${about}: ${text}`);
  const asked = entries.filter(([, { mix }]) => mix);
  assert.ok(asked.length >= 15);
  for (const [key, { write, ipa, mix, english }] of asked) {
    assert.ok(mix.every((other) => table[other] && other !== key), `${key}: ${mix}`);
    assert.ok(new Set(mix.map((other) => table[other].write).filter((other) => other !== write)).size >= 2, `${key}: other letters`);
    assert.ok(new Set([english, ...mix.map((other) => table[other].ipa)].filter((other) => other && other !== ipa)).size >= 2, `${key}: other sounds`);
    if (english) assert.match(english, new RegExp(`^the “${write.normalize('NFD').replace(/\p{M}/gu, '')}” of “[a-z]*${write.normalize('NFD').replace(/\p{M}/gu, '')}[a-z]*”$`, 'u'), key);
    for (const other of [...mix, english && 'english'].filter(Boolean)) clear(whyNotLike(table, key, other), `${key} heard as ${other}`);
  }
  for (const [key, { write }] of entries) {
    for (const [other, tile] of entries) if (tile.write !== write) clear(whyNot(table, { letters: tile.write, key: other }, { letters: write, key }), `${other} in the box of ${key}`);
  }
});
