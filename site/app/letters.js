// Which letters write which sound. "Bonjour" and [bɔ̃ʒuʁ] -> b [b], on [ɔ̃], j [ʒ], ou [u], r [ʁ]
import { segments } from './french.js';

/** "bɔ̃ʒuʁ" -> ['b', 'ɔ̃', 'ʒ', 'u', 'ʁ'] */
export const soundsIn = (ipa) => ipa.normalize('NFD').match(/\p{L}\u0303?/gu) ?? [];

// The sounds that each group of letters can write. A space separates the sounds of a group that writes two.
const SPELLINGS = {
  a: 'a|ɑ', à: 'a', â: 'a|ɑ', e: 'ə|e|ɛ|a', é: 'e', è: 'ɛ', ê: 'ɛ', ë: 'ɛ', i: 'i|j', î: 'i', ï: 'i|j', o: 'o|ɔ', ô: 'o', u: 'y|ɥ|ɔ', û: 'y', ù: 'y', y: 'i|j',
  ai: 'ɛ|e', aî: 'ɛ', ei: 'ɛ', ay: 'ɛ|ɛ j', au: 'o|ɔ', eau: 'o', eu: 'ø|œ|y', œu: 'ø|œ', œ: 'œ|e', ou: 'u|w', où: 'u', oû: 'u', oi: 'w a', oî: 'w a', oy: 'w a|w a j', ui: 'ɥ i',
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
