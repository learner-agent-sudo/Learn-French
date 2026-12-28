import assert from 'node:assert/strict';
import { test } from 'node:test';
import { join, soundsIn } from '../../site/app/letters.js';

/** "b=b on=ɔ̃ (t)": letters with their sounds, and silent letters in brackets. */
const show = (groups) => groups?.map(({ letters, sounds, silent }) => (silent ? `(${letters})` : sounds ? `${letters}=${sounds.join('+')}` : letters)).join('|').normalize('NFC');

test('a nasal vowel is one sound', () => {
  assert.deepEqual(soundsIn('bɔ̃ʒuʁ').map((sound) => sound.normalize('NFC')), ['b', 'ɔ̃', 'ʒ', 'u', 'ʁ'].map((sound) => sound.normalize('NFC')));
  assert.deepEqual(soundsIn('sa va'), ['s', 'a', 'v', 'a']);
});

test('letters are joined to the sounds they write', () => {
  assert.equal(show(join('Bonjour !', 'bɔ̃ʒuʁ')), 'B=b|on=ɔ̃|j=ʒ|ou=u|r=ʁ| !'.normalize('NFC'));
  assert.equal(show(join('Salu[t] !', 'saly')), 'S=s|a=a|l=l|u=y|(t)| !');
  assert.equal(show(join('Oui', 'wi')), 'Ou=w|i=i');
  assert.equal(show(join('Bien', 'bjɛ̃')), 'B=b|i=j|en=ɛ̃'.normalize('NFC'));
});

test('one group of letters can write two sounds', () => {
  assert.equal(show(join('Bonsoir', 'bɔ̃swaʁ')), 'B=b|on=ɔ̃|s=s|oi=w+a|r=ʁ'.normalize('NFC'));
});

test('a letter sounds as the text says, not as it usually does', () => {
  assert.equal(show(join('Monsieu[r]', 'məsjø')), 'M=m|on=ə|s=s|i=j|eu=ø|(r)');
  assert.equal(show(join('alle[z]-vou[s]', 'alevu')), 'a=a|ll=l|e=e|(z)|-|v=v|ou=u|(s)');
});

test('letters that do not fit the sounds are noticed', () => {
  assert.equal(join('Salut', 'saly'), null, 'the t is not marked as silent');
  assert.equal(join('Salu[t]', 'salyt'), null, 'the t is heard');
});
