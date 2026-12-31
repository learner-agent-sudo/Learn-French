import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { beforeEach, test } from 'node:test';
import { phrasesIn, typeset } from '../../site/app/french.js';
import { boxesOf } from '../../site/app/letters.js';
import { phonicsQuiz, strength, unitCheck } from '../../site/app/practice.js';
import { advance, begin, carry, current, isReturning, passed, score } from '../../site/app/session.js';

const read = (name) => JSON.parse(readFileSync(new URL(`../../site/units/${name}.json`, import.meta.url), 'utf8'));
const unit = { ...read('01-bonjour'), letters: read('letters') };

/** A repeatable stand-in for Math.random. */
function dice(seed) {
  return () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
}

test('typeset uses French punctuation', () => {
  assert.equal(typeset("S'il te plaît !"), 'S’il te plaît\u00a0!');
});

test('a line knows which phrases it practises', () => {
  assert.deepEqual(phrasesIn(unit, 'salut'), ['salut']);
  assert.deepEqual(phrasesIn(unit, 'au-revoir-madame'), ['au-revoir', 'madame']);
  assert.deepEqual(phrasesIn(unit, 'bien-et-vous'), ['merci', 'ca-va', 'ca-va-bien', 'et-vous']);
  assert.deepEqual(phrasesIn(unit, 'un-cafe'), []);
  assert.deepEqual(phrasesIn({ phrases: { non: { fr: 'Non.' } }, lines: { ninety: { fr: 'Nonante.' } } }, 'ninety'), [], 'only whole words count');
});

test('a wrong answer comes back at the end, and the lesson ends when nothing is left', () => {
  let session = begin('x/1', [{ do: 'meet' }, { do: 'write', phrase: 'a' }, { do: 'hear', phrase: 'b' }]);
  session = advance(session, true);
  assert.equal(current(session).phrase, 'a');
  assert.equal(isReturning(session), false);
  session = advance(session, false);
  assert.equal(passed(session), 1);
  assert.equal(current(session).phrase, 'b');
  session = advance(session, true);
  assert.equal(current(session).phrase, 'a');
  assert.equal(isReturning(session), true);
  session = advance(session, true);
  assert.equal(current(session), undefined);
  assert.equal(passed(session), 3);
  assert.deepEqual(score(session), { first: 1, exercises: 2 }, 'only exercises right at the first try count');
  assert.deepEqual(score(session, (step) => step.do !== 'write'), { first: 1, exercises: 1 }, 'and only those that were marked at all');
});

test('an answer that needed a hint is done, but not right first time', () => {
  const session = advance(begin('x/1', [{ do: 'write', phrase: 'a' }]), true, true);
  assert.equal(current(session), undefined);
  assert.deepEqual(score(session), { first: 0, exercises: 1 });
});

test('an exercise comes back at most twice', () => {
  let session = begin('x/1', [{ do: 'write', phrase: 'a' }]);
  for (const left of [1, 1, 0]) {
    session = advance(session, false);
    assert.equal(session.queue.length, left);
  }
});

test('a session is carried over to a changed lesson: done stays done, new steps come next, wrong ones after them', () => {
  const [a, b, c, d, e] = ['a', 'b', 'c', 'd', 'e'].map((phrase) => ({ do: 'write', phrase }));
  let session = begin('x/1', [a, b, c, a, d]); // the same step can come twice
  for (const right of [true, false, true]) session = advance(session, right);
  assert.deepEqual(session.queue, [3, 4, 1]);

  const more = carry(session, [e, a, b, c, a, d]);
  assert.deepEqual(more.queue.map((index) => more.steps[index].phrase), ['e', 'a', 'd', 'b']);
  assert.deepEqual(more.tries, [0, 1, 1, 1, 0, 0]);
  assert.equal(passed(more), 2);
  assert.equal(more.first, 2);

  const fewer = carry(session, [b, d]);
  assert.deepEqual(fewer.queue.map((index) => fewer.steps[index].phrase), ['d', 'b']);
  assert.deepEqual(score(fewer), { first: 0, exercises: 2 }, 'answers to steps that are gone do not count');
  assert.deepEqual(carry(session, session.steps), session, 'the same lesson changes nothing');
});

test('a session survives being saved as text', () => {
  const session = advance(begin('x/1', [{ do: 'write', phrase: 'a' }, { do: 'hear', phrase: 'b' }]), false);
  assert.deepEqual(JSON.parse(JSON.stringify(session)), session);
});

test('strength looks at the latest answers only', () => {
  const log = [0, 0, 0, 1, 1, 1, 1, 1].map((right, when) => [when, 'u/a', 'write', right]);
  assert.equal(strength(log, 'u/a'), 1);
  assert.equal(strength(log.slice(0, 4), 'u/a'), 0.25);
  assert.equal(strength(log, 'u/b'), 0.4);
});

test('the unit check is mixed, valid and different each time', () => {
  const seen = new Set();
  const dictated = new Set();
  for (let seed = 1; seed <= 200; seed++) {
    const steps = unitCheck(unit, [], dice(seed));
    assert.equal(steps.length, 12);
    const isGrammar = (step) => ['gap', 'form', 'build', 'sort'].includes(step.do);
    const grammar = steps.filter(isGrammar);
    assert.deepEqual(steps.map(isGrammar), steps.map((_, index) => index % 3 === 2), 'every third question is about grammar');
    assert.equal(new Set(grammar.map((step) => step.line ?? Object.keys(step.items).join())).size, 4, 'no sentence twice');
    const inLessons = unit.lessons.flatMap((lesson) => lesson.steps);
    assert.ok(grammar.every((step) => inLessons.includes(step)), 'they are the exercises of the lessons');
    const about = steps.filter((step) => !isGrammar(step));
    const phrases = about.map((step) => step.phrase ?? step.answer);
    assert.equal(new Set(phrases).size, 8, 'no phrase twice');
    const kinds = Object.groupBy(about, (step) => step.do);
    assert.ok(Object.keys(kinds).length >= 5, 'nearly every kind of exercise');
    for (const kind of Object.values(kinds)) assert.ok(kind.length <= 3, 'spread evenly');
    for (const step of about) {
      if (step.do === 'write') dictated.add(step.phrase);
      if (step.do === 'boxes') {
        const inside = boxesOf(unit, step.phrase).flat().map((box) => box.letters);
        assert.equal(new Set(step.extra.map((key) => unit.letters[key].write)).size, 2, `two more letters for ${step.phrase}`);
        assert.ok(!step.extra.some((key) => inside.includes(unit.letters[key].write)), `${step.extra} do not belong in ${step.phrase}`);
      }
      if (!step.options) continue;
      const answer = step.answer ?? step.phrase;
      assert.equal(new Set(step.options).size, 3);
      assert.ok(step.options.includes(answer));
      for (const wrong of step.options.filter((option) => option !== answer)) {
        if (step.do === 'mean') assert.ok(!unit.phrases[answer].like.includes(wrong), `${wrong} is too close in meaning to ${answer}`);
        if (step.do === 'choose') assert.ok(step.why[wrong] && unit.phrases[answer].mix.includes(wrong));
      }
    }
    seen.add(JSON.stringify(steps));
  }
  assert.equal(seen.size, 200);
  assert.deepEqual(Object.keys(unit.phrases).filter((id) => !dictated.has(id)), ['au-revoir', 'monsieur', 'oui', 'comment-allez-vous'], 'only what the phonics cards have taught is dictated');
});

test('the unit check puts the weakest phrases first', () => {
  const log = Object.keys(unit.phrases).filter((id) => !['et-vous', 'pardon'].includes(id)).map((id) => [0, `${unit.id}/${id}`, 'write', 1]);
  log.push([1, `${unit.id}/salut`, 'write', 0]);
  for (let seed = 1; seed <= 50; seed++) {
    const phrases = unitCheck(unit, log, dice(seed)).map((step) => step.phrase ?? step.answer);
    for (const weak of ['et-vous', 'pardon', 'salut']) assert.ok(phrases.includes(weak), weak);
  }
});

test('the unit check puts the weakest grammar first', () => {
  const lines = unit.lessons.flatMap((lesson) => lesson.steps).filter((step) => ['gap', 'build'].includes(step.do)).map((step) => step.line);
  const log = lines.map((line) => [0, `${unit.id}/${line}`, 'gap', 1]).concat(Object.keys(unit.phrases).map((id) => [0, `${unit.id}/${id}`, 'write', 1]), [[1, `${unit.id}/non-merci`, 'build', 0]]);
  for (let seed = 1; seed <= 50; seed++) assert.ok(unitCheck(unit, log, dice(seed)).some((step) => step.line === 'non-merci'));
});

test('only words with a silent letter at their end are asked for their last letters', () => {
  const phrase = (fr, ipa) => ({ fr, en: fr, ipa, near: ['non'], like: [], mix: [], when: '' });
  const phrases = { huit: phrase('[H]uit', 'ɥit'), grand: phrase('Peti[t]', 'pəti'), non: phrase('Non', 'nɔ̃') };
  const asked = new Set();
  for (let seed = 1; seed <= 100; seed++) unitCheck({ ...unit, phrases }, [], dice(seed)).filter((step) => step.do === 'silent').forEach((step) => asked.add(step.phrase));
  assert.deepEqual([...asked], ['grand']);
});

test('a listening question never offers two phrases that sound alike', () => {
  const phrase = (fr, ipa, near) => ({ fr, en: fr, ipa, near, like: [], mix: [], when: '' });
  const phrases = { parle: phrase('Il parl[e]', 'ilpaʁl', ['parlent', 'parlait']), parlent: phrase('Il[s] parl[ent]', 'ilpaʁl', ['parle']), parlait: phrase('Il parlai[t]', 'ilpaʁlɛ', ['parle']), non: phrase('Non', 'nɔ̃', ['parle']) };
  let count = 0;
  for (let seed = 1; seed <= 60; seed++) {
    for (const step of unitCheck({ ...unit, phrases }, [], dice(seed)).filter(({ do: kind }) => kind === 'hear')) {
      count += 1;
      assert.equal(new Set(step.options.map((id) => phrases[id].ipa)).size, step.options.length);
      assert.ok(step.options.length >= 2 && step.options.includes(step.phrase));
    }
  }
  assert.ok(count > 20, `${count}`);
});

const finished = (...parts) => Object.fromEntries(parts.map((part) => [`${unit.id}/${part}`, 1]));
const taught = (lesson) => unit.lessons[lesson - 1].steps.filter((step) => step.do === 'sounds').flatMap((step) => step.new);

test('the phonics quiz asks what the finished lessons have taught, in both directions', () => {
  for (const [lessons, keys] of [[{}, taught(1)], [finished(1), taught(1)], [finished(1, 2), [...taught(1), ...taught(2)]], [finished(1, 2, 3, 'check'), [1, 2, 3].flatMap(taught)]]) {
    const asked = new Set();
    for (let seed = 1; seed <= 200; seed++) {
      const quiz = phonicsQuiz(unit, { log: [], lessons }, dice(seed));
      assert.equal(quiz.length, 10);
      assert.equal(new Set(quiz.map((step) => `${step.do} ${step.key}`)).size, 10, 'nothing is asked twice');
      assert.equal(quiz.filter((step) => step.do === 'missing').length, 5);
      for (const { do: kind, phrase, key, options } of quiz) {
        asked.add(key);
        const { letters } = unit;
        assert.ok(boxesOf(unit, phrase).flat().some((box) => box.key === key), `${phrase} has ${key}`);
        assert.equal(options.length, 3, `${kind} ${key}`);
        assert.ok(options.includes(key));
        const looks = options.map((option) => (kind === 'missing' ? letters[option].write : option === 'english' ? 'english' : letters[option].ipa));
        assert.equal(new Set(looks).size, 3, `${kind} ${key}: ${options} are three different answers`);
      }
    }
    assert.deepEqual([...asked].sort(), [...keys].sort());
  }
});

test('the phonics quiz of a later unit asks its own letters first, then those of earlier units', () => {
  const [bonjour, , , c] = ['on', 'j', 'ou', 'c-tail'];
  const later = { ...unit, id: '02-x', number: 2, letters: { ...unit.letters, [c]: { ...unit.letters[c], unit: 2 } }, lessons: [{ steps: [{ do: 'meet', phrase: 'bonjour' }, { do: 'meet', phrase: 'ca-va' }, { do: 'sounds', phrase: 'ca-va', new: [c] }] }] };
  for (let seed = 1; seed <= 50; seed++) {
    const keys = phonicsQuiz(later, { log: [], lessons: {} }, dice(seed)).map((step) => step.key);
    assert.ok(keys.includes(c), 'its own letter');
    assert.ok(keys.includes(bonjour), 'and those of unit 1 in the words that this unit repeats');
    assert.ok(!keys.includes('oi'), 'but none that is in no word of this unit');
  }
});

test('the phonics quiz puts the weakest letters first, and only shows words that the learner has met', () => {
  const lessons = finished(1, 2, 3);
  const all = [1, 2, 3].flatMap(taught);
  const log = all.filter((key) => !['u', 'c-tail'].includes(key)).map((key) => [0, `letters/${key}`, 'says', 1]).concat([[1, 'letters/on', 'boxes', 0]]);
  for (let seed = 1; seed <= 50; seed++) {
    const keys = phonicsQuiz(unit, { log, lessons }, dice(seed)).map((step) => step.key);
    for (const weak of ['u', 'c-tail', 'on']) assert.ok(keys.includes(weak), weak);
    for (const { phrase } of phonicsQuiz(unit, { log: [], lessons: finished(1) }, dice(seed))) assert.ok(['bonjour', 'salut', 'au-revoir', 'bonsoir', 'madame'].includes(phrase), phrase);
  }
});

// The store is loaded afresh for each test, with a stand-in for the browser's storage.
let kept;
let copies = 0;
const store = () => import(`../../site/app/store.js?copy=${++copies}`);
beforeEach(() => {
  kept = {};
  globalThis.localStorage = {
    getItem: (key) => kept[key] ?? null, setItem: (key, value) => { kept[key] = value; }, removeItem: (key) => { delete kept[key]; },
  };
});

test('progress is still there after a restart', async () => {
  const first = await store();
  first.save({ lessons: { 'x/1': 123 } });
  first.record('x', 'boxes', { a: 1, 'letters/ou': 0 }, 5);
  const second = await store();
  assert.deepEqual(second.progress().lessons, { 'x/1': 123 });
  assert.deepEqual(second.progress().log, [[5, 'x/a', 'boxes', 1], [5, 'letters/ou', 'boxes', 0]], 'letters are the same for all units');
});

test('every answer changes the memory, and answers from before the app had one are caught up', async () => {
  const answers = [[5, 'x/a', 'hear', 1], [6, 'x/a', 'aloud', 0], [7, 'letters/ou', 'says', 0]];
  kept = { 'learn-french': JSON.stringify({ version: 1, lessons: {}, log: answers, session: null, quiet: false }) };
  const { progress, record } = await store();
  assert.deepEqual(Object.entries(progress().memory).map(([name, [, , last]]) => [name, last]), [['x/a', 5], ['letters/ou', 7]], 'reading aloud does not count');
  record('x', 'write', { a: 0, b: 1 }, 8);
  const { memory } = progress();
  assert.deepEqual(Object.keys(memory), ['x/a', 'letters/ou', 'x/b']);
  assert.ok(memory['x/a'][0] < memory['x/b'][0], 'the wrong answer counts');
  assert.deepEqual((await store()).progress().memory, memory, 'and it counts once, also after a restart');
});

test('opening another part does not lose the place in a lesson', async () => {
  const session = (id, passed) => ({ id, steps: [{}, {}], queue: [0, 1].slice(passed), tries: [passed, 0], first: 0 });
  // as an earlier version of the app saved it, which knew one lesson in progress only
  kept = { 'learn-french': JSON.stringify({ version: 1, lessons: {}, log: [], session: session('x/1', 1), quiet: false }) };
  const { progress, save, turnTo, unfinished } = await store();
  assert.deepEqual(unfinished('x/1'), session('x/1', 1));
  assert.equal(unfinished('x/phonics'), undefined);
  turnTo(session('x/phonics', 1));
  turnTo(session('x/aloud', 0)); // opened and closed again
  const later = await store();
  assert.deepEqual(later.unfinished('x/1'), session('x/1', 1));
  assert.deepEqual(later.unfinished('x/phonics'), session('x/phonics', 1));
  turnTo(unfinished('x/1'));
  assert.deepEqual(progress().session, session('x/1', 1));
  assert.deepEqual(Object.keys(progress().aside), ['x/phonics'], 'nothing twice, and nothing in which nothing was done');
  save({ session: null }); // lesson 1 is finished
  turnTo(unfinished('x/phonics'));
  assert.deepEqual(progress().aside, {});
});

test('what a backup file holds is added, and stays after a restart', async () => {
  const { add, hearVowels, progress, record, save } = await store();
  save({ lessons: { 'x/1': 5 }, session: { id: 'x/3', tries: [1] }, quiet: true });
  hearVowels([['a', 'ø'], ['a', 1]]);
  record('x', 'hear', { a: 1 }, 5);
  const found = { lessons: { 'x/1': 4, 'x/2': 6 }, log: [[5, 'x/a', 'hear', 1], [6, 'x/b', 'hear', 0]], memory: {}, vowels: { a: [6, [1]], ou: [6, ['y', 1]] } };
  assert.deepEqual(add(found), { lessons: 1, answers: 1 }, 'what is new here');
  assert.deepEqual(add(found), { lessons: 0, answers: 0 }, 'nothing is added twice');
  const later = (await store()).progress();
  assert.deepEqual(later, progress());
  assert.deepEqual(later.lessons, { 'x/1': 5, 'x/2': 6 });
  assert.deepEqual(later.log.map(([, name]) => name), ['x/a', 'x/b']);
  assert.deepEqual(Object.keys(later.memory), ['x/a', 'x/b'], 'the memory learns from it');
  assert.deepEqual([later.session.id, later.quiet], ['x/3', true]);
  assert.deepEqual([later.vowels.a[1], later.vowels.ou], [['ø', 1], [6, ['y', 1]]], 'of each vowel, the later tries');
});

test('progress that cannot be read is set aside, not lost', async () => {
  for (const unreadable of ['{broken', '{"version":2,"lessons":{}}']) {
    kept = { 'learn-french': unreadable };
    const { progress } = await store();
    assert.deepEqual(progress().lessons, {});
    assert.equal(kept['learn-french-unreadable'], unreadable);
  }
});

test('the app works when the browser refuses to keep anything', async () => {
  globalThis.localStorage = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } };
  const { canSave, progress, record } = await store();
  record('x', 'write', { a: 1 }, 5);
  assert.equal(progress().log.length, 1);
  assert.equal(canSave(), false);
});

test('the log does not grow for ever, and everything can be deleted', async () => {
  const { forgetEverything, progress, record } = await store();
  for (let i = 0; i < 3100; i++) record('x', 'write', { a: 1 }, i);
  assert.equal(progress().log.length, 3000);
  assert.equal(progress().log.at(-1)[0], 3099);
  forgetEverything();
  assert.deepEqual(progress().log, []);
  assert.deepEqual(kept, {});
});
