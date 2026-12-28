// Turns what the listener heard into a teacher's answer: what was off, what it sounded like, and how to say it.
// Where the advice comes from is listed on the page of each unit.
import { join } from './letters.js';

/** How to say each sound, for somebody who speaks English. */
const HOW = Object.entries({
  'ɔ̃': 'Round your lips and say “oh”, partly through your nose. The tip of your tongue stays down, so that no n follows.',
  'ɑ̃': 'Open your mouth and say “ah”, partly through your nose. The tip of your tongue stays down, so that no n follows.',
  'ɛ̃': 'Say “eh”, partly through your nose. The tip of your tongue stays down, so that no n follows.',
  'œ̃': 'Say “uh”, partly through your nose. The tip of your tongue stays down, so that no n follows.',
  y: 'Say “ee”, keep your tongue there, and round your lips as if to blow out a candle.',
  u: 'Round your lips and say a long “oo”.',
  ø: 'Say *é*, as in *café*. Keep your tongue there, and round your lips.',
  œ: 'Say “eh”, keep your tongue there, and round your lips.',
  e: 'Say “ay” without moving your mouth, so that it does not slide towards “ee”.',
  ɛ: 'Say it like the “e” of “bed”.',
  o: 'Say “oh” without the “w” that ends the English word “go”.',
  ɔ: 'Say a short “o”, with your lips rounded.',
  ə: 'Make it a very short “uh”.',
  i: 'Say “ee”, short and clear.',
  a: 'Open your mouth and say “ah”.',
  w: 'Start with rounded lips, as for the “w” of “we”.',
  j: 'Say it quickly, like the “y” of “yes”.',
  ɥ: 'Start with the *u* of *salu[t]*, and move on quickly.',
  ʁ: 'It comes from the back of your mouth, not from the tip of your tongue.',
  ʒ: 'Say it like the “s” of “measure”.',
  ʃ: 'Say “sh”, without a t in front.',
  s: 'Say it like the “s” of “see”.',
  z: 'Say it like the “z” of “zoo”.',
  v: 'Your upper teeth touch your lower lip, as for the “v” of “very”.',
  f: 'Your upper teeth touch your lower lip, as for the “f” of “feel”.',
  l: 'Say it like the “l” of “let”.',
  t: 'Say it like the “t” of “stop”.',
  d: 'Say it like the “d” of “day”.',
  p: 'Say it like the “p” of “spot”.',
  b: 'Say it like the “b” of “bed”.',
  k: 'Say it like the “k” of “sky”.',
  ɡ: 'Say it like the “g” of “go”.',
  m: 'Say it like the “m” of “me”.',
  n: 'Say it like the “n” of “no”.',
  ɲ: 'Say it like the “ny” of “canyon”.',
});

/** What it sounded like. */
const HEARD = Object.entries({
  a: '“ah”', e: '“eh”', o: '“oh”', ø: '“uh”', i: '“ee”', u: '“oo”', y: 'the *u* of *salu[t]*',
  'ɛ̃': 'the end of *bien*', 'ɑ̃': 'the *en* of *comment*', 'ɔ̃': 'the *on* of *bonjour*',
  ju: '“you”', ej: '“ay”, as in “day”', ou: 'the English “oh”, which ends in “oo”', on: '“own”',
  ʁ: 'an r', dʒ: 'the “j” of “jam”', ʒ: 'the “s” of “measure”', ʃ: '“sh”', tʃ: '“ch”', j: 'the “y” of “yes”', nj: '“n” and then “y”', ɡn: '“g” and then “n”', ks: '“x”', dz: '“dz”',
  ...Object.fromEntries([...'zskwvfbpldtmnh'].map((letter) => [letter, `“${letter}”`])), ɡ: 'the “g” of “go”',
});

/** Letters that write several sounds are explained together. */
const TOGETHER = {
  oi: '“wa”', oî: '“wa”', oy: '“wa”', oin: '“wa” partly through your nose', ui: '“wee”, but with the *u* of *salu[t]* at the start', ay: '“ay”', ill: '“ee” and then “y”', x: '“x”', cc: '“x”',
};

const find = (entries, sound) => entries.find(([symbol]) => symbol.normalize('NFC') === sound.normalize('NFC'))?.[1];
const isMark = ({ sounds, silent, letters }) => !sounds && !silent && !/^['’]$/.test(letters); // a space or a comma ends a word, an apostrophe does not

/** The word that a group of letters belongs to, with its silent letters marked: "Salu[t]" */
function wordOf(groups, index) {
  const start = groups.findLastIndex((group, i) => i < index && isMark(group)) + 1;
  const end = groups.findIndex((group, i) => i > index && isMark(group));
  return groups.slice(start, end < 0 ? undefined : end).map(({ letters, silent }) => (silent ? `[${letters}]` : letters)).join('');
}

/** One mark of the listener as a sentence, and how to do better. */
export function tip(groups, { group, letters, sound, mark, heard }) {
  const words = groups.map((_, i) => wordOf(groups, i));
  const several = new Set(groups.flatMap(({ sounds }, i) => (sounds ? words[i] : []))).size > 1;
  const name = `*${letters.toLowerCase()}*${several && letters !== words[group] ? ` in *${words[group]}*` : ''}`;
  const sure = mark === 'off';
  if (!sound) {
    const silent = `the *${letters}* ${words[group].endsWith(`[${letters}]`) ? 'at the end of' : 'in'} *${words[group]}*`;
    return sure ? `I heard ${silent}. It is silent.` : `Remember that ${silent} is silent. I am not sure that it was.`;
  }

  const together = groups[group].sounds.length > 1 && TOGETHER[letters.toLowerCase()];
  if (together) return `${sure ? `${name} was not right.` : `I am not sure about ${name}.`} Say ${together}, in one go.`;

  const links = /^[tdszxnp]$/i.test(letters) && groups[group + 1] && isMark(groups[group + 1]) && groups[group + 2];
  const how = !heard && links ? 'You say it here because it links the two words.' : find(HOW, sound);
  if (!sure) return `I am not sure about ${name}. ${how}`;
  if (!heard) return `I did not hear ${name}. ${how}`;
  const nasal = sound.normalize('NFD').length > 1;
  if (nasal && /[nm]$/.test(heard)) return `I heard an ${heard.at(-1)} after ${name}. ${how}`;
  if (nasal && heard.normalize('NFD').length === 1) return `${name} did not go through your nose. ${how}`;
  return `${name} sounded like ${find(HEARD, heard)}. ${how}`;
}

/** The sounds that were off more than once in a lesson: at most two, each with advice and a phrase to hear it in. faults: from correct(), of all recordings. */
export function inShort(unit, faults) {
  const times = {};
  for (const sound of faults.map((fault) => (fault.startsWith('[') ? '[]' : fault))) times[sound] = (times[sound] ?? 0) + 1;
  const joined = Object.entries(unit.phrases).map(([id, { fr, ipa }]) => [id, fr.replace(/\s*[.!?]$/, ''), join(fr, ipa)]);
  return Object.keys(times).filter((sound) => times[sound] > 1).sort((a, b) => times[b] - times[a]).slice(0, 2).flatMap((sound) => {
    const wanted = ({ sounds, silent }) => (sound === '[]' ? silent : sounds?.length === 1 && sounds[0] === sound);
    const [example, fr, groups] = joined.find(([, , list]) => list.some(wanted)) ?? [];
    if (!example) return [];
    if (sound === '[]') return [{ example, advice: `Letters in grey pencil are silent, as at the end of *${fr}*.` }];
    return [{ example, advice: `*${groups.find(wanted).letters.toLowerCase()}*, as in *${fr}*. ${find(HOW, sound)}` }];
  });
}

/**
 * The answer to a recording. judged: { marks, fit, other } from the listener.
 * -> verdict: 'right', 'nearly', 'wrong', 'other' (another phrase was said) or 'unclear' (nothing fits)
 *    notes: at most two, the surest first    faults: the sounds that were off
 */
export function correct(groups, { marks, fit, other }) {
  if (other) return { verdict: 'other', notes: [], faults: [] };
  const off = marks.filter(({ mark }) => mark === 'off').sort((a, b) => b.proof - a.proof);
  const judged = marks.filter(({ mark, sound }) => sound && mark !== 'free').length;
  if (fit < -4.5 && off.length >= judged / 2) return { verdict: 'unclear', notes: [], faults: [] };
  const verdict = !off.length ? 'right' : off.length > Math.max(2, judged / 4) ? 'wrong' : 'nearly';
  const unsure = marks.filter(({ mark }) => mark === 'unsure').sort((a, b) => b.proof - a.proof);
  const named = (off.length ? off : unsure.slice(0, 1)).filter(({ sound, heard }, i, list) => list.findIndex((one) => one.sound === sound && one.heard === heard) === i);
  return { verdict, notes: named.slice(0, 2).map((one) => tip(groups, one)), faults: off.map(({ sound, letters }) => sound ?? `[${letters}]`) };
}
