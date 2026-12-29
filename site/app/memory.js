// How well something is remembered, and when it should come back. The method is FSRS-6 with its standard settings, as published by
// Open Spaced Repetition: see specs/0005-memory-review.md. The tests compare it with their own program.
//
// A memory is [stability, difficulty, when it was last asked].
//   stability   the number of days after which the chance to still know it has fallen to 90%
//   difficulty  from 1 (easy) to 10 (hard)

const W = [0.212, 1.2931, 2.3065, 8.2956, 6.4133, 0.8334, 3.0194, 0.001, 1.8722, 0.1666, 0.796, 1.4835, 0.0614, 0.2629, 1.6483, 0.6014, 1.8729, 0.5425, 0.0912, 0.0658, 0.1542];
const FACTOR = 0.9 ** (-1 / W[20]) - 1;
const [WRONG, HELPED, RIGHT, EASY] = [1, 2, 3, 4]; // the four grades of the method. This app never gives the last one.

const within = (low, high, value) => Math.min(high, Math.max(low, value));
const short = (value) => Number(value.toFixed(4)); // enough to be exact to the day, and the saved progress stays small

/** Which day it is where the learner is, counted from 1970. What was learned in the evening can come back the next morning. */
export function dayOf(time) {
  const date = new Date(time);
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000;
}

/** The chance (0 to 1) that something is still known so many days after it was last asked. */
export const chance = ([stability], days) => (1 + (FACTOR * days) / stability) ** -W[20];

const difficultyAtFirst = (grade) => W[4] - Math.exp((grade - 1) * W[5]) + 1;

/** The memory after an answer. score: 0 (wrong), 0.5 (right after a hint) or 1 (right). memory: what it was before, if there was one. */
export function learn(memory, score, now) {
  const grade = [WRONG, HELPED, RIGHT][score * 2];
  if (!memory) return [W[grade - 1], short(within(1, 10, difficultyAtFirst(grade))), now];
  const [stability, difficulty, last] = memory;
  const days = Math.max(0, dayOf(now) - dayOf(last));
  const forgotten = 1 - chance(memory, days);
  let next;
  if (days === 0) { // again on the same day: that adds little
    const change = stability ** -W[19] * Math.exp(W[17] * (grade - 3 + W[18]));
    next = stability * (grade === WRONG ? change : Math.max(1, change));
  } else if (grade === WRONG) {
    next = Math.min(stability / Math.exp(W[17] * W[18]), W[11] * difficulty ** -W[12] * ((stability + 1) ** W[13] - 1) * Math.exp(forgotten * W[14]));
  } else { // the more it was about to be forgotten, the more a right answer strengthens it
    next = stability * (1 + Math.exp(W[8]) * (11 - difficulty) * stability ** -W[9] * (Math.exp(forgotten * W[10]) - 1) * (grade === HELPED ? W[15] : 1));
  }
  const harder = difficulty - (W[6] * (grade - 3) * (10 - difficulty)) / 9;
  return [short(within(0.001, 36500, next)), short(within(1, 10, W[7] * difficultyAtFirst(EASY) + (1 - W[7]) * harder)), now];
}

/** The day on which something should be asked again: when the chance to know it falls to 90%, but not on the same day. */
export const dueDay = ([stability, , last]) => dayOf(last) + Math.max(1, Math.round(stability));

/**
 * All memories after some answers: { "01-bonjour/salut": memory, "letters/ou": memory }. log: the answers, oldest first, as store.js keeps them.
 * An answer that is not newer than the memory is already in it. Reading aloud does not count: whoever says a phrase well may not know what it means.
 */
export function remember(memories, log) {
  const next = { ...memories };
  for (const [time, name, exercise, score] of log) {
    if (exercise !== 'aloud' && !(time <= next[name]?.[2])) next[name] = learn(next[name], score, time);
  }
  return next;
}
