// The course of a lesson: what comes next, and which exercises come back because the answer was wrong.
const MOST_RETURNS = 2; // after that, the phrase is left for another day

/** Cards that are read, not answered. */
export const isCard = (step) => ['meet', 'rule', 'sounds', 'watch', 'follow', 'mouth', 'trap'].includes(step.do);

export const begin = (id, steps, began = Date.now()) => ({ id, steps, began, queue: steps.map((_, index) => index), tries: steps.map(() => 0), first: 0 });

export const current = ({ steps, queue }) => steps[queue[0]];

/** Has this exercise come back? */
export const isReturning = ({ queue, tries }) => tries[queue[0]] > 0;

/**
 * The session after the current step. A wrong answer puts the exercise back at the end.
 * helped: the answer is right, but only after a hint, so it does not count as right first time.
 */
export function advance(session, right, helped = false) {
  const [index, ...rest] = session.queue;
  const tries = session.tries.map((count, position) => (position === index ? count + 1 : count));
  const returns = !right && tries[index] <= MOST_RETURNS;
  const first = session.first + (right && !helped && tries[index] === 1 && !isCard(session.steps[index]) ? 1 : 0);
  return { ...session, tries, first, queue: returns ? [...rest, index] : rest };
}

/**
 * A saved session, carried over to a lesson that has changed since then. What was done stays done, new steps take their place
 * among those that are still ahead, and what was wrong comes back after them.
 */
export function carry(session, steps) {
  const before = session.steps.map((step) => JSON.stringify(step));
  const from = steps.map((step) => { // where each step was. -1: it is new
    const at = before.indexOf(JSON.stringify(step));
    if (at >= 0) before[at] = null; // a lesson may have the same step twice
    return at;
  });
  const tries = from.map((at) => session.tries[at] ?? 0);
  const ahead = [...steps.keys()].filter((index) => !tries[index]);
  const returning = session.queue.filter((at) => session.tries[at]).map((at) => from.indexOf(at)).filter((index) => index >= 0);
  const kept = steps.filter((step, index) => tries[index] === 1 && !returning.includes(index) && !isCard(step)).length;
  return { ...session, steps, tries, queue: [...ahead, ...returning], first: Math.min(session.first, kept) }; // what is gone does not count
}

export const passed = ({ steps, queue }) => steps.length - queue.length;

/** "14 of 16 right first time". counts(step): was it marked at all? */
export const score = ({ steps, first }, counts = () => true) => ({ first, exercises: steps.filter((step) => !isCard(step) && counts(step)).length });
