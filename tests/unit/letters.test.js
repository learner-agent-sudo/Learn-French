import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { typeset } from '../../site/app/french.js';
import { aroundLetters, boxesOf, clue, elsewhere, groupsIn, isTaught, join, phrasesWith, recordingOf, soundLike, soundsIn, whyNot, whyNotLike, withOwn } from '../../site/app/letters.js';

const read = (name) => JSON.parse(readFileSync(new URL(`../../site/units/${name}.json`, import.meta.url), 'utf8'));
const unit = { ...read('01-bonjour'), letters: read('letters') };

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

test('a nasal vowel can link to the next word with its n', () => {
  const link = (fr, ipa) => boxesOf({ phrases: { it: { fr, ipa } }, lines: {}, letters: unit.letters }, 'it').map((word) => word.map(({ letters, key, first, count }) => (key ? `${letters}: ${key} ${first}+${count}` : `(${letters})`)));
  assert.equal(show(join('Un ami', 'œ̃nami')), 'U=œ̃|n=n| |a=a|m=m|i=i'.normalize('NFC'), 'the coach can say that the n was missing');
  assert.equal(show(join('Mon ami[e]', 'mɔ̃nami')), 'M=m|o=ɔ̃|n=n| |a=a|m=m|i=i|(e)'.normalize('NFC'));
  assert.equal(show(join('Un livr[e]', 'œ̃livʁ')), 'Un=œ̃| |l=l|i=i|v=v|r=ʁ|(e)'.normalize('NFC'), 'before a consonant, it is one sound');
  assert.deepEqual(link('Un ami', 'œ̃nami'), [['un: un 0+2'], ['a: a 2+1', 'm: m 3+1', 'i: i 4+1']], 'in the boxes, *un* stays one piece');
  assert.deepEqual(link('Un[e] ami[e]', 'ynami'), [['u: u 0+1', 'n: n 1+1', '(e)'], ['a: a 2+1', 'm: m 3+1', 'i: i 4+1', '(e)']], '*une* has two sounds');
});

test('letters that do not fit the sounds are noticed', () => {
  assert.equal(join('Salut', 'saly'), null, 'the t is not marked as silent');
  assert.equal(join('Salu[t]', 'salyt'), null, 'the t is heard');
});

/** "b on j ou r": the boxes of a phrase, words apart, silent letters in brackets. */
const boxes = (id) => boxesOf(unit, id)?.map((word) => word.map(({ letters, silent }) => (silent ? `(${letters})` : letters)).join(' ')).join(' | ');

test('words of the learner’s own are one group, whatever they sound like', () => {
  const shown = (...phrase) => withOwn(...phrase).map(({ letters, sounds, silent }) => (sounds ? `${letters}=${sounds.join('')}` : silent ? `(${letters})` : letters)).join(' ').normalize('NFC');
  assert.equal(shown("Je m'appell[e] Alex.", 'ʒəmapɛlalɛks', 'Alex'), 'J=ʒ e=ə   m=m \' a=a pp=p e=ɛ ll=l (e)   Alex=… .');
  assert.equal(shown("J'ai trent[e] an[s].", 'ʒetʁɑ̃tɑ̃', 'trent[e]'), 'J=ʒ \' ai=e   trente=…   an=ɑ̃ (s) .', 'also in the middle');
});

test('a phrase is laid out in boxes: one for each sound, and one for each silent letter', () => {
  assert.equal(boxes('bonjour'), 'b on j ou r');
  assert.equal(boxes('salut'), 's a l u (t)');
  assert.equal(boxes('bonsoir'), 'b on s oi r');
  assert.equal(boxes('sil-vous-plait'), 's’ i l | v ou (s) | p l aî (t)');
  assert.equal(boxes('et-toi'), 'e (t) | t oi');
  assert.equal(boxes('comment-allez-vous'), 'c o mm en t | a ll e (z) | v ou (s)');
});

test('letters that are taught as one share a box', () => {
  assert.equal(boxes('ca-va-bien'), 'ç a | v a | b ien');
  assert.equal(boxes('oui'), 'oui');
});

test('a word that breaks the rules has no boxes', () => {
  assert.equal(boxes('monsieur'), undefined);
});

test('a box knows its sound in the table, and where it is in the recording', () => {
  assert.deepEqual(boxesOf(unit, 'bonsoir').flat().map(({ key, first, count }) => [key, first, count]), [['b', 0, 1], ['on', 1, 1], ['s', 2, 1], ['oi', 3, 2], ['r', 5, 1]]);
  assert.deepEqual(boxesOf(unit, 'merci').flat().map(({ key }) => key), ['m', 'e-bed', 'r', 'c-soft', 'i']);
  assert.deepEqual(boxesOf(unit, 'salut').flat().at(-1), { letters: 't', silent: true });
});

test('every sound has a clue and a recording, and two spellings of one sound share them', () => {
  const { letters: table } = unit;
  assert.equal(clue(table, 'ou'), '“oo”, as in “soup”');
  assert.equal(clue(table, 'b'), '“b”, almost as in English');
  assert.equal(recordingOf(table, 'c-soft'), 's');
  assert.equal(recordingOf(table, 'on'), 'on');
  assert.equal(elsewhere(table, 't'), 't');
  assert.equal(elsewhere(table, 'e'), 'e-short');
  assert.equal(elsewhere(table, 'w'), undefined, 'not every letter is in the table');
  assert.equal(clue(table, 'c-soft'), clue(table, 'c-tail'));
});

test('a phrase can be taken apart at some letters, with its marks and signs', () => {
  assert.deepEqual(aroundLetters(unit, 'salut', 'u'), ['Sal', 'u', '[t]\u00a0!']);
  assert.deepEqual(aroundLetters(unit, 'sil-vous-plait', 'ai'), ['S’il vou[s] pl', 'aî', '[t].']);
  assert.deepEqual(aroundLetters(unit, 'et-toi', 'e-ay'), ['', 'E', '[t] toi\u00a0?']);
  assert.deepEqual(aroundLetters(unit, 'comment-allez-vous', 'e-ay'), ['Comment all', 'e', '[z]-vou[s]\u00a0?'], 'the e of allez, not that of comment');
  for (const key of Object.keys(unit.letters)) {
    for (const id of phrasesWith(unit, key)) {
      const pieces = aroundLetters(unit, id, key);
      assert.equal(pieces.join(''), typeset(unit.phrases[id].fr));
      assert.equal(pieces[1].toLowerCase().replace(/(.)\1/, '$1').replace('’', ''), unit.letters[key].write, `${key} in ${id}`);
    }
  }
});

test('only a word whose letters were taught can be dictated', () => {
  assert.ok(isTaught(unit, 'bonjour'));
  assert.ok(isTaught(unit, 'pardon'), 'all its letters are taught by other words');
  assert.ok(!isTaught(unit, 'au-revoir'), 'no card has taught au');
  assert.ok(!isTaught(unit, 'monsieur'), 'it breaks the rules');
  assert.ok(!isTaught({ ...unit, number: 0 }, 'bonjour'), 'before unit 1, no card has taught *on*');
  assert.ok(isTaught({ ...unit, number: 2, lessons: [] }, 'bonjour'), 'what an earlier unit has taught counts');
});

test('a wrong letter is explained by its sound, and by the rule for the right one if they are easily mixed up', () => {
  const { letters: table } = unit;
  const box = (key) => ({ letters: table[key].write, key });
  assert.equal(whyNot(table, box('u'), box('ou')), '*u* sounds like “ee” with round lips. Here you hear “oo”, as in “soup”: *ou*.');
  assert.equal(whyNot(table, box('c-hard'), box('c-tail')), '*c* sounds like “k”. Here you hear “s”: *ç*. Before a, o or u, a plain c is “k”. The tail makes it “s”.');
  assert.equal(whyNot(table, box('s'), box('c-soft')), '*s* has the right sound, but here it is written *c*. That is how a c sounds before e, i and y.');
  assert.equal(whyNot(table, box('a'), { letters: 't', silent: true }), 'The dashed box is for a letter that nobody says. Here it is *t*.');
  assert.equal(whyNot(table, { letters: 'z', key: undefined }, box('a')), 'Here you hear “ah”: *a*.');
});

test('letters that write one sound together are known by what they sound like, for the notes on wrong letters', () => {
  const second = { ...read('02-je-mappelle'), letters: read('letters') };
  assert.deepEqual(groupsIn(second, 'cest-qui'), { qu: '“k”' });
  assert.deepEqual(groupsIn(second, 'je-suis-de-paris'), { ui: '“wee”, with tight, round lips' });
  assert.deepEqual(groupsIn(second, 'je-mappelle'), {}, 'one letter for each sound');
  assert.deepEqual(groupsIn({ ...second, groups: { ss: 'the s of “see”' } }, 'moi-aussi'), { oi: '“wa”', au: '“oh”', ss: 'the s of “see”' }, 'a unit can add its own');
});

test('a wrong sound is explained', () => {
  const { letters: table } = unit;
  assert.equal(soundLike(table, 'ou', 'u'), '“ee” with round lips');
  assert.equal(soundLike(table, 'ou', 'english'), 'the “ou” of “house”');
  assert.equal(whyNotLike(table, 'ou', 'english'), 'That is the English sound. Here, *ou* sounds like “oo”, as in “soup”.');
  assert.equal(whyNotLike(table, 'ou', 'u'), 'That is how *u* sounds. Here, *ou* sounds like “oo”, as in “soup”.');
  assert.equal(whyNotLike(table, 'c-soft', 'c-hard'), 'The letter *c* can sound like that, but not here. Here, *c* sounds like “s”. That is how a c sounds before e, i and y.');
});
