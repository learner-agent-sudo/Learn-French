// Checks the vowel trainings (site/units/vowels.json): the words against French reference data, and that each one trains what it says.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { describe, test } from 'node:test';
import dictionary from 'dictionary-fr';
import nspell from 'nspell';
import { phrases as pieces, plain, segments } from '../../site/app/french.js';
import { join, soundsIn } from '../../site/app/letters.js';
import { spells } from './sounds.js';

const folder = new URL('../../site/units/', import.meta.url);
const read = (name) => JSON.parse(readFileSync(new URL(name, folder), 'utf8'));
const content = read('vowels.json');
const table = read('letters.json');
const units = readdirSync(folder).filter((name) => /^\d/.test(name)).map(read);
const spelling = nspell(dictionary);
const { vowels: list, phrases, mistakes, names } = content;

const VOWEL = /^([aeiouyøœəɛɔ]|[ɛɑɔœ]\u0303)$/u;
const sounds = (id) => soundsIn((phrases[id] ?? mistakes[id]).ipa);
const own = ({ sounds: mine }) => mine.flatMap(soundsIn);
const has = (vowel, id) => sounds(id).some((sound) => own(vowel).includes(sound));

/** Where two words begin to differ, and what is left of each from there until they are the same again. */
function difference(one, other) {
  const [a, b] = [sounds(one), sounds(other)];
  let start = 0;
  while (start < a.length && a[start] === b[start]) start += 1;
  let end = 0;
  while (end < Math.min(a.length, b.length) - start && a.at(-1 - end) === b.at(-1 - end)) end += 1;
  return [a.slice(start, a.length - end), b.slice(start, b.length - end)];
}

const textsOf = ({ from, how, remind, trap }) => [from.like, ...Object.values(how), remind, trap.title, ...trap.text];

test('every vowel sound of the course belongs to exactly one training', () => {
  const trained = list.flatMap(own);
  assert.equal(new Set(trained).size, trained.length, 'no sound is trained twice');
  const used = new Set(units.flatMap((unit) => Object.values({ ...unit.phrases, ...unit.lines }).flatMap(({ ipa }) => soundsIn(ipa))).filter((sound) => VOWEL.test(sound)));
  assert.deepEqual([...used].filter((sound) => !trained.includes(sound)), []);
  assert.ok(used.size > 12, 'the search for vowels works');
});

test('every word is spelled correctly, and every silent letter is marked', () => {
  const french = [...Object.values(phrases).map(({ fr }) => fr), ...list.flatMap(textsOf).flatMap((text) => pieces(text).map((piece) => piece.french).filter(Boolean))];
  const known = names.map((name) => name.toLowerCase());
  const words = new Set(french.flatMap((text) => plain(text).toLowerCase().split(/[^\p{L}]+/u)).filter((word) => word.length > 1 && !known.includes(word)));
  assert.ok(words.size > 80, 'the search for French words works');
  assert.deepEqual([...words].filter((word) => !spelling.correct(word)), []);
  for (const [id, { fr, ipa }] of Object.entries(phrases)) {
    const ink = segments(fr).filter((piece) => !piece.silent).map((piece) => piece.text).join('').toLowerCase().replace(/[^\p{L}]+/gu, ' ').trim();
    assert.ok(spells(ink, ipa.normalize('NFD')), `${id}: "${ink}" does not sound like [${ipa}]`);
    assert.equal(join(fr, ipa)?.flatMap((group) => group.sounds ?? []).join(''), ipa.normalize('NFD'), `${id}: the letters of "${fr}" are joined to its sounds`);
  }
  // A word in an explanation is marked in the same way as in the list of words.
  const marked = new Map(Object.values(phrases).map(({ fr }) => [plain(fr).toLowerCase().replace(/ [!?.]$|\.$/, ''), fr.toLowerCase().replace(/ [!?.]$|\.$/, '')]));
  for (const text of french) assert.equal(text.toLowerCase(), (marked.get(plain(text).toLowerCase()) ?? text).toLowerCase(), text);
});

for (const vowel of list) {
  describe(`the training of ${vowel.id}`, () => {
    test('begins with a sound of the phonics table, and says how else it is written', () => {
      const letters = table[vowel.sound];
      assert.ok(letters.like, vowel.sound);
      assert.ok(own(vowel).includes(letters.ipa.normalize('NFD')), `[${letters.ipa}]`);
      assert.ok(has(vowel, vowel.example), vowel.example);
      for (const other of vowel.also) assert.ok(other && other !== letters.write);
    });

    test('has a drawing for the sound that the learner knows, and one for the new sound', () => {
      const { from, mouth } = vowel;
      assert.ok(from.like);
      for (const numbers of [from.mouth, mouth]) {
        for (const name of ['open', 'round', 'front', 'high']) assert.ok(numbers[name] >= 0 && numbers[name] <= 1, name);
        assert.ok([undefined, 1].includes(numbers.nose));
      }
      assert.notDeepEqual(from.mouth, mouth, 'something moves');
      assert.equal(Boolean(mouth.nose), own(vowel).every((sound) => sound.length > 1), 'only a nasal vowel goes through the nose');
    });

    test('warns of a mistake that changes only this vowel', () => {
      const { right, wrong } = vowel.trap;
      const [mine, other] = difference(right, wrong);
      assert.ok(mine.length === 1 || !mine.length, `${right} and ${wrong}: ${mine}`); // nothing is taken away where a sound is added: "ay" and then "ee"
      assert.ok(other.length === 1 || (other.length === 2 && VOWEL.test(other[0])), `${right} and ${wrong}: ${other}`);
      assert.ok(has(vowel, right));
      if (mine.length) assert.ok(own(vowel).includes(mine[0]) && !own(vowel).includes(other[0]), `${mine} and ${other}`);
    });

    test('lets the learner tell apart words that differ in this vowel only', () => {
      assert.equal(vowel.pairs.length, 3);
      for (const [right, other] of vowel.pairs) {
        const [mine, its] = difference(right, other);
        assert.ok(mine.length === 1 && its.length === 1, `${right} and ${other} differ in one sound`);
        assert.ok(own(vowel).includes(mine[0]) && !own(vowel).includes(its[0]) && VOWEL.test(its[0]), `${right} and ${other}: ${mine} and ${its}`);
        assert.notEqual(phrases[right].fr, phrases[other].fr);
      }
    });

    test('goes from a short word to a whole phrase, each with this vowel', () => {
      assert.equal(vowel.say.length, 4);
      for (const id of vowel.say) assert.ok(has(vowel, id), id);
      const lengths = vowel.say.map((id) => sounds(id).length);
      assert.ok(lengths.every((length, i) => !i || length >= lengths[i - 1]) && lengths.at(-1) > lengths[0] + 2, `each is at least as long as the one before: ${lengths}`);
    });

    test('has short explanations', () => {
      for (const text of textsOf(vowel)) assert.ok(plain(text).length <= 170, `too long (${text.length}): ${text}`);
      assert.ok(plain(vowel.remind).length <= 80, vowel.remind);
      assert.ok(Object.keys(vowel.how).length >= 4 && vowel.how.Start && vowel.how.Test);
    });
  });
}

test('each vowel has its training in one unit, which uses it', () => {
  const chosen = units.filter((unit) => unit.vowel);
  assert.deepEqual(chosen.map((unit) => unit.vowel).sort(), list.map(({ id }) => id).sort());
  for (const { id, vowel, phrases: taught } of chosen) {
    const one = list.find((other) => other.id === vowel);
    assert.ok(Object.values(taught).some(({ ipa }) => soundsIn(ipa).some((sound) => own(one).includes(sound))), `${id}: ${vowel}`);
  }
});

test('the page says where the facts come from', () => {
  assert.ok(content.sources.length >= 5);
  for (const source of content.sources) {
    assert.ok(source.for && source.name, JSON.stringify(source));
    assert.equal(new URL(source.url).protocol, 'https:');
  }
});

test('everything is used, and everything used is there', () => {
  const used = new Set(list.flatMap((vowel) => [vowel.example, vowel.trap.right, vowel.trap.wrong, ...vowel.pairs.flat(), ...vowel.say]));
  assert.deepEqual([...used].sort(), Object.keys({ ...phrases, ...mistakes }).sort());
  for (const [id, { en }] of Object.entries(phrases)) assert.ok(en, id);
  for (const [id, { like }] of Object.entries(mistakes)) assert.match(like, /^“.+”/, id);
});

test('a phrase that is also in the course is written, pronounced and translated in the same way', () => {
  const course = new Map(units.flatMap((unit) => Object.entries(unit.phrases)));
  const shared = Object.keys(phrases).filter((id) => course.has(id));
  assert.ok(shared.length > 20);
  for (const id of shared) for (const what of ['fr', 'ipa', 'en']) assert.equal(phrases[id][what], course.get(id)[what], `${id}: ${what}`);
});
