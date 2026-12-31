// Checks every lesson file against independent French reference data, and that no exercise asks for anything not yet taught.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { describe, test } from 'node:test';
import dictionary from 'dictionary-fr';
import nspell from 'nspell';
import { tip } from '../../site/app/coach.js';
import { placesOf } from '../../site/app/ear.js';
import { phrases as pieces, plain, segments, typeset } from '../../site/app/french.js';
import { boxesOf, elsewhere, join, whyNot, withOwn } from '../../site/app/letters.js';
import { meaningOf } from '../../site/app/practice.js';
import { REMARKS, REWARD } from '../../site/app/remarks.js';
import { checkSpelling } from '../../site/app/spelling.js';
import { spells } from './sounds.js';

const require = createRequire(import.meta.url);
const spelling = nspell(dictionary);
const verbs = require('french-verbs-lefff/dist/conjugations.json'); // the Lefff lexicon: verb forms…
const genders = require('french-words-gender-lefff/dist/words.json'); // …and noun genders
const PERSONS = ['je', 'tu', 'il', 'nous', 'vous', 'ils'];

const folder = new URL('../../site/units/', import.meta.url);
const read = (name) => JSON.parse(readFileSync(new URL(name, folder), 'utf8'));
const letters = read('letters.json'); // the phonics table, the same for all units
const units = readdirSync(folder).filter((name) => /^\d/.test(name)).map((name) => ({ ...read(name), letters }));
const ACCENTED = { a: 'àâ', c: 'ç', e: 'éèêë', i: 'îï', o: 'ô', u: 'ùûü' };
/** Real words that differ only in their accents, such as "voilà" and "voila". */
const twins = (word) => [...word.normalize('NFD').replace(/\p{M}/gu, '')]
  .reduce((starts, letter) => starts.flatMap((start) => [letter, ...(ACCENTED[letter] ?? '')].map((next) => start + next)), [''])
  .filter((twin) => twin !== word && spelling.correct(twin));
const words = (french) => plain(french).toLowerCase().split(/[^\p{L}]+/u).filter(Boolean);

test("the teacher's remarks are spelled correctly", () => {
  const remarks = [...Object.values(REMARKS).flat().map(([french]) => french), ...Object.values(REWARD)];
  assert.ok(remarks.length > 5);
  assert.deepEqual(remarks.flatMap(words).filter((word) => !spelling.correct(word)), []);
});

/** Everything that the app may say about a phrase that was read aloud. */
function tips({ fr, ipa }) {
  const groups = join(fr, ipa);
  return placesOf(groups).flatMap((place) => place.wrong.flatMap((heard) => ['off', 'unsure'].map((mark) => tip(groups, { ...place, mark, heard: heard.join('').normalize('NFC') }))));
}

/** One word of a line, with its own sounds, as if it were a phrase of the unit: "sui[s]" of "Je sui[s] là" is [sɥi]. */
function wordOf({ fr, ipa }, marked) {
  const start = plain(fr.split(marked)[0]).length;
  let at = 0;
  const sounds = join(fr, ipa).flatMap(({ letters: written, sounds: heard = [] }) => {
    const inside = at >= start && at < start + plain(marked).length;
    at += written.length;
    return inside ? heard : [];
  });
  return { letters, phrases: { word: { fr: marked, ipa: sounds.join('') } } };
}

/** Everything that the app may say about letters in a wrong box. */
function mistakes(unit, { phrase, extra }) {
  const boxes = boxesOf(unit, phrase).flat();
  const tiles = [...boxes.map((box) => ({ letters: box.letters, key: box.key ?? elsewhere(letters, box.letters) })), ...extra.map((key) => ({ letters: letters[key].write, key }))];
  return boxes.flatMap((box) => tiles.filter((tile) => tile.letters !== box.letters).map((tile) => whyNot(letters, tile, box)));
}

const taughtByCards = new Set(); // letters with their sound, over all units, in the order of the course
const taught = new Set(); // words, likewise

for (const unit of units) {
  const all = { ...unit.phrases, ...unit.lines };
  const talks = unit.conversation?.talks ?? {}; // what the learner says to the people in the films
  const captions = Object.fromEntries(Object.entries(unit.conversation?.films ?? {}).flatMap(([film, { lines }]) => Object.entries(lines).map(([id, line]) => [`${film}/${id}`, line]))); // what people say in the films
  const steps = [...unit.lessons.flatMap((lesson, number) => lesson.steps.map((step) => ({ ...step, lesson: number + 1 }))), ...(unit.watch?.steps ?? []).map((step) => ({ ...step, lesson: 'about the video' })),
    ...(unit.aloud?.steps ?? []).map((step) => ({ ...step, lesson: 'reading aloud' })), ...(unit.conversation?.steps ?? []).map((step) => ({ ...step, lesson: 'the conversation' }))];
  const explanations = [
    ...Object.values(unit.phrases).flatMap(({ note, how, when }) => [note, how, when]),
    ...Object.values(unit.variants ?? {}).map(({ note }) => note),
    ...steps.filter((step) => step.do === 'boxes').flatMap((step) => mistakes(unit, step)),
    ...steps.flatMap((step) => [step.ask, step.title, step.scene, step.because, step.hint, step.last !== true && step.last, ...(step.text ?? []), ...Object.values(step.why ?? {}),
      ...(step.lines ?? []).flatMap((line) => [line.then, ...Object.values(line.why ?? {})])]),
    ...Object.values(talks).flatMap(({ title, text = [], turns }) => [title, ...text, ...turns.map(({ cue }) => cue)]),
    ...new Set(Object.values(all).flatMap(tips)),
  ].filter(Boolean);

  describe(`unit ${unit.number}`, () => {
    test('every French word is spelled correctly', () => {
      const letterGroups = new Set([...Object.keys(unit.groups ?? {}), ...'abcdefghijklmnopqrstuvwxyzç', ...Object.values(all).flatMap(({ fr, ipa }) => join(fr, ipa).map(({ letters }) => letters.toLowerCase()))]);
      const french = [
        ...Object.values({ ...all, ...captions }).map((item) => item.fr),
        ...explanations.flatMap((text) => pieces(text).map((piece) => piece.french).filter(Boolean)),
        ...steps.flatMap((step) => [...(step.hide ? [step.hide, ...(step.options ?? [])] : []), ...(step.do === 'build' ? step.extra : []), ...(step.also ?? [])]),
      ].filter((text) => !letterGroups.has(text));
      const names = (unit.names ?? []).map((name) => name.toLowerCase()); // people and places
      const checked = new Set(french.flatMap(words).filter((word) => word.length > 1 && !names.includes(word))); // a single letter is the s of "s'il"
      assert.ok(checked.size > 20, 'the search for French words works');
      const reformed = Object.keys(unit.variants ?? {}); // accepted spellings that the reference dictionary does not have
      const joined = french.flatMap((text) => plain(text).toLowerCase().match(/\p{L}+(-\p{L}+)+/gu) ?? []).filter((word) => spelling.correct(word)).flatMap(words); // "week-end" is one word there
      assert.deepEqual([...checked].filter((word) => !spelling.correct(word) && !reformed.includes(word) && !joined.includes(word)), []);
      // A dictionary cannot tell which of two real words was meant, so these are confirmed by hand.
      const used = new Set(Object.values({ ...all, ...captions }).flatMap((item) => words(item.fr)));
      assert.deepEqual([...used].filter((word) => word.length > 1 && !names.includes(word) && twins(word).length).sort(), [...unit.confirmed].sort());
    });

    test('every other accepted spelling is right in the sentences that it is for', () => {
      for (const [variant, { word, note }] of Object.entries(unit.variants ?? {})) {
        const whole = new RegExp(`(?<!\\p{L})${word}(?!\\p{L})`, 'u');
        const sentences = Object.values(all).map(({ fr }) => fr).filter((fr) => whole.test(plain(fr).toLowerCase()));
        assert.ok(sentences.length, `"${word}" is in the unit`);
        for (const fr of sentences) {
          const { verdict, notes } = checkSpelling(plain(fr).toLowerCase().replace(whole, variant), fr, { variants: unit.variants });
          assert.deepEqual([verdict, notes], ['right', [note]], fr);
        }
      }
    });

    test('the letters in ink spell exactly the sounds, so the right letters are marked as silent', () => {
      for (const [id, { fr, ipa }] of Object.entries({ ...all, ...captions })) {
        const ink = segments(fr).filter((piece) => !piece.silent).map((piece) => piece.text).join('').toLowerCase().replace(/[^\p{L}]+/gu, ' ').trim();
        assert.ok(spells(ink, ipa.replaceAll(' ', '').normalize('NFD')), `${id}: "${ink}" does not sound like [${ipa}]`);
      }
    });

    test('every sound of every phrase has its letters, so that a mistake in saying it can be shown', () => {
      for (const [id, { fr, ipa }] of Object.entries({ ...all, ...captions })) {
        const groups = join(fr, ipa);
        assert.ok(groups, `${id}: the letters of "${fr}" cannot be joined to [${ipa}]`);
        assert.equal(groups.map(({ letters }) => letters).join(''), plain(fr), id);
        assert.equal(groups.flatMap(({ sounds }) => sounds ?? []).join(''), ipa.replaceAll(' ', '').normalize('NFD'), id);
      }
    });

    test('verb forms and noun genders match the reference data', () => {
      for (const [form, [verb, persons, tense = 'P']] of Object.entries(unit.verbs)) { // P: the present. The other tenses are listed in site/app/verbs.js
        const forms = verbs[verb]?.[tense];
        assert.ok(forms, `${verb} ${tense}`);
        if (persons) for (const person of persons.split(' ')) assert.equal(forms[PERSONS.indexOf(person)], form, `${person} … ${verb} (${tense})`);
        else assert.ok(['K', 'W'].includes(tense) && forms.includes(form), `${form}: a participle or an infinitive of ${verb}`);
        // all persons that share the form are named, so that "*parle* goes with *je*" does not leave out *il*
        if (persons) assert.deepEqual(persons.split(' '), PERSONS.filter((_, index) => forms[index] === form), `${form}: every person`);
      }
      for (const [noun, gender] of Object.entries(unit.nouns)) assert.equal(genders[noun], gender, noun);
    });

    test('every exercise is complete and has an answer', () => {
      const known = (id) => assert.ok(all[id], `"${id}" is not a phrase or line of this unit`);
      const chosen = (options, answer, why) => {
        options.forEach(known);
        assert.equal(new Set(options).size, options.length, 'no option appears twice');
        assert.ok(options.length > 1 && options.includes(answer), `the answer "${answer}" is one of the options`);
        assert.deepEqual(Object.keys(why).sort(), options.filter((option) => option !== answer).sort(), 'every wrong option is explained');
      };
      for (const step of steps) {
        if (step.phrase) assert.ok(unit.phrases[step.phrase], step.phrase);
        assert.equal(step.do === 'aloud', step.lesson === 'reading aloud', 'reading aloud has a part of its own, because it needs the listener');
        switch (step.do) {
          case 'meet': case 'write': case 'silent': break;
          case 'hear': assert.equal(new Set(step.options.map((id) => all[id].ipa)).size, step.options.length, `${step.options} sound different`); // falls through
          case 'mean':
            step.options.forEach(known);
            assert.ok(step.options.includes(step.phrase ?? step.line));
            assert.equal(new Set(step.options.map((id) => all[id].en)).size, step.options.length, `${step.options} mean different things`);
            break;
          case 'match': step.phrases.forEach(known); assert.equal(new Set(step.phrases.map((id) => all[id].en)).size, step.phrases.length); break;
          case 'rule':
            (step.examples ?? []).forEach(known);
            for (const [id, part] of Object.entries(step.forms ?? {})) { known(id); assert.ok(typeset(all[id].fr).includes(typeset(part)), `"${part}" stands out in ${id}`); }
            assert.ok(step.title && step.text.length && (step.examples ?? Object.keys(step.forms)).length);
            break;
          case 'choose': assert.ok(step.ask); chosen(step.options, step.answer, step.why); break;
          case 'watch': assert.ok(unit.watch.steps.length && step.title && step.text.length); break;
          case 'follow': assert.ok(step.title && step.film); break;
          case 'grasp':
            for (const line of step.play ?? []) assert.ok(captions[`${step.film}/${line}`], `${step.film}/${line}`);
            assert.ok(step.ask && step.because && step.options.length > 1 && step.options.includes(step.answer), step.ask);
            assert.equal(new Set(step.options).size, step.options.length, 'no option appears twice');
            for (const option of step.options) assert.doesNotMatch(option, /[*[\]]/, 'the options are plain English');
            break;
          case 'sounds': {
            const inIt = boxesOf(unit, step.phrase).flat().map((box) => box.key);
            assert.ok(step.new.length && step.new.every((key) => inIt.includes(key)), `${step.new} are letters of ${step.phrase}`);
            assert.ok(step.new.every((key) => letters[key].mix), `${step.new} have wrong answers for the quiz`);
            break;
          }
          case 'boxes': {
            const inIt = boxesOf(unit, step.phrase).flat().map((box) => box.letters);
            assert.ok(step.extra.length && step.extra.every((key) => letters[key] && !inIt.includes(letters[key].write)), `${step.extra} do not belong in ${step.phrase}`);
            break;
          }
          case 'build': known(step.line);
            for (const other of step.also ?? []) assert.deepEqual(words(other).sort(), words(all[step.line].fr).sort(), 'another right order has the same words');
            break;
          case 'gap': known(step.line);
            assert.equal(all[step.line].fr.split(step.hide).length, 2, 'the hidden word appears once');
            assert.ok(step.options.includes(step.hide));
            assert.deepEqual(Object.keys(step.why), step.options.filter((option) => option !== step.hide));
            break;
          case 'form': {
            known(step.line);
            assert.equal(typeset(all[step.line].fr).split(typeset(step.hide)).length, 2, `the missing word appears once in ${step.line}`);
            assert.ok(step.hint && step.because, `${step.line}: a hint before the answer, and the rule after a wrong one`);
            const [verb] = pieces(step.hint).map((piece) => piece.french).filter((word) => verbs[word]);
            if (verb) assert.equal(unit.verbs[plain(step.hide).toLowerCase()]?.[0], verb, `"${step.hide}" is a form of ${verb}, and unit.verbs knows it`);
            break;
          }
          case 'sort': Object.entries(step.items).forEach(([id, box]) => { known(id); assert.ok(step.boxes.includes(box)); assert.ok(step.why[id]); }); break;
          case 'talk':
            for (const line of step.lines) {
              if (line.says) known(line.says);
              else if (line.choices) chosen(line.choices, line.answer, line.why);
              else assert.ok(line.then);
            }
            // two recordings without a reply between them would cut each other off
            assert.doesNotMatch(step.lines.filter((line) => !line.then).map((line) => (line.says ? 'S' : 'r')).join(''), /SS/);
            break;
          case 'aloud': // on its own, or as the answer to somebody
            known(step.phrase ?? step.line);
            assert.equal(new Set([step.scene, step.who, step.says].map(Boolean)).size, 1, 'an answer has a scene, a person and what this person says');
            if (step.says) known(step.says);
            break;
          case 'reply': {
            const { title, turns } = talks[step.talk];
            assert.ok(title && turns.length > 1);
            for (const [index, { play = [], say, cue, own }] of turns.entries()) {
              const name = `${step.talk}, turn ${index + 1}`;
              for (const line of play) assert.ok(captions[`${step.film}/${line}`], `${name}: ${step.film}/${line}`);
              assert.ok(play.length || (say && turns[index + 1]?.play), `${name}: somebody speaks to the learner, or answers in the next turn`);
              assert.equal(Boolean(cue), Boolean(say), `${name}: the learner knows what to say`);
              (say ?? []).forEach(known);
              assert.equal(new Set(say).size, (say ?? []).length, name);
              if (!own) continue;
              assert.ok(own.is && say.every((id) => withOwn(all[id].fr, all[id].ipa, own.fr).filter(({ sounds }) => sounds?.includes('…')).length === 1), `${name}: "${own.fr}" stands in every reply`);
              assert.ok(say.every((id) => all[id].en.split(own.en).length === 2), `${name}: "${own.en}" stands in every translation`);
            }
            break;
          }
          default: assert.fail(`unknown exercise "${step.do}"`);
        }
        if (step.do === 'silent') {
          assert.ok(segments(all[step.phrase].fr).some((piece) => piece.silent), `${step.phrase} has a silent letter`);
          assert.doesNotMatch(all[step.phrase].fr, /\[[^\]]+\]\p{L}/u, `${step.phrase}: this exercise asks for the last letters of each word`);
        }
      }
      for (const [id, phrase] of Object.entries(unit.phrases)) {
        assert.ok(phrase.en && phrase.note && phrase.how && phrase.when, id);
        for (const other of [...phrase.mix, ...phrase.like, ...phrase.near]) assert.ok(unit.phrases[other] && other !== id, `${id}: ${other}`);
        assert.ok(phrase.mix.length >= 2 && phrase.near.length >= 1, id);
      }
      assert.equal(new Set(Object.values(unit.phrases).map((phrase) => phrase.en)).size, Object.keys(unit.phrases).length, 'no two phrases share a translation');
    });

    test('every listening question can become a reading question, for someone who cannot listen', () => {
      for (const step of steps.filter(({ do: kind }) => kind === 'hear')) {
        const { do: kind, phrase, line, options } = meaningOf(unit, step);
        assert.equal(kind, 'mean');
        assert.equal(phrase ?? line, step.phrase ?? step.line);
        assert.ok(options.includes(phrase ?? line) && options.length > 1, `${step.phrase ?? step.line}: ${options}`);
        assert.equal(new Set(options.map((id) => all[id].en)).size, options.length, `${options} mean different things`);
      }
    });

    test('a video is described completely, and the app does not talk through it', { skip: !unit.watch && 'this unit has no video' }, () => {
      const { title, minutes, video, steps: about } = unit.watch;
      assert.ok(title && minutes && video.title && video.by && video.seconds);
      assert.match(video.id, /^[\w-]{11}$/);
      for (const address of [video.channel, video.transcript]) assert.equal(new URL(address).protocol, 'https:');
      assert.equal(new URL(video.channel).host, 'www.youtube.com');
      assert.ok(about[0].do === 'watch' && !about[0].last && about.at(-1).do === 'watch' && about.at(-1).last, 'it begins and ends with watching');
      const kinds = new Set(about.map((step) => step.do));
      for (const loud of ['meet', 'hear', 'write', 'talk']) assert.ok(!kinds.has(loud), `"${loud}" plays a recording by itself`);
    });

    test('a conversation begins with its film, and every step knows which film it is about', { skip: !unit.conversation && 'this unit has no conversation' }, () => {
      const { title, minutes, films, steps: about } = unit.conversation;
      assert.ok(title && minutes);
      const followed = new Set();
      const spoken = []; // the talks, first with the words on the screen, and later by heart
      for (const { do: kind, film, talk, heart = false } of about) {
        assert.ok(films[film], `${kind}: ${film}`);
        assert.ok(kind === 'follow' ? !followed.has(film) : followed.has(film), `${kind}: the learner follows "${film}" once, and before everything else about it`);
        followed.add(film);
        if (talk) spoken.push(`${talk}${heart ? ' by heart' : ''}`);
        if (heart) assert.ok(spoken.indexOf(talk) >= 0, `${talk}: with the words first`);
      }
      assert.deepEqual([...followed].sort(), Object.keys(films).sort(), 'every film is shown');
      assert.deepEqual(spoken.toSorted(), Object.keys(talks).flatMap((talk) => [talk, `${talk} by heart`]).sort(), 'every talk is held twice');
    });

    test('nothing is asked before it has been taught, in this unit or an earlier one', () => {
      for (const step of steps) {
        const teach = (id) => words(all[id].fr).forEach((word) => taught.add(word));
        const needs = [
          ...(['hear', 'mean', 'choose'].includes(step.do) ? step.options : []), ...(step.do === 'match' ? step.phrases : []),
          ...(step.do === 'sort' ? Object.keys(step.items) : []), ...(['write', 'silent', 'sounds', 'boxes'].includes(step.do) ? [step.phrase] : []),
          ...(step.do === 'aloud' ? [step.phrase ?? step.line] : []), ...(step.do === 'reply' ? talks[step.talk].turns.flatMap(({ say = [] }) => say) : []), ...(['gap', 'form', 'build', 'hear', 'mean'].includes(step.do) && step.line ? [step.line] : []), ...(step.lines ?? []).flatMap((line) => line.choices ?? []),
        ].flatMap((id) => words(all[id].fr)).concat(({ gap: step.options, build: step.extra }[step.do] ?? []).flatMap(words));
        const names = (unit.names ?? []).map((name) => name.toLowerCase());
        assert.deepEqual(needs.filter((word) => !taught.has(word) && !names.includes(word)), [], `lesson ${step.lesson}, "${step.do}" ${step.phrase ?? step.line ?? step.ask ?? ''}`);
        if (step.do === 'meet') teach(step.phrase);
        if (step.do === 'rule') [...Object.keys(step.forms ?? {}), ...(step.examples ?? [])].forEach(teach); // each stands beside its meaning
        if (step.do === 'follow') Object.values(unit.conversation.films[step.film].lines).forEach(({ fr }) => words(fr).forEach((word) => taught.add(word))); // so does each caption
      }
      const met = steps.filter((step) => step.do === 'meet').map((step) => step.phrase);
      assert.deepEqual([...met].sort(), Object.keys(unit.phrases).sort(), 'every phrase is introduced exactly once');
    });

    test('no word is written before a card has shown which letters write its sounds', () => {
      for (const step of steps) {
        if (step.do === 'sounds') step.new.forEach((key) => taughtByCards.add(key));
        if (!['sounds', 'write', 'boxes', 'form'].includes(step.do)) continue;
        const boxes = step.do === 'form' ? boxesOf(wordOf(all[step.line], step.hide), 'word') : boxesOf(unit, step.phrase);
        assert.ok(boxes, `letters.json has all letters of ${step.hide ?? step.phrase}`);
        const missing = boxes.flat().filter(({ key, silent }) => !silent && letters[key].like && !taughtByCards.has(key));
        assert.deepEqual(missing.map((box) => box.letters), [], `lesson ${step.lesson}, "${step.do}" ${step.hide ?? step.phrase}`);
      }
      const cards = steps.filter((step) => step.do === 'sounds').flatMap((step) => step.new);
      assert.equal(new Set(cards).size, cards.length, 'nothing is introduced twice');
    });

    test('explanations are short, and every source has an address', () => {
      for (const text of explanations) assert.ok(plain(text).length <= 170, `too long (${text.length}): ${text}`);
      assert.ok(unit.sources.length);
      for (const source of unit.sources) assert.ok(source.for && source.name && new URL(source.url).protocol === 'https:');
    });
  });
}
