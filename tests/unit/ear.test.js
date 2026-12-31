import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { closest, EARLY, fit, judge, mistaken, placesOf, prepare, weigh } from '../../site/app/ear.js';
import { join, OWN, soundsIn, withOwn } from '../../site/app/letters.js';

const read = (path) => JSON.parse(readFileSync(new URL(`../../${path}`, import.meta.url)));
const VOCAB = read('tools/audio/vocab.json'); // the order of the late opinion's output, as its makers give it
const LATE = [...Object.keys(VOCAB).sort((a, b) => VOCAB[a] - VOCAB[b]), '<s>', '</s>']; // the last two are never used
const unit = read('site/units/01-bonjour.json');

const SAME = { ɛ: 'e', ɔ: 'o', ə: 'ø', œ: 'ø', 'œ\u0303': 'ɛ\u0303', ɹ: 'ʁ' }; // the early opinion has one name for these

/** The raw output of the listener for these sounds, if it heard each one clearly. */
function output(ipa) {
  const sounds = soundsIn(ipa);
  const raw = (names, nothing, symbols) => Float32Array.from([nothing, ...symbols.flatMap((symbol) => [symbol, symbol, nothing])].flatMap((symbol) => {
    assert.ok(names.includes(symbol), `the listener does not know ${symbol}`);
    return names.map((name) => (name === symbol ? 14 : 0));
  }));
  return {
    late: raw(LATE, '[PAD]', sounds.flatMap((sound) => [...(sound === 'ɹ' ? 'r' : sound)])), // a nasal vowel takes two signs
    early: raw(EARLY.map((name) => name.normalize('NFD')), '', sounds.map((sound) => SAME[sound] ?? sound)),
  };
}
const heard = (ipa) => Object.fromEntries(Object.entries(output(ipa)).map(([opinion, raw]) => [opinion, prepare(raw, opinion)]));
/** Something between two ways to say a phrase, with this share of the second one. */
const between = (one, other, share) => Object.fromEntries(['late', 'early'].map((opinion) => {
  const [a, b] = [one, other].map((ipa) => output(ipa)[opinion]);
  return [opinion, prepare(a.map((value, i) => value * (1 - share) + b[i] * share), opinion)];
}));

/** "on=off:ɔn (t)=right": every mark that is not simply right. */
const marks = (phrase, tables) => judge(tables, join(phrase.fr, phrase.ipa)).filter(({ mark }) => mark !== 'right')
  .map(({ letters, sound, mark, heard: instead }) => `${sound ? letters : `(${letters})`} ${mark}${instead === undefined ? '' : ` ${instead || 'nothing'}`}`).join(', ').normalize('NFC');
const { phrases, lines } = unit;
const everything = { ...phrases, ...lines };

test('the quick sum over all ways to say a phrase equals adding them up one by one', () => {
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let round = 0; round < 20; round++) {
    const table = Array.from({ length: 6 }, () => {
      const row = Array.from({ length: 4 }, () => random() ** 3 + 0.001);
      const total = row.reduce((a, b) => a + b);
      return Float64Array.from(row, (x) => Math.log(x / total));
    });
    const places = [[[1], [2]], [[], [3]], [[1], [2, 3], [3]]];

    // every sequence of six moments, joined as the listener's output is read: repeats count once, 0 is nothing new
    const chance = new Map();
    for (let code = 0; code < 4 ** 6; code++) {
      const moments = Array.from({ length: 6 }, (_, i) => Math.floor(code / 4 ** i) % 4);
      const said = moments.filter((number, i) => number && number !== moments[i - 1]).join();
      chance.set(said, (chance.get(said) ?? 0) + Math.exp(moments.reduce((sum, number, i) => sum + table[i][number], 0)));
    }
    const sum = (wanted) => {
      let total = 0;
      for (const a of places[0]) for (const b of places[1]) for (const c of places[2]) if (wanted(a, b, c)) total += chance.get([...a, ...b, ...c].join()) ?? 0;
      return Math.log(total);
    };
    const { whole, shares } = weigh(table, places);
    const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`);
    near(whole, sum(() => true));
    places.forEach((choices, place) => choices.forEach((choice, i) => near(shares[place][i], sum((...ways) => ways[place] === choice))));
  }
});

test('a phrase said as it should be has nothing to correct', () => {
  for (const [id, phrase] of Object.entries(everything)) {
    const found = marks(phrase, heard(phrase.ipa));
    assert.ok(found.split(', ').every((mark) => !mark || mark === 'r free'), `${id}: ${found}`);
  }
});

test('the app says which sound was off, and what it heard instead', () => {
  const say = (id, ipa) => marks(phrases[id], heard(ipa)).split(', ').filter((mark) => mark !== 'r free').join(', ');
  assert.equal(say('salut', 'salu'), 'u off u', '“oo” instead of the French u');
  assert.equal(say('salut', 'sali'), 'u off i');
  assert.equal(say('salut', 'salyt'), '(t) off t', 'a silent letter was said');
  assert.equal(say('madame', 'madame'), '(e) off e');
  assert.equal(say('sil-vous-plait', 'silvuzplɛt'), '(s) off z, (t) off t');
  assert.equal(say('bonjour', 'bɔnʒuʁ'), 'on off ɔn', 'an n instead of a vowel through the nose');
  assert.equal(say('bonjour', 'bɔ̃dʒuʁ'), 'j off dʒ');
  assert.equal(say('bonsoir', 'boswaʁ'), 'on off o');
  assert.equal(say('merci', 'mɛʁki'), 'c off k');
  assert.equal(say('oui', 'vi'), 'Ou off v');
  assert.equal(say('comment-allez-vous', 'kɔmɑ̃alevu'), 't off nothing');
});

test('a vowel training doubts sooner than “Read aloud”, but both doubt an *a* as soon as it comes close to “uh”', () => {
  /** What is said about one letter when it lies between the right sound and another one: ["Read aloud", training] */
  const half = (id, letter, other, share) => [false, true].map((strict) => {
    const { fr, ipa } = phrases[id];
    const { mark, heard: instead } = judge(between(ipa, other, share), join(fr, ipa), strict).find(({ letters }) => letters === letter);
    return `${mark} ${instead ?? ''}`.trim();
  });
  assert.deepEqual(half('madame', 'a', 'mədam', 0.42), ['right', 'right']);
  assert.deepEqual(half('madame', 'a', 'mədam', 0.48), ['unsure ø', 'unsure ø'], 'the usual mistake of English speakers');
  assert.deepEqual(half('madame', 'a', 'mədam', 0.6), ['off ø', 'off ø']);
  assert.deepEqual(half('madame', 'a', 'medam', 0.48), ['right', 'right']);
  assert.deepEqual(half('madame', 'a', 'medam', 0.52), ['right', 'unsure e'], 'in a training, the right vowel must fit best');
  assert.ok(judge(heard(phrases.madame.ipa), join(phrases.madame.fr, phrases.madame.ipa), true).every(({ mark }) => mark === 'right'), 'what is clearly right stays right');
});

test('a weak vowel is doubted, although the late opinion forgives it in a word that it knows', () => {
  /** The late opinion hears what it expects, and the early one hears another vowel, up to this share: ["Read aloud", training] */
  const forgiven = (id, letter, other, share) => [false, true].map((strict) => {
    const { fr, ipa } = phrases[id];
    const { mark, heard: instead } = judge({ late: heard(ipa).late, early: between(ipa, other, share).early }, join(fr, ipa), strict).find(({ letters, sound }) => letters === letter && sound);
    return `${mark} ${instead ?? ''}`.trim();
  });
  assert.deepEqual(forgiven('comment-allez-vous', 'o', 'kəmɑ̃talevu', 1), ['unsure ø', 'unsure ø'], '“kuh-mon”: a doubt, since the opinions differ');
  assert.deepEqual(forgiven('merci', 'i', 'mɛʁsə', 0.45), ['right', 'right']);
  assert.deepEqual(forgiven('merci', 'i', 'mɛʁsə', 0.52), ['right', 'unsure ø'], 'a training doubts sooner');
  assert.deepEqual(forgiven('merci', 'i', 'mɛʁsə', 0.58), ['unsure ø', 'unsure ø']);
  assert.deepEqual(forgiven('merci', 'i', 'mɛʁsa', 1), ['right', 'right'], 'for any other vowel, one opinion alone is not enough');
});

test('an r is only judged when it is clearly another sound', () => {
  assert.equal(marks(phrases.bonjour, heard('bɔ̃ʒu')), 'r free', 'no r at all: French speakers swallow it, too');
  assert.equal(marks(phrases.bonjour, heard('bɔ̃ʒuɹ')), 'r free', 'an English r');
  assert.equal(marks(phrases.bonjour, heard('bɔ̃ʒul')), 'r off l');
});

test('French speakers differ, and that is not a mistake', () => {
  assert.equal(marks(phrases['sil-te-plait'], heard('siltplɛ')), '', 'a short e may be left out');
  assert.equal(marks(phrases['ca-va-bien'], heard('savabiɛ̃')), '');
  assert.equal(marks(phrases['sil-vous-plait'], heard('silvuple')), '', 'open and closed e count as the same');
});

test('weak signs give a doubt, not a correction', () => {
  assert.equal(marks(phrases.salut, between('saly', 'sali', 0.45)), '');
  assert.equal(marks(phrases.salut, between('saly', 'sali', 0.55)), 'u unsure i');
  assert.equal(marks(phrases.salut, between('saly', 'sali', 0.65)), 'u off i');
});

test('a letter that cannot be told apart from its neighbour is not judged', () => {
  const [silent] = placesOf(join('E[t] toi ?', 'etwa')).filter(({ sound }) => !sound);
  assert.deepEqual(silent.wrong.map((sounds) => sounds.join('')), [], 'the t of E[t] in front of the t of toi');
});

test('of several right answers, the one that was said is found, even with a mistake in it', () => {
  const ids = ['bonjour', 'bonjour-madame', 'bonjour-monsieur'];
  const said = (ipa) => ids[closest(heard(ipa), ids.map((id) => soundsIn(everything[id].ipa)))];
  assert.equal(said('bɔ̃ʒuʁ'), 'bonjour');
  assert.equal(said('bɔ̃ʒuʁmadam'), 'bonjour-madame');
  assert.equal(said('bɔnʒuʁmədam'), 'bonjour-madame');
  assert.equal(said('bɔ̃ʒuʁmisjø'), 'bonjour-monsieur');
});

test('learners put words of their own into a sentence, and only the rest is judged', () => {
  const groups = withOwn("Je m'appell[e] Alex.", 'ʒəmapɛlalɛks', 'Alex');
  const sounds = [...soundsIn('ʒəmapɛl'), OWN];
  const say = (ipa) => judge(heard(ipa), groups).filter(({ mark }) => mark !== 'right').map(({ letters, mark, heard: instead = '' }) => `${letters} ${mark} ${instead}`.trim()).join(', ');
  for (const name of ['alɛks', 'bɛʁnaʁ', 'lyk', 'ʃaʁlɔt']) {
    assert.equal(say(`ʒəmapɛl${name}`), 'Alex free', name);
    assert.ok(fit(heard(`ʒəmapɛl${name}`), sounds) > -0.2, name);
  }
  assert.equal(say('dʒəmapɛlbɛʁnaʁ'), 'J off dʒ, Alex free', 'a mistake before the name is still found');
  assert.equal(say('ʒəmapɛlemil'), 'Alex free', 'the first sound of the name is not taken for the silent e before it');
  assert.equal(say('ʒəmapɛbɛʁnaʁ'), 'Alex free', 'whether the sound before the name is missing, nobody can tell');
  assert.ok(fit(heard('bɛʁnaʁ'), sounds) < -5, 'the name alone does not fit');
});

test('the app notices when another phrase was read', () => {
  const list = Object.entries(phrases).map(([id, { ipa }]) => [id, soundsIn(ipa)]);
  const other = (id, ipa) => mistaken(heard(ipa), soundsIn(phrases[id].ipa), list);
  assert.equal(other('bonjour', 'saly'), 'salut');
  assert.equal(other('bonjour', 'bɔ̃ʒuʁ'), null);
  assert.equal(other('salut', 'salu'), null, 'a mistake is not another phrase');
  assert.ok(fit(heard('saly'), soundsIn('saly')) > -0.1);
  assert.ok(fit(heard('saly'), soundsIn('bɔ̃ʒuʁ')) < -5);
});
