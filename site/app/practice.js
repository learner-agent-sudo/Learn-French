// Makes mixed exercises from the phrases of a unit, weakest phrases first.
import { segments } from './french.js';
import { isTaught } from './letters.js';

const LENGTH = 12;
const RECENT = 5; // answers that count when judging how well a phrase is known

export function shuffle(list, random = Math.random) {
  const result = [...list];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/**
 * 0 (never right lately) to 1 (always right lately). A phrase that was never tested counts as weak.
 * Reading aloud does not count: whoever says a phrase well may not know what it means or how to write it.
 */
export function strength(log, phrase) {
  const recent = log.filter((entry) => entry[1] === phrase && entry[2] !== 'aloud').slice(-RECENT);
  return recent.length ? recent.reduce((sum, entry) => sum + entry[3], 0) / recent.length : 0.4;
}

const makers = {
  choose: (unit, id, random) => {
    const wrong = shuffle(unit.phrases[id].mix, random).slice(0, 2);
    const why = Object.fromEntries(wrong.map((other) => [other, `*${unit.phrases[other].fr}* means “${unit.phrases[other].en}”`]));
    return { do: 'choose', ask: unit.phrases[id].when, options: shuffle([id, ...wrong], random), answer: id, why };
  },
  mean: (unit, id, random) => {
    const { like, near } = unit.phrases[id];
    const clear = Object.keys(unit.phrases).filter((other) => other !== id && !like.includes(other));
    // wrong meanings are the most useful when they belong to phrases that sound alike
    const wrong = [...clear.filter((other) => near.includes(other)), ...shuffle(clear.filter((other) => !near.includes(other)), random)].slice(0, 2);
    return { do: 'mean', phrase: id, options: shuffle([id, ...wrong], random) };
  },
  hear: (unit, id, random) => {
    const { near } = unit.phrases[id];
    const others = shuffle(Object.keys(unit.phrases).filter((other) => other !== id && !near.includes(other)), random);
    return { do: 'hear', phrase: id, options: shuffle([id, near[0], others[0]], random) };
  },
  write: (unit, id) => (isTaught(unit, id) ? { do: 'write', phrase: id } : null),
  silent: (unit, id) => (segments(unit.phrases[id].fr).some((piece) => piece.silent) ? { do: 'silent', phrase: id } : null),
};

/** The reading task that replaces a listening task while the learner cannot listen. */
export const meaningOf = (unit, id, random = Math.random) => makers.mean(unit, id, random);

/** A mixed check of a unit: each phrase at most once, with the kinds of exercise spread evenly. */
export function unitCheck(unit, log, random = Math.random) {
  const phrases = shuffle(Object.keys(unit.phrases), random)
    .sort((a, b) => strength(log, `${unit.id}/${a}`) - strength(log, `${unit.id}/${b}`)).slice(0, LENGTH);
  const used = Object.fromEntries(Object.keys(makers).map((kind) => [kind, 0]));
  let last = '';
  return shuffle(phrases, random).map((id) => {
    const kinds = shuffle(Object.keys(makers), random).sort((a, b) => used[a] - used[b] + (a === last ? 9 : 0) - (b === last ? 9 : 0));
    for (const kind of kinds) {
      const step = makers[kind](unit, id, random);
      if (!step) continue;
      used[kind] += 1;
      last = kind;
      return step;
    }
    throw new Error(`No exercise can be made for ${id}`);
  });
}
