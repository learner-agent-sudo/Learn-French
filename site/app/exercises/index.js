// All kinds of steps a lesson can have. Each one is a function (step, lesson) that returns what the player in lesson.js needs:
//   title      the heading, which asks the question
//   body       everything under it
//   label      a word above the heading (optional)
//   start()    runs once the step is on the screen: starts the sound, moves the cursor (optional)
//   check()    judges the answer. Cards that only teach have none
//   skip       true: offer an "I don't know" button, which calls check(true)
//   byItself   true: the exercise ends by itself, so there is no "Check" button
//   next()     goes on with a conversation after a reply
//   retry()    returns to the answer after a small slip
//   as         the name under which the answers are logged, when it is not the step's own
// check() returns { verdict: 'right' | 'nearly' | 'wrong', notes, results: { phrase: 0 | 0.5 | 1 }, answer, helped, retry, more, done }.
import { meaningOf } from '../practice.js';
import { build } from './build.js';
import { meet, rule, watch } from './cards.js';
import { match } from './match.js';
import { choose, gap, grasp, hear, mean } from './pick.js';
import { silent } from './silent.js';
import { sort } from './sort.js';
import { talk } from './talk.js';
import { write } from './write.js';

const KINDS = { meet, rule, watch, hear, mean, choose, gap, grasp, match, silent, build, sort, write, talk };

/** Steps that become another task while sound is off: listening becomes reading, and dictation becomes translation. */
export const changesWithSound = (step) => step.do === 'hear' || step.do === 'write';

/** lesson: { unit, quiet, ready(yes), finish(), mute() }. quiet can change while the step is on the screen. */
export function open(step, lesson) {
  const task = step.do === 'hear' && lesson.quiet ? meaningOf(lesson.unit, step.phrase) : step;
  return { as: task.do, ...KINDS[task.do](task, lesson) };
}
