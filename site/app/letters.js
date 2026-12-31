// Which letters write which sound. "Bonjour" and [bɔ̃ʒuʁ] -> b [b], on [ɔ̃], j [ʒ], ou [u], r [ʁ]
import { entry, plain, segments, typeset } from './french.js';

/** "bɔ̃ʒuʁ" -> ['b', 'ɔ̃', 'ʒ', 'u', 'ʁ'] */
export const soundsIn = (ipa) => ipa.normalize('NFD').match(/\p{L}\u0303?/gu) ?? [];

// The sounds that each group of letters can write. A space separates the sounds of a group that writes two.
// A single vowel goes through the nose where its n links to the next word: "un ami" is [œ̃] and then [n].
const SPELLINGS = {
  a: 'a|ɑ|ɑ̃', à: 'a', â: 'a|ɑ', e: 'ə|e|ɛ|a|ɑ̃|ɛ̃', é: 'e', è: 'ɛ', ê: 'ɛ', ë: 'ɛ', i: 'i|j', î: 'i', ï: 'i|j', o: 'o|ɔ|ɔ̃', ô: 'o', u: 'y|ɥ|ɔ|œ̃|ɛ̃', û: 'y', ù: 'y', y: 'i|j',
  ai: 'ɛ|e|ə', aî: 'ɛ', ei: 'ɛ', ay: 'ɛ|ɛ j', au: 'o|ɔ', eau: 'o', eu: 'ø|œ|y', œu: 'ø|œ', œ: 'œ|e', ee: 'i', ey: 'ɛ', all: 'o l', ou: 'u|w', où: 'u', oû: 'u', oi: 'w a', oî: 'w a', oy: 'w a|w a j', ui: 'ɥ i',
  an: 'ɑ̃', am: 'ɑ̃', en: 'ɑ̃|ɛ̃', em: 'ɑ̃', in: 'ɛ̃', im: 'ɛ̃', yn: 'ɛ̃', ym: 'ɛ̃', ain: 'ɛ̃', aim: 'ɛ̃', ein: 'ɛ̃', oin: 'w ɛ̃', on: 'ɔ̃|ə', om: 'ɔ̃', un: 'œ̃|ɛ̃', um: 'œ̃|ɛ̃',
  il: 'j', ill: 'j|i j', b: 'b|p', bb: 'b', c: 'k|s|ɡ', cc: 'k|k s', ç: 's', ch: 'ʃ|k', d: 'd|t', dd: 'd', f: 'f|v', ff: 'f', g: 'ɡ|ʒ', gg: 'ɡ', ge: 'ʒ', gu: 'ɡ', gn: 'ɲ', h: '', j: 'ʒ',
  k: 'k', l: 'l', ll: 'l', m: 'm', mm: 'm', n: 'n', nn: 'n', p: 'p', pp: 'p', ph: 'f', q: 'k', qu: 'k', r: 'ʁ', rr: 'ʁ', s: 's|z', ss: 's', sc: 's', t: 't|s', tt: 't', th: 't',
  v: 'v', w: 'w|v', x: 'k s|ɡ z|s|z', z: 'z|s',
};
const TABLE = new Map(Object.entries(SPELLINGS).map(([letters, sounds]) => [letters.normalize('NFC'), sounds.split('|').map((one) => soundsIn(one))]));
const LONGEST = Math.max(...[...TABLE.keys()].map((letters) => letters.length));

/**
 * Join letters to sounds. Silent letters are marked in the text, as everywhere: "Salu[t] !"
 * -> [{ letters: 'S', sounds: ['s'] }, ..., { letters: 't', silent: true }, { letters: ' !' }], or null if they do not match.
 */
export function join(marked, ipa) {
  const sounds = soundsIn(ipa);
  const units = segments(marked.normalize('NFC')).flatMap(({ text, silent }) => (silent ? [{ letters: text, silent }] : [...text]));
  const known = new Map(); // "unit, sound" -> the shortest list of groups from here to the end

  function from(unit, sound) {
    if (unit === units.length) return sound === sounds.length ? [] : null;
    const key = unit * 100 + sound;
    if (known.has(key)) return known.get(key);
    let best = null;
    const consider = (group, length, heard) => {
      const rest = from(unit + length, sound + heard);
      if (rest && (!best || rest.length + 1 < best.length)) best = [group, ...rest];
    };
    if (units[unit].silent) consider(units[unit], 1, 0);
    else if (!/\p{L}/u.test(units[unit])) consider({ letters: units[unit] }, 1, 0);
    else {
      for (let length = Math.min(LONGEST, units.length - unit); length > 0; length--) {
        const letters = units.slice(unit, unit + length).join('');
        for (const spelt of TABLE.get(letters.toLowerCase()) ?? []) {
          if (spelt.every((one, i) => one === sounds[sound + i])) consider({ letters, sounds: spelt }, length, spelt.length);
        }
      }
    }
    known.set(key, best);
    return best;
  }

  const groups = from(0, 0);
  // the marks between words stay together: " ", "'" and "-" are not worth a group each
  return groups?.reduce((list, group) => {
    const last = list.at(-1);
    if (last && !last.sounds && !last.silent && !group.sounds && !group.silent) last.letters += group.letters;
    else list.push({ ...group });
    return list;
  }, []) ?? null;
}

/** Stands for the sounds of words that are the learner's own, such as their name. ear.js takes anything there as right. */
export const OWN = '…';

/** The groups of a phrase in which learners put words of their own: of "Je m'appell[e] Alex." with "Alex" in own, "Alex" becomes one group with the sound OWN. */
export function withOwn(marked, ipa, own) {
  const groups = join(marked, ipa);
  const start = plain(marked).indexOf(plain(own));
  const end = start + plain(own).length;
  let at = 0;
  return groups.flatMap((group) => {
    const from = at;
    at += group.letters.length;
    if (from >= end || at <= start) return [group];
    return from === start ? [{ letters: plain(own), sounds: [OWN] }] : [];
  });
}

/**
 * A phrase or a line as the boxes of a phonics exercise: its words, each a list of letters with the sound that they write there.
 * "Ça va bien." -> [[{ letters: 'ç', key: 'c-tail', first: 0, count: 1 }, { letters: 'a', … }], [v, a], [b, ien]]
 * key: the letters and their sound in the phonics table, units/letters.json. first and count: which sounds of the phrase these are.
 * Returns null if the table does not have them all, as for "monsieur", which breaks the rules.
 */
export function boxesOf({ phrases, lines, letters: table }, id) {
  const keys = new Map(Object.entries(table).map(([key, { write, ipa }]) => [`${write} ${soundsIn(ipa).join('')}`, key]));
  const { fr, ipa } = entry({ phrases, lines }, id);
  const groups = join(typeset(fr).toLowerCase(), ipa);
  const words = [[]];
  let first = 0;
  for (let i = 0; i < groups.length;) {
    const { letters, sounds, silent } = groups[i];
    if (!sounds) {
      if (silent) words.at(-1).push({ letters, silent });
      else if (letters === '’') words.at(-1).at(-1).letters += letters; // "s’" stays together
      else words.push([]);
      i += 1;
      continue;
    }
    let box;
    for (let size = 3; size > 0 && !box; size--) { // what is taught as one comes first: "ien", not "i" and "en"
      const some = groups.slice(i, i + size);
      if (some.length < size || some.some((group) => !group.sounds)) continue;
      const written = some.map((group) => group.letters).join('');
      const heard = some.flatMap((group) => group.sounds);
      const spelt = written.replace(/(.)\1/, '$1'); // a double letter sounds like a single one, but not in "aill"
      const key = keys.get(`${written} ${heard.join('')}`) ?? keys.get(`${spelt} ${heard.join('')}`) ?? (size === 2 && heard[1] === 'n' && keys.get(`${spelt} ${heard[0]}`)); // "un ami": *un*, and its n links
      if (key) box = { letters: written, key, first, count: heard.length, size };
    }
    if (!box) return null;
    const { size, ...rest } = box;
    words.at(-1).push(rest);
    first += rest.count;
    i += size;
  }
  return words.filter((word) => word.length);
}

/**
 * Can this phrase be written? Only if a phonics card has taught each of its letters, except those that sound as in English.
 * taught: the letters so far, as a Set of their names in the phonics table. Without it, those of this unit and of all earlier ones count.
 */
export const isTaught = ({ letters: table, number, taught, ...unit }, id) => (
  boxesOf({ ...unit, letters: table }, id)?.flat().every(({ key, silent }) => silent || !table[key].like || (taught ? taught.has(key) : table[key].unit <= number)) ?? false);

/** What the letters of a phrase or a line stand for, where a sound takes several letters: { on: '“oh” through your nose', … }. For notes on wrong letters. */
export const groupsIn = (unit, id) => ({
  ...Object.fromEntries((boxesOf(unit, id)?.flat() ?? []).filter(({ letters, key }) => key && letters === unit.letters[key].write && letters.length > 1 && unit.letters[key].like)
    .map(({ letters, key }) => [letters, unit.letters[key].like])),
  ...unit.groups,
});

/** The phrases of a unit in which these letters have this sound. */
export const phrasesWith = (unit, key) => Object.keys(unit.phrases).filter((id) => boxesOf(unit, id)?.flat().some((box) => box.key === key));

/** A phrase in three pieces of marked French: before the letters, the letters themselves, and after them. "Salu[t] !" at u -> ["Sal", "u", "[t] !"] */
export function aroundLetters(unit, id, key) {
  const marked = typeset(unit.phrases[id].fr);
  const all = boxesOf(unit, id).flat();
  const at = all.findIndex((box) => box.key === key);
  const before = all.slice(0, at).map((box) => box.letters).join('').length; // letters that come before
  const places = [...marked].flatMap((sign, place) => (/[\p{L}’]/u.test(sign) ? [place] : [])); // where each letter stands in the marked text
  const [start, end] = [places[before], places[before + all[at].letters.length - 1] + 1];
  return [marked.slice(0, start), marked.slice(start, end), marked.slice(end)];
}

/** What a sound is like: "“oo”, as in “soup”". */
export const clue = (table, key) => table[key].like ?? `“${table[key].write}”, almost as in English`;

/** The recording of a sound. Some letters share one: the c of "merci" sounds like s. */
export const recordingOf = (table, key) => table[key].say ?? key;

/** How a letter sounds that is silent in its word: the t of "salut" is [t] elsewhere. */
export const elsewhere = (table, letters) => (letters === 'e' ? 'e-short' : table[letters] && letters);

const firstLetter = (letters) => letters.normalize('NFD')[0]; // c for ç

/** Why the letters of a tile do not belong in a box. Both are { letters, key }, as boxesOf() gives them. */
export function whyNot(table, tile, box) {
  if (box.silent) return `The dashed box is for a letter that nobody says. Here it is *${box.letters}*.`;
  const heard = `Here you hear ${clue(table, box.key)}: *${box.letters}*.`;
  if (!tile.key) return heard;
  const [mine, right] = [table[tile.key], table[box.key]];
  const same = mine.ipa === right.ipa;
  const mixedUp = same || firstLetter(mine.write) === firstLetter(right.write); // then the rule for the right letters helps
  return [
    same ? `*${tile.letters}* has the right sound, but here it is written *${box.letters}*.` : `*${tile.letters}* sounds like ${clue(table, tile.key)}. ${heard}`,
    mixedUp && right.more,
  ].filter(Boolean).join(' ');
}

/** An answer to "How do these letters sound?": like other letters of the table, or, for 'english', as English reads them. */
export const soundLike = (table, key, option) => (option === 'english' ? table[key].english : clue(table, option));

/** Why letters do not have the sound that the learner chose. */
export function whyNotLike(table, key, option) {
  const { write, more = '' } = table[key];
  const other = table[option]?.write;
  const start = option === 'english' ? 'That is the English sound.' : other === write ? `The letter *${write}* can sound like that, but not here.` : `That is how *${other}* sounds.`;
  return `${start} Here, *${write}* sounds like ${clue(table, key)}. ${more}`.trim();
}
