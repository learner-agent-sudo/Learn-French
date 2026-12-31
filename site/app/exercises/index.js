// All kinds of steps a lesson can have. Each one is a function (step, lesson) that returns what player.js needs:
//   title      the heading, which asks the question
//   body       everything under it
//   label      a word above the heading (optional)
//   start()    runs once the step is on the screen: starts the sound, moves the cursor (optional)
//   check()    judges the answer. Cards that only teach have none
//   skip       true: offer an "I don't know" button, which calls check(true)
//   byItself   true: the exercise ends by itself, so there is no "Check" button
//   foot       its own buttons, to stand where "Check" is (optional)
//   again()    starts the same task once more, after a result that allows it
//   next()     goes on with a conversation after a reply
//   retry()    returns to the answer after a small slip
//   as         the name under which the answers are logged, when it is not the step's own
// check() returns { verdict: 'right' | 'nearly' | 'wrong' | 'again' | null, tally, notes, results: { phrase or 'letters/ou': 0 | 0.5 | 1 }, answer, helped, retry, again, faults, more, done, vowels, train }.
import { meaningOf } from '../practice.js';
import { aloud } from './aloud.js';
import { build } from './build.js';
import { meet, rule, watch } from './cards.js';
import { follow } from './follow.js';
import { form } from './form.js';
import { match } from './match.js';
import { choose, gap, grasp, hear, mean, missing, says } from './pick.js';
import { reply } from './reply.js';
import { silent } from './silent.js';
import { sort } from './sort.js';
import { fill, sounds } from './sounds.js';
import { talk } from './talk.js';
import { mouth, trap } from './vowel.js';
import { recall, write } from './write.js';

const KINDS = { meet, rule, sounds, watch, follow, hear, mean, choose, gap, form, grasp, match, silent, boxes: fill, missing, says, build, sort, write, recall, talk, aloud, reply, mouth, trap };

/** Steps that become another task while sound is off: listening becomes reading, and dictation becomes translation. In a vowel training, only the ear can answer. */
export const changesWithSound = (step) => (step.do === 'hear' && !step.vowel) || step.do === 'write';

/** lesson: { unit, hears, returning, film, quiet, ready(yes), finish(), skip(), mute() }. quiet can change while the step is on the screen. */
export function open(step, lesson) {
  if (step.film) lesson.film.show(step);
  const task = step.do === 'hear' && !step.vowel && lesson.quiet ? meaningOf(lesson.unit, step) : step;
  return { as: task.do, ...KINDS[task.do](task, lesson) };
}
