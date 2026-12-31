import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { correct, correctVowel, inShort, tip } from '../../site/app/coach.js';
import { placesOf } from '../../site/app/ear.js';
import { join, withOwn } from '../../site/app/letters.js';

const folder = new URL('../../site/units/', import.meta.url);
const units = readdirSync(folder).filter((name) => /^\d/.test(name)).map((name) => JSON.parse(readFileSync(new URL(name, folder), 'utf8')));
const all = Object.assign({}, ...units.map(({ phrases, lines }) => ({ ...phrases, ...lines })));
const groupsOf = (id) => join(all[id].fr, all[id].ipa);
/** The marks of a phrase that was said well, except for the given letters: { on: 'ɔn' }. An "?" in front: not sure. */
function marks(id, faults = {}) {
  const groups = groupsOf(id);
  let proof = 9;
  return placesOf(groups).map(({ group, letters, sound }) => {
    const heard = faults[letters];
    if (heard === undefined) return { group, letters, sound, mark: sound === 'ʁ' ? 'free' : 'right' };
    const unsure = heard.startsWith('?');
    return { group, letters, sound, mark: unsure ? 'unsure' : 'off', heard: heard.replace('?', ''), proof: unsure ? 0.7 : proof-- };
  });
}
const answer = (id, faults, more) => correct(groupsOf(id), { marks: marks(id, faults), fit: -0.5, other: null, ...more });

test('every mistake that the app can hear has a complete explanation', () => {
  let count = 0;
  for (const id of Object.keys(all)) {
    const groups = groupsOf(id);
    for (const { group, letters, sound, wrong } of placesOf(groups)) {
      for (const heard of wrong) {
        for (const mark of ['off', 'unsure']) {
          const text = tip(groups, { group, letters, sound, mark, heard: heard.join('').normalize('NFC') });
          assert.doesNotMatch(text, /undefined|null|false/, `${id}: ${letters} ${sound} -> ${heard}: ${text}`);
          assert.match(text, /^(\*|[A-Z]).+\.$/, text);
          assert.equal((text.match(/\*/g) ?? []).length % 2, 0, text);
          count += 1;
        }
      }
    }
  }
  assert.ok(count > 2000, `${count}`);
});

test('the explanations say what was heard, where, and what to do', () => {
  const [first, more] = answer('bonjour', { on: 'ɔn' }).notes;
  assert.equal(first, 'I heard an n after *on*. Round your lips and say “oh”, partly through your nose. The tip of your tongue stays down, so that no n follows.');
  assert.equal(more, undefined);
  assert.equal(answer('salut', { u: 'u' }).notes[0], '*u* sounded like “oo”. Say “ee”, keep your tongue there, and round your lips as if to blow out a candle.');
  assert.equal(answer('salut', { t: 't' }).notes[0], 'I heard the *t* at the end of *Salu[t]*. It is silent.');
  assert.equal(answer('bonsoir', { oi: 'v' }).notes[0], '*oi* was not right. Say “wa”, in one go.');
  assert.equal(answer('bonjour-madame', { on: 'o' }).notes[0], '*on* in *Bonjour* did not go through your nose. Round your lips and say “oh”, partly through your nose.');
  assert.equal(answer('comment-allez-vous', { t: '' }).notes[0], 'I did not hear *t* in *Comment*. You say it here because it links the two words.');
  assert.match(answer('sil-vous-plait', { v: 'w' }).notes[0], /^\*v\* in \*vou\[s\]\* sounded like “w”\. Your upper teeth/);
  assert.equal(answer('sil-vous-plait', { l: '' }).notes[0], "I did not hear *l* in *S'il*. Say it like the “l” of “let”.", 'the l is there twice, but named once');
});

test('a name alone is not an answer: the sentence around it must be there', () => {
  const groups = withOwn("Je m'appell[e] Alex.", 'ʒəmapɛlalɛks', 'Alex');
  const heard = (fit) => ({ marks: placesOf(groups).map(({ group, letters, sound }) => ({ group, letters, sound, mark: sound === '…' ? 'free' : 'right' })), fit, other: null });
  assert.equal(correct(groups, heard(-1.5)).verdict, 'right');
  assert.equal(correct(groups, heard(-3.4)).verdict, 'unclear');
  assert.equal(answer('madame', {}, { fit: -3.4 }).verdict, 'right', 'elsewhere, a bad fit alone does not matter');
});

test('the advice fits the mistake, and names which of two equal letters was off', () => {
  /** "madame" with one of its vowels said as something else. */
  const madame = (which, heard) => {
    const list = marks('madame');
    Object.assign(list.filter(({ sound }) => sound === 'a')[which], { mark: 'off', heard, proof: 2 });
    return correct(groupsOf('madame'), { marks: list, fit: -0.5, other: null });
  };
  assert.deepEqual(madame(0, 'ø').notes, ['The first *a* sounded like “uh”. English weakens vowels like this, French does not. Drop your jaw and say a full “ah”.']);
  assert.deepEqual(madame(1, 'e').notes, ['The second *a* sounded like “eh”. Open your mouth wider: drop your jaw, and say “ah”.']);
  assert.deepEqual(answer('madame', { a: 'ø' }).notes, ['*a* sounded like “uh”. English weakens vowels like this, French does not. Drop your jaw and say a full “ah”.'], 'both of them');
  assert.match(answer('bonjour-madame', { a: 'ø' }).notes[0], /^\*a\* in \*madam\[e\]\* sounded like “uh”/);
  assert.equal(answer('bonjour', { ou: 'y' }).notes[0], '*ou* sounded like the *u* of *salu[t]*. Your tongue was too far forward. Pull it back, and keep your lips in a small, tight circle.');
  assert.match(answer('salut', { a: 'i' }).notes[0], /Open your mouth and say “ah”\.$/, 'the general advice for all other mistakes');
});

test('an answer that is not right yet says how much of it was', () => {
  assert.equal(answer('madame', { d: 't' }).tally, '4 of 5 sounds were right.');
  assert.equal(answer('madame', { d: 't', m: '?n' }).tally, '3 of 5 sounds were right.', 'a doubt about the last m is not counted as right');
  assert.equal(answer('bonjour', { on: 'ɔn' }).tally, '3 of 4 sounds were right.', 'the r is not judged, so it is not counted');
  assert.equal(answer('oui', { i: 'e' }).tally, '1 of 2 sounds was right.');
  assert.equal(answer('salut', { t: 't' }).tally, 'All the sounds were right.', 'and a silent letter was said');
  assert.equal(answer('salut', { u: '?u' }).tally, undefined, 'a right answer needs no numbers');
  assert.equal(answer('oui', { Ou: 'v', i: 'e' }).tally, undefined, 'nor does one in which nothing was right');
});

test('the verdict depends on how much was off', () => {
  assert.deepEqual(answer('bonjour'), { verdict: 'right', notes: [], faults: [] });
  assert.equal(answer('bonjour', { on: 'ɔn', j: 'dʒ' }).verdict, 'nearly');
  assert.equal(answer('bonjour', { on: 'ɔn', j: 'dʒ', ou: 'y' }).verdict, 'wrong');
  assert.equal(answer('bien-et-toi', { v: 'f', m: 'n', c: 'k' }).verdict, 'nearly', 'three slips in a long sentence');
  assert.equal(answer('bonjour', { on: 'ɔn', j: 'dʒ', ou: 'y' }).notes.length, 2, 'no more than two at a time');
  assert.deepEqual(answer('salut', { u: 'u', t: 't' }).faults, ['y', '[t]']);
});

test('a doubt is a hint, not a fault', () => {
  const { verdict, notes, faults, doubt } = answer('salut', { u: '?u' });
  assert.equal(verdict, 'right');
  assert.deepEqual(faults, []);
  assert.equal(doubt, 'y', 'so that the answer can lead to its training');
  assert.match(notes[0], /^I am not sure about \*u\*\. Say “ee”/);
  assert.equal(answer('bonjour', { on: 'ɔn', ou: '?y' }).notes.length, 1, 'doubts wait until the clear faults are gone');
  assert.equal(answer('bonjour', { on: 'ɔn', ou: '?y' }).doubt, undefined);
  assert.equal(answer('salut', { t: '?t' }).doubt, undefined, 'a silent letter has no training');
});

test('the end of a lesson names the sounds that were off more than once', () => {
  const unit = units[0];
  const faults = ['y', 'ɔ̃', 'y', '[t]', 'e', '[s]', '[e]', 'w'];
  assert.deepEqual(inShort(unit, faults), [
    { example: 'salut', advice: 'Letters in grey pencil are silent, as at the end of *Salu[t]*.' },
    { sound: 'y', example: 'salut', advice: '*u*, as in *Salu[t]*. Say “ee”, keep your tongue there, and round your lips as if to blow out a candle.' },
  ]);
  assert.deepEqual(inShort(unit, []), []);
  assert.deepEqual(inShort(unit, ['y', 'e']), [], 'once is no pattern');
  const sounds = new Set(Object.keys(all).flatMap((id) => placesOf(groupsOf(id)).map(({ sound }) => sound).filter(Boolean)));
  for (const sound of sounds) {
    for (const { example, advice } of inShort(unit, [sound, sound])) {
      assert.ok(unit.phrases[example]);
      assert.doesNotMatch(advice, /undefined/, advice);
    }
  }
});

test('in a vowel training only the vowel counts, and a doubt is not good enough', () => {
  /** "madame" in the training of a. first, second: what the two vowels sounded like, with "?" if the app is not sure. others: what else was off */
  const say = (first, second, { fit = -0.5, ...others } = {}) => {
    const all = marks('madame', others);
    const asked = all.filter(({ sound }) => sound === 'a');
    [first, second].forEach((heard, i) => heard && Object.assign(asked[i], { mark: heard.startsWith('?') ? 'unsure' : 'off', heard: heard.replace('?', ''), proof: heard.startsWith('?') ? 0.3 : 2 }));
    return correctVowel(groupsOf('madame'), { marks: all, fit }, asked);
  };
  assert.deepEqual(say(), { verdict: 'right', notes: [], faults: [] });
  assert.equal(say('', '', { d: 't', m: 'n' }).verdict, 'right', 'the other sounds are not what is practised');
  assert.deepEqual(say('?ø'), { verdict: 'nearly', faults: [], notes: ['I am not sure about the first *a*. It was close to “uh”. English weakens vowels like this, French does not. Drop your jaw and say a full “ah”.'] });
  assert.deepEqual(say('ø'), { verdict: 'nearly', faults: ['a'], notes: ['The first *a* sounded like “uh”. English weakens vowels like this, French does not. Drop your jaw and say a full “ah”.'] });
  assert.equal(say('ø', '?e').verdict, 'nearly');
  assert.equal(say('ø', '?ø').notes.length, 2, 'a doubt and a mistake are two things');
  assert.deepEqual(say('ø', 'ø'), { verdict: 'wrong', faults: ['a', 'a'], notes: ['*a* sounded like “uh”. English weakens vowels like this, French does not. Drop your jaw and say a full “ah”.'] }, 'the same mistake is named once');
  assert.equal(say('i', 'i', { M: 'b', d: 'k', m: 'p', fit: -7 }).verdict, 'unclear', 'something else was said');
  assert.equal(say('i', 'i', { fit: -7 }).verdict, 'wrong', 'all consonants were right, so it was this word');
});

test('another phrase, and something that fits nothing, are not judged sound by sound', () => {
  assert.equal(answer('bonjour', { on: 'a' }, { other: 'bonsoir' }).verdict, 'other');
  assert.equal(answer('bonjour', { b: 'p', on: 'a', j: 'z', ou: 'i' }, { fit: -7 }).verdict, 'unclear');
  assert.equal(answer('bonjour', { on: 'a' }, { fit: -5 }).verdict, 'nearly', 'one clear fault is still named');
});
