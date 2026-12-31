// Turns what the listener heard into a teacher's answer: what was off, what it sounded like, and how to say it.
// Where the advice comes from is listed on the page of each unit.
import { join, OWN } from './letters.js';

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

const FULL = 'English weakens vowels like this, French does not.';
/** What to change, where the wrong sound tells what the mouth did: [right sound][what was heard]. For all others, HOW says it from the start. */
const CURE = {
  a: {
    ø: `${FULL} Drop your jaw and say a full “ah”.`,
    e: 'Open your mouth wider: drop your jaw, and say “ah”.',
    o: 'Keep your lips loose, not round. Open your mouth wide, and say “ah”.',
  },
  u: {
    y: 'Your tongue was too far forward. Pull it back, and keep your lips in a small, tight circle.',
    i: 'Pull your tongue back, push your lips forward into a small circle, and say “oo”.',
    o: 'Close your lips more, to a small, tight circle, and say a long “oo”.',
    ø: 'Your lips were too loose. Push them forward into a small, tight circle, and say “oo”.',
  },
  y: {
    i: 'Your tongue was right. Keep it there, and push your lips forward, as if to blow out a candle.',
    ju: 'Start without a “y”: say “ee”, keep your tongue there, and round your lips.',
    ø: 'Close your mouth a little more: say “ee”, keep your tongue there, and round your lips.',
  },
  i: {
    e: 'Close your mouth more, smile, and say a short, tight “ee”.',
    ø: `${FULL} Smile, and say a short, clear “ee”.`,
  },
  e: { ø: `${FULL} Smile, and say “ay” without moving your mouth.` },
  ɛ: {
    ej: 'Say only the “e” of “bed”, and keep your mouth still until it ends.',
    a: 'Close your mouth a little, and say it like the “e” of “bed”.',
    ø: `${FULL} Say a clear “e”, as in “bed”.`,
  },
  ə: { e: 'Round your lips a little: it is a very short “uh”.', a: 'Close your mouth a little, and round your lips: it is a very short “uh”.' },
  ø: { e: 'Your tongue was right. Keep it there, and push your lips forward into a circle.' },
  œ: { e: 'Your tongue was right. Keep it there, and round your lips.' },
  o: { u: 'Open your mouth a little more, and keep your lips round: “oh”, without a “w” at the end.', ø: `${FULL} Round your lips, and say a clear “oh”.` },
  ɔ: { a: 'Close your mouth a little, and round your lips.', u: 'Open your mouth a little more, and keep your lips round.', ø: `${FULL} Round your lips, and say a clear, short “o”.` },
  'ɔ̃': { 'ɑ̃': 'Round your lips more, as for “oh”, and let the air go through your nose.' },
  'ɑ̃': { 'ɔ̃': 'Open your mouth wide and leave your lips loose: “ah”, partly through your nose.', 'ɛ̃': 'Open your mouth wider: “ah”, partly through your nose.' },
  'ɛ̃': { 'ɑ̃': 'Close your mouth a little and smile: “eh”, partly through your nose.', 'ɔ̃': 'Spread your lips and smile: “eh”, partly through your nose.' },
};
const cures = Object.entries(CURE).map(([sound, by]) => [sound, Object.entries(by)]);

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

/** "the first " if the word has the same letters with the same sound again, as in "Madame". */
function whichOf(groups, index) {
  const { letters, sounds } = groups[index];
  let [start, end] = [index, index];
  while (start > 0 && !isMark(groups[start - 1])) start -= 1;
  while (end < groups.length - 1 && !isMark(groups[end + 1])) end += 1;
  const same = groups.map((_, i) => i).slice(start, end + 1).filter((i) => groups[i].sounds?.join() === sounds?.join() && groups[i].letters.toLowerCase() === letters.toLowerCase());
  return same.length > 1 ? `the ${['first', 'second', 'third'][same.indexOf(index)]} ` : '';
}

/** One mark of the listener as a sentence, and how to do better. all: it is true for every such letter in the phrase. */
export function tip(groups, { group, letters, sound, mark, heard, all = false }) {
  const words = groups.map((_, i) => wordOf(groups, i));
  const several = new Set(groups.flatMap(({ sounds }, i) => (sounds ? words[i] : []))).size > 1;
  const name = `${!all && sound ? whichOf(groups, group) : ''}*${letters.toLowerCase()}*${several && letters !== words[group] ? ` in *${words[group]}*` : ''}`;
  const Name = name.replace(/^t/, 'T'); // at the start of a sentence
  const sure = mark === 'off';
  if (!sound) {
    const silent = `the *${letters}* ${words[group].endsWith(`[${letters}]`) ? 'at the end of' : 'in'} *${words[group]}*`;
    return sure ? `I heard ${silent}. It is silent.` : `Remember that ${silent} is silent. I am not sure that it was.`;
  }

  const together = groups[group].sounds.length > 1 && TOGETHER[letters.toLowerCase()];
  if (together) return `${sure ? `${Name} was not right.` : `I am not sure about ${name}.`} Say ${together}, in one go.`;

  const links = /^[tdszxnp]$/i.test(letters) && groups[group + 1] && isMark(groups[group + 1]) && groups[group + 2];
  const how = !heard && links ? 'You say it here because it links the two words.' : find(HOW, sound);
  const like = find(HEARD, heard ?? '');
  const cure = find(find(cures, sound) ?? [], heard ?? '');
  if (!sure) return cure ? `I am not sure about ${name}. It was close to ${like}. ${cure}` : `I am not sure about ${name}. ${how}`;
  if (!heard) return `I did not hear ${name}. ${how}`;
  const nasal = sound.normalize('NFD').length > 1;
  if (nasal && /[nm]$/.test(heard)) return `I heard an ${heard.at(-1)} after ${name}. ${how}`;
  if (nasal && heard.normalize('NFD').length === 1) return `${Name} did not go through your nose. ${how.split(/(?<=\.) /)[0]}`; // there was no n either, so nothing is said about it
  return `${Name} sounded like ${like}. ${cure ?? how}`;
}

/** The sounds that were off more than once in a lesson: at most two, each with its name (not for silent letters), advice and a phrase to hear it in. faults: from correct(), of all recordings. */
export function inShort(unit, faults) {
  const times = {};
  for (const sound of faults.map((fault) => (fault.startsWith('[') ? '[]' : fault))) times[sound] = (times[sound] ?? 0) + 1;
  const joined = Object.entries(unit.phrases).map(([id, { fr, ipa }]) => [id, fr.replace(/\s*[.!?]$/, ''), join(fr, ipa)]);
  return Object.keys(times).filter((sound) => times[sound] > 1).sort((a, b) => times[b] - times[a]).slice(0, 2).flatMap((sound) => {
    const wanted = ({ sounds, silent }) => (sound === '[]' ? silent : sounds?.length === 1 && sounds[0] === sound);
    const [example, fr, groups] = joined.find(([, , list]) => list.some(wanted)) ?? [];
    if (!example) return [];
    if (sound === '[]') return [{ example, advice: `Letters in grey pencil are silent, as at the end of *${fr}*.` }];
    return [{ sound, example, advice: `*${groups.find(wanted).letters.toLowerCase()}*, as in *${fr}*. ${find(HOW, sound)}` }];
  });
}

/** Does the recording fit so badly that it was something else? off: how many sounds were off, of those that were judged. */
function unclear({ marks, fit }, off, judged) {
  // If only a name was said, and not "Je m'appelle" before it, its sounds are taken for those, and no other sounds would fit better. So only the fit tells.
  // It was between -3.4 and -7.1 for 18 of 19 such recordings, and not below -1.5 for 22 of 23 whole sentences.
  if (marks.some(({ sound }) => sound === OWN)) return fit < -3;
  return fit < -4.5 && off >= judged / 2;
}

/**
 * The answer to a recording. heard: { marks, fit, other } from the listener.
 * -> verdict: 'right', 'nearly', 'wrong', 'other' (another phrase was said) or 'unclear' (nothing fits)
 *    tally: how many sounds were right, if not all is well    notes: at most two, the surest first    faults: the sounds that were off
 *    doubt: the sound that the app is not sure about, if nothing was off
 */
export function correct(groups, heard) {
  const { marks, other } = heard;
  if (other) return { verdict: 'other', notes: [], faults: [] };
  const off = marks.filter(({ mark }) => mark === 'off').sort((a, b) => b.proof - a.proof);
  const sounds = marks.filter(({ mark, sound }) => sound && mark !== 'free');
  const judged = sounds.length;
  const good = sounds.filter(({ mark }) => mark === 'right').length;
  if (unclear(heard, off.length, judged)) return { verdict: 'unclear', notes: [], faults: [] };
  const verdict = !off.length ? 'right' : off.length > Math.max(2, judged / 4) ? 'wrong' : 'nearly';
  const [doubt] = off.length ? [] : marks.filter(({ mark }) => mark === 'unsure').sort((a, b) => b.proof - a.proof);
  return {
    verdict,
    ...(off.length && good && { tally: good === judged ? 'All the sounds were right.' : `${good} of ${judged} sounds ${good === 1 ? 'was' : 'were'} right.` }),
    notes: notesOn(groups, doubt ? [doubt] : off),
    faults: off.map(({ sound, letters }) => sound ?? `[${letters}]`),
    ...(doubt?.sound && { doubt: doubt.sound }),
  };
}

/** At most two of these marks as sentences. What went wrong in the same way is said once. */
function notesOn(groups, marks) {
  const alike = (one) => (other) => one.sound === other.sound && one.heard === other.heard && one.mark === other.mark;
  const named = marks.filter((one, i) => marks.findIndex(alike(one)) === i);
  return named.slice(0, 2).map((one) => tip(groups, { ...one, all: marks.filter(alike(one)).length > 1 }));
}

/**
 * The answer in a vowel training, where only one vowel counts. asked: its marks. "unsure" is not good enough there: the vowel may be
 * half way to another one. The learner can say it again as often as they like, so a doubt too many costs little.
 */
export function correctVowel(groups, { marks, fit }, asked) {
  const others = marks.filter((one) => one.sound && one.mark !== 'free' && !asked.includes(one));
  if (fit < -4.5 && others.filter(({ mark }) => mark === 'off').length > others.length / 2) return { verdict: 'unclear', notes: [], faults: [] }; // something else was said
  const weak = asked.filter(({ mark }) => mark !== 'right').sort((a, b) => b.proof - a.proof);
  const off = weak.filter(({ mark }) => mark === 'off');
  return { verdict: !weak.length ? 'right' : off.length === asked.length ? 'wrong' : 'nearly', notes: notesOn(groups, weak), faults: off.map(({ sound }) => sound) };
}
