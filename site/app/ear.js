// Compares a recording with the phrase it should be, sound by sound: was each sound said, and if not, what was said instead?
// For every 20 ms of the recording, the listener (site/listener) says how likely each speech sound is. It gives two opinions:
//   late    from its last layer: precise, but it knows common words, and forgives mistakes in them
//   early   from its sixth layer: it follows the sound itself
// This file asks how much better the recording fits the phrase when one sound is changed. If it fits clearly better,
// that sound was probably off, and the change says how.
import { OWN, soundsIn } from './letters.js';

const NEVER = -1e30;
const either = (a, b) => { // log(exp(a) + exp(b))
  const [most, least] = a > b ? [a, b] : [b, a];
  return least < most - 40 ? most : most + Math.log1p(Math.exp(least - most));
};
const NOTHING = 0; // the number of "nothing new here" in both opinions

/** The sounds that the late opinion knows, in the order of its output. [PAD] stands for "nothing new here". */
const OUTPUT = '| 1 a b d e f h i j k l m n o p r s t u v w x y z ç ð ø ŋ œ ɐ ɑ ɒ ɔ ə ɛ ɜ ɡ ɣ ɨ ɪ ɬ ɲ ɹ ɾ ʁ ʃ ʊ ʌ ʍ ʒ ʔ ʲ ː \u0303 β θ [UNK] [PAD] <s> </s>'.split(' ');
// Sounds that count as the same: French speakers differ in them, or the listener cannot tell them apart.
// All kinds of r are in one group, so an English r is never reported.
const ALIKE = { a: 'ɑɐʌ', e: 'ɛ', o: 'ɔɒ', ø: 'œəɜ', i: 'ɪɨ', u: 'ʊ', ʁ: 'rxɣɹɾ', w: 'ʍ', v: 'β' };
const numbersOf = (names, alike) => new Map(names.flatMap((name, number) => [name, ...(alike[name] ?? '')].map((symbol) => [symbol.normalize('NFD'), number])));

const LATE = ['', ...'aeoøiuyʁwjvbdfhklmnpstzçðŋɡɬɲʃʒ\u0303θ'];
/** What the early opinion can tell apart, in the order of its output. It is trained by tools/listener/build.py, which has the same list. */
export const EARLY = ['', ...'aeoøiuy', 'ɛ̃', 'ɑ̃', 'ɔ̃', ...'ptkbdɡfsʃvzʒmnɲlʁjw'];
const ANYTHING = Math.max(LATE.length, EARLY.length); // the number of OWN, in both opinions: see letters.js

const late = {
  width: OUTPUT.length,
  numbers: numbersOf(LATE, ALIKE),
  /** A nasal vowel is a vowel, then the sign for the nose. */
  spell: (sounds) => sounds.flatMap((sound) => [...sound.normalize('NFD')].map((symbol) => late.numbers.get(symbol))),
};
late.columns = OUTPUT.map((symbol) => late.numbers.get(symbol) ?? NOTHING);
const early = {
  width: EARLY.length,
  numbers: numbersOf(EARLY, { ...ALIKE, y: 'ɥ', n: 'ŋ', 'ɛ̃': ['œ̃'] }),
  spell: (sounds) => sounds.map((sound) => early.numbers.get(sound.normalize('NFD'))),
};
early.columns = EARLY.map((_, number) => number);
const OPINIONS = { late, early };
for (const { numbers } of Object.values(OPINIONS)) numbers.set(OWN, ANYTHING);

/** The raw output of the listener -> for every moment, the log-probability of each sound, with sounds that are alike taken together. */
export function prepare(raw, opinion) {
  const { width, columns } = OPINIONS[opinion];
  const table = [];
  for (let start = 0; start < raw.length; start += width) {
    const scores = raw.subarray(start, start + width);
    const total = scores.reduce(either, NEVER);
    const row = new Float64Array(ANYTHING + 1).fill(NEVER);
    row[ANYTHING] = 0; // certain
    scores.forEach((score, i) => { row[columns[i]] = either(row[columns[i]], score - total); });
    table.push(row);
  }
  return table;
}

/**
 * All ways to say a phrase, as steps. places: for each sound of the phrase a list of choices, and each choice is a list of
 * numbers. An empty choice leaves the sound out. Each step knows which steps can come before it; -1 is the silence at the start.
 */
function ways(places) {
  const steps = [];
  let ends = [-1];
  const entrances = places.map((choices) => { // the first step of every choice, or -1 for an empty one
    const next = new Set();
    const firsts = choices.map((numbers) => {
      let before = ends;
      for (const number of numbers) {
        steps.push({ number, before });
        before = [steps.length - 1];
      }
      before.forEach((end) => next.add(end));
      return numbers.length ? steps.length - numbers.length : -1;
    });
    ends = [...next];
    return firsts;
  });
  return { steps, entrances, ends };
}

/**
 * Adds up all ways to spread the steps over the recording ("CTC"), from its start. A step is entered once, then goes on sounding,
 * then is quiet until the next one begins. each is told, for every moment, how likely it is to enter each step then.
 */
function forwards(table, { steps, ends }, each = () => {}) {
  const count = steps.length;
  let sounding = new Float64Array(count).fill(NEVER);
  let quiet = new Float64Array(count).fill(NEVER);
  let start = 0;
  for (const row of table) {
    const enters = new Float64Array(count);
    const sounds = new Float64Array(count);
    const rests = new Float64Array(count);
    for (let i = 0; i < count; i++) {
      const { number, before } = steps[i];
      let sum = NEVER;
      for (const end of before) {
        if (end < 0) sum = either(sum, start);
        else {
          sum = either(sum, quiet[end]);
          if (steps[end].number !== number) sum = either(sum, sounding[end]);
        }
      }
      enters[i] = sum + row[number];
      sounds[i] = either(enters[i], sounding[i] + row[number]);
      rests[i] = either(quiet[i], sounding[i]) + row[NOTHING];
    }
    each(enters);
    sounding = sounds;
    quiet = rests;
    start += row[NOTHING];
  }
  return ends.reduce((sum, end) => either(sum, end < 0 ? start : either(sounding[end], quiet[end])), NEVER);
}

/**
 * How well a recording fits a phrase, and how much of that comes from each choice.
 * -> whole: 0 is certain, lower is worse. shares: for every choice, the same for only those ways that use it.
 */
export function weigh(table, places) {
  const net = ways(places);
  const { steps, entrances, ends } = net;
  const count = steps.length;
  const entered = [];
  const whole = forwards(table, net, (enters) => entered.push(enters));

  // Now from the end: everything after this moment. Both together give all ways that enter a step.
  const through = new Float64Array(count).fill(NEVER);
  let fromSounding = new Float64Array(count).fill(NEVER);
  let fromQuiet = new Float64Array(count).fill(NEVER);
  for (const end of ends) if (end >= 0) fromSounding[end] = fromQuiet[end] = 0;
  for (let moment = table.length - 1; moment >= 0; moment--) {
    const row = table[moment];
    const sounds = new Float64Array(count);
    const rests = new Float64Array(count);
    for (let i = 0; i < count; i++) {
      through[i] = either(through[i], entered[moment][i] + fromSounding[i]);
      rests[i] = fromQuiet[i] + row[NOTHING];
      sounds[i] = either(fromSounding[i] + row[steps[i].number], rests[i]);
    }
    for (let i = 0; i < count; i++) {
      const { number, before } = steps[i];
      const goes = fromSounding[i] + row[number];
      for (const end of before) {
        if (end < 0) continue;
        rests[end] = either(rests[end], goes);
        if (steps[end].number !== number) sounds[end] = either(sounds[end], goes);
      }
    }
    fromSounding = sounds;
    fromQuiet = rests;
  }

  const shares = entrances.map((firsts, place) => {
    const said = firsts.reduce((sum, first) => (first < 0 ? sum : either(sum, through[first])), NEVER);
    const missing = () => (whole - said > 1e-6 ? whole + Math.log1p(-Math.exp(said - whole)) : forwards(table, ways(places.with(place, [[]])))); // a very small rest cannot be found by subtraction
    return firsts.map((first) => (first < 0 ? missing() : through[first]));
  });
  return { whole, shares };
}

/** The ways in which a sound may be said. A short "uh" may be left out: *s'il t' plaît*. */
function right(sound) {
  switch (sound.normalize('NFC')) {
    case 'ə': return [[sound], []];
    case 'œ̃'.normalize('NFC'): return [[sound], ['ɛ̃']];
    case 'w': return [[sound], ['u']];
    case 'j': return [[sound], ['i']];
    case 'ɥ': return [['y'], ['w']];
    default: return [[sound]];
  }
}

const VOWELS = ['a', 'e', 'o', 'ø', 'i', 'u', 'y'];
const NASALS = ['ɛ̃', 'ɑ̃', 'ɔ̃'];
/** What learners often say instead of a consonant, and an empty one: nothing. A missing r is not here: French speakers often swallow it. */
const CONSONANTS = {
  ʒ: ['dʒ', 'ʃ', 'z', 'j', 'ɡ'], ʃ: ['tʃ', 's', 'k'], s: ['z', 'k', 'ʃ'], z: ['s', 'dz', 'ʒ'], v: ['w', 'f', 'b'], f: ['v', 'p'],
  ʁ: ['l', 'w'], l: ['ʁ', 'n', 'w', ''], w: ['v', ''], j: ['ʒ', 'dʒ', ''], ɥ: [''],
  t: ['d', 's', 'tʃ', ''], d: ['t', 'z', 'dʒ', ''], b: ['p', 'v'], p: ['b', 'f'], k: ['ɡ', 's', ''], ɡ: ['k', 'ʒ', 'dʒ'],
  m: ['n', ''], n: ['m', 'l', ''], ɲ: ['n', 'nj', 'ɡn'],
};
/** What is heard when a letter that should be silent is said. */
const LETTERS = { t: ['t'], d: ['d', 't'], s: ['s', 'z'], z: ['z', 's'], x: ['ks', 's'], p: ['p'], r: ['ʁ'], e: ['e'], h: ['h'], n: ['n'], c: ['k'], g: ['ɡ'] };

/** What may be heard instead of the right sound. */
function wrong(sound) {
  if (sound === OWN) return [];
  const symbol = sound.normalize('NFC');
  const plain = sound.normalize('NFD')[0];
  if (sound.normalize('NFD').length > 1) { // a nasal vowel: not through the nose, or with an n or m after it, or another one
    return [...NASALS.map((other) => [other]), ...VOWELS.map((vowel) => [vowel]), ...['n', 'm'].flatMap((end) => [[plain, end], [sound, end]]), ['o', 'n'], ['a', 'n']];
  }
  if (symbol in CONSONANTS) return CONSONANTS[symbol].map((heard) => soundsIn(heard));
  const glides = { y: ['ju'], ø: ['ju'], e: ['ej'], ɛ: ['ej'], o: ['ou'], ɔ: ['ou'] }[symbol] ?? []; // "you", "ay", "oh": English vowels that move
  return [...VOWELS.map((vowel) => [vowel]), ...glides.map(soundsIn), ...(symbol === 'ə' ? [['ɔ̃'], ['o', 'n']] : [])];
}

const key = (numbers) => numbers.join();

/** Every sound of a phrase, and every silent letter, with what is right there and what might be heard instead. */
export function placesOf(groups) {
  const places = groups.flatMap(({ letters, sounds, silent }, group) => {
    if (silent) return [{ group, letters, right: [[]], wrong: [...letters.toLowerCase()].flatMap((letter) => LETTERS[letter] ?? []).map(soundsIn) }];
    return (sounds ?? []).map((sound) => ({ group, letters, sound, right: right(sound), wrong: wrong(sound) }));
  });
  const next = (list) => list.find(({ sound }) => sound);
  const spoken = (list) => key(late.spell(next(list)?.right[0] ?? []));
  return places.map((place, i) => {
    const known = new Set(place.right.map((heard) => key(late.spell(heard)))); // what counts as the right sound, and what was already seen
    // *E[t] toi*: whoever says one t says the second one. *bien, merci*: the m after the nasal vowel belongs to the next word.
    for (const good of place.right) {
      known.add(key(late.spell(good).concat(spoken(places.slice(i + 1)).split(',').map(Number))));
      if (!good.length) known.add(spoken(places.slice(0, i).reverse()));
    }
    // Nobody knows where the learner's own words begin and end. So next to them, a sound may only seem to be missing, and a silent letter may only seem to be said.
    const besideOwn = [places.slice(i + 1), places.slice(0, i).reverse()].some((list) => next(list)?.sound === OWN);
    return { ...place, wrong: place.wrong.filter((heard) => {
      const own = key(late.spell(heard));
      return !(besideOwn && !(place.sound && heard.length)) && !known.has(own) && known.add(own);
    }) };
  });
}

/** How strongly one opinion prefers each wrong choice to the right one, for every place. 0 where it has no opinion. */
function gains(table, opinion, places) {
  const { spell } = OPINIONS[opinion];
  const choices = places.map(({ right: good, wrong: bad }) => {
    const known = new Set(good.map((heard) => key(spell(heard))));
    return { good: good.map(spell), bad: bad.map(spell).map((numbers) => (numbers.includes(undefined) || known.has(key(numbers)) ? null : numbers)) };
  });
  const { shares } = weigh(table, choices.map(({ good, bad }) => [...good, ...bad.filter(Boolean)]));
  return choices.map(({ good, bad }, i) => {
    const fits = shares[i].slice(0, good.length).reduce(either, NEVER);
    let next = good.length;
    return bad.map((numbers) => (numbers ? shares[i][next++] - fits : 0));
  });
}

const total = (tables, sounds) => forwards(tables.late, ways(sounds.map((sound) => right(sound).map(late.spell))));
/** How well the recording fits these sounds, per sound: 0 is perfect, lower is worse. */
export const fit = (tables, sounds) => total(tables, sounds) / sounds.filter((sound) => sound !== OWN).length;

/** Which of these phrases was said? Each is a list of sounds, and either all of them or none have words of the learner's own. -> its number */
export function closest(tables, phrases) {
  const fits = phrases.map((sounds) => total(tables, sounds)); // of the whole recording, not per sound: "Bonjour" explains only half of "Bonjour, madame"
  return fits.indexOf(Math.max(...fits));
}

/**
 * For every place, everything that might be heard instead, with how much better it fits than the right sound (as a logarithm):
 * gain is what both opinions say together, and alone is what the early one says.
 */
export function compare(tables, places) {
  const [first, second] = ['late', 'early'].map((opinion) => gains(tables[opinion], opinion, places));
  return places.map((place, i) => place.wrong.map((heard, j) => ({ heard: heard.join('').normalize('NFC'), gain: first[i][j] + second[i][j] / 2, alone: second[i][j] })));
}

// How much better a wrong sound must fit before the app says that it was heard. With half of that, the app is not sure.
// Measured with 990 single words by French speakers and 61 short phrases by African speakers: "off" is said of 1.2% of their
// sounds, often rightly. Of 295 deliberate mistakes by synthetic voices, 75% are noticed; of 50 silent letters said aloud, 96%.
const BAR = 6;
// More proof for sounds that French speakers themselves vary, and for those that the listener mixes up. "()" is a silent letter.
const HIGHER = {
  'p→b': 9, 'b→p': 9, 't→d': 9, 'd→t': 9, 'k→ɡ': 9, 'ɡ→k': 9, 's→z': 9, 'z→s': 9, 'v→f': 9,
  'ɔ̃→ɑ̃': 10, 'ɑ̃→ɔ̃': 10, 'ɑ̃→ɛ̃': 10, 'ɑ̃→ɑ̃n': 8, 'e→i': 25, 'ɛ→a': 8, 'ɔ→a': 8, 'ɔ→ø': 8, 'u→o': 8, 'u→ø': 8, 'y→ø': 8, 'ɲ→n': 14, 'ɲ→nj': 40, '()→z': 10,
};
const pair = (sound, heard) => `${sound?.normalize('NFC') ?? '()'}→${heard}`.normalize('NFC');
const bar = (sound, heard) => HIGHER[pair(sound, heard)] ?? BAR;
// English turns a vowel without stress into "uh". The late opinion forgives that in common words. So if "uh" is what the early one hears
// best, that alone is enough for a doubt. An *a* is doubted even if "uh" only comes close: that finds all of 60 "Bonjour, muh-dam".
const WEAK = 'ø';
const CLOSE = { a: -3.5 };

/**
 * Judges a recording of a phrase. groups: its letters and sounds, from letters.js.
 * strict: as in a vowel training, where the right sound has to fit better than all others.
 * -> for every sound, and every silent letter: its group, and a mark.
 *    'right'   'off': something else was said, see heard ('' is nothing)   'unsure': perhaps   'free': not judged, as an r, or the learner's own words
 */
export function judge(tables, groups, strict = false) {
  const places = placesOf(groups);
  return compare(tables, places).map((others, i) => {
    const { group, letters, sound } = places[i];
    const clearest = Math.max(...others.map(({ alone }) => alone));
    const [most] = others.map(({ heard, gain, alone }) => {
      const needed = bar(sound, heard);
      const hint = heard === WEAK && alone === clearest ? Math.max(gain, alone) : gain;
      const doubt = hint >= (strict ? 0 : needed / 2) || (heard === WEAK && gain >= CLOSE[sound]);
      return { heard, doubt, proof: gain >= needed ? gain / needed : Math.min(hint / needed, 0.99) };
    }).filter(({ doubt }) => doubt).sort((a, b) => b.proof - a.proof);
    if (most) return { group, letters, sound, mark: most.proof >= 1 ? 'off' : 'unsure', heard: most.heard, proof: most.proof };
    return { group, letters, sound, mark: ['ʁ', OWN].includes(sound) ? 'free' : 'right' };
  });
}

/** Another phrase that was said instead, or null. It must fit well, and much better than the right one. phrases: [id, sounds] */
export function mistaken(tables, sounds, phrases) {
  const own = fit(tables, sounds);
  if (own > -1.5) return null;
  const [best] = phrases.filter(([, other]) => other.join() !== sounds.join()).map(([id, other]) => [id, fit(tables, other)]).sort((a, b) => b[1] - a[1]);
  return best && best[1] > -1 && best[1] > own + 1.5 ? best[0] : null;
}
