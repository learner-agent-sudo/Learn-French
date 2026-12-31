// The vowel trainings: what each one consists of, and how well each vowel goes. Their content is in units/vowels.json.
import { boxesOf, clue } from './letters.js';
import { shuffle } from './practice.js';

export const KEPT = 20; // tries that are remembered for each vowel
const LATEST = 10; // those that count when judging how well it goes
const ENOUGH = 3; // with fewer, nothing is said about it
const WELL = 0.8; // the share of right ones above which a vowel is not weak

/** The vowel that a sound belongs to, or undefined: ø -> *eu*. list: all vowels */
export const vowelOf = (list, sound) => list.find(({ sounds }) => sounds.some((one) => one.normalize('NFC') === sound.normalize('NFC')));

/** What the marks of a recording say about each vowel, for remembered(): [['a', 1], ['ou', 'y']] */
export const heardIn = (list, marks) => marks.flatMap(({ sound, mark, heard }) => {
  const vowel = sound && vowelOf(list, sound);
  return vowel ? [[vowel.id, mark === 'right' ? 1 : heard]] : [];
});

/** The trainings that help with the sounds that were off: at most two. faults: these sounds, the surest first */
export const trainingsFor = (list, faults) => [...new Set(faults.map((sound) => vowelOf(list, sound)))].filter(Boolean).slice(0, 2);

/** The steps of a training: see how the vowel is made, hear the usual mistake, tell it from others, and say it. */
export function trainingOf({ id, pairs, say }, random = Math.random) {
  const which = shuffle([0, 1, Number(random() < 0.5)], random); // which word of each pair is heard: never the same side three times
  return [
    { do: 'mouth', vowel: id },
    { do: 'trap', vowel: id },
    ...pairs.map((options, i) => ({ do: 'hear', phrase: options[which[i]], options, vowel: id })),
    ...say.map((phrase) => ({ do: 'aloud', phrase, vowel: id })),
  ];
}

/** Two words that differ in one vowel only, and what it sounds like in each: "In *tu*, the vowel is like “ee” with round lips. In *tou[t]*, …" */
export function howBothSound(unit, words) {
  const boxes = words.map((id) => boxesOf(unit, id).flat().filter(({ silent }) => !silent).map(({ key }) => key));
  const sound = (key) => unit.letters[key].ipa;
  const [one, other] = boxes.map((keys, i) => keys.find((key) => !boxes[1 - i].some((its) => sound(its) === sound(key)))).map((key) => clue(unit.letters, key));
  return `In *${unit.phrases[words[0]].fr}*, the vowel is like ${one}. In *${unit.phrases[words[1]].fr}*, it is like ${other}.`;
}

/** Can a training that was begun earlier still be continued? Its words may have changed since then. */
export const stillFits = (session, vowel) => {
  const words = (steps) => JSON.stringify(steps.map(({ phrase, options, ...step }) => ({ ...step, words: options ?? phrase })));
  return words(session.steps) === words(trainingOf(vowel));
};

/** What was heard, added to what is remembered: { a: [when, [1, 'ø', 1]] }, the latest last. 1 is right. said: [['a', 'ø'], …] */
export function remembered(vowels, said, now = Date.now()) {
  const next = { ...vowels };
  for (const [id, heard] of said) next[id] = [now, [...(next[id]?.[1] ?? []), heard].slice(-KEPT)];
  return next;
}

/** How a vowel went lately: { right: 7, of: 10, all }, or null if nothing was heard yet. all: is that everything so far? */
export function lately(vowels, id) {
  const every = vowels[id]?.[1] ?? [];
  const tries = every.slice(-LATEST);
  return tries.length ? { right: tries.filter((heard) => heard === 1).length, of: tries.length, all: tries.length === every.length } : null;
}

/** The vowel to train now: the one that goes worst, if one does not go well, or else the one whose training is the longest ago. */
export function weakest(list, { vowels, lessons }) {
  const share = ({ id }) => {
    const { right, of } = lately(vowels, id) ?? { of: 0 };
    return of < ENOUGH ? 1 : right / of;
  };
  const first = (value) => [...list].sort((a, b) => value(a) - value(b))[0]; // of equal ones, the first in the list
  const weak = first(share);
  return share(weak) < WELL ? weak : first(({ id }) => lessons[`vowels/${id}`] ?? 0);
}
