import assert from 'node:assert/strict';
import { test } from 'node:test';
import { firstLetters, phrases, plain, segments } from '../../site/app/french.js';

test('silent letters are separated from the letters you hear', () => {
  assert.deepEqual(segments('Salu[t] !'), [
    { text: 'Salu', silent: false }, { text: 't', silent: true }, { text: ' !', silent: false },
  ]);
  assert.deepEqual(segments('Oui'), [{ text: 'Oui', silent: false }]);
  assert.deepEqual(segments('[H]ui[t]').map((piece) => piece.silent), [true, false, true]);
});

test('the plain text has no brackets', () => {
  assert.equal(plain("S'il vou[s] plaî[t]."), "S'il vous plaît.");
});

test('French examples are found inside English explanations', () => {
  assert.deepEqual(phrases('Say *Salu[t]* to a friend.'), [{ text: 'Say ' }, { french: 'Salu[t]' }, { text: ' to a friend.' }]);
  assert.deepEqual(phrases('No example here.'), [{ text: 'No example here.' }]);
});

test('the first letter of each word is a help for writing from memory', () => {
  assert.equal(firstLetters("J'ai fai[m]."), 'J’a_ f___.');
  assert.equal(firstLetters("Est-[c]e que tu es à l'[h]ôte[l] ?"), 'E__-c_ q__ t_ e_ à l’h____\u00a0?');
  assert.equal(firstLetters('Écoute !'), 'É_____\u00a0!');
});
