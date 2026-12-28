// The course of a lesson: what comes next, and which exercises come back because the answer was wrong.
const MOST_RETURNS = 2; // after that, the phrase is left for another day

/** Cards that are read, not answered. */
export const isCard = (step) => ['meet', 'rule', 'sounds', 'watch'].includes(step.do);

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

export const passed = ({ steps, queue }) => steps.length - queue.length;

/** "14 of 16 right first time" */
export const score = ({ steps, first }) => ({ first, exercises: steps.filter((step) => !isCard(step)).length });
