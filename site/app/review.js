// The memory review: questions about what finished lessons have taught, on the day when each thing is about to be forgotten.
import { resumeReview } from './course.js';
import { h } from './dom.js';
import { anotherLook, lastScreen } from './finish.js';
import { begunUnits, unitInUse } from './library.js';
import { dayOf } from './memory.js';
import { player } from './player.js';
import { daysToNext, reviewOf } from './questions.js';
import { begin, score } from './session.js';
import { progress, save } from './store.js';
import { explain } from './write.js';

const ADDRESS = '#/review';
const PER_MINUTE = 3; // questions, as in the unit check

const count = (number, thing) => `${number} ${thing}${number === 1 ? '' : 's'}`;
const minutes = (questions) => count(Math.ceil(questions / PER_MINUTE), 'minute');

/** The review that was begun today, or a new one. Null if there is nothing to ask. */
function sessionOf(units) {
  const begun = resumeReview(progress().review, units);
  if (begun) return begun;
  const { steps } = reviewOf(units, progress());
  return steps.length ? { ...begin('review', steps), day: dayOf(Date.now()) } : null;
}

/** When the next questions come. Only for a day that has no more of them. */
function nextOnes(units) {
  const days = daysToNext(units, progress());
  return days ? `The next questions come ${days === 1 ? 'tomorrow' : `in ${days} days`}.` : '';
}

const whatItIs = ({ name, title }) => h('span', {}, `${name}: `, explain(title));

/** Why there is nothing to ask now. */
const nothingNow = (units) => (units.length ? `Nothing to repeat today. ${nextOnes(units)}` : 'It opens after your first lesson, and brings back what you are about to forget.');

/** The card on the first screen. It fills itself once the lessons are read, so that the first screen need not wait for all of them. */
export function reviewCard() {
  const text = h('p', { class: 'late' }, 'Looking for today’s questions…');
  const card = h('section', { class: 'card', 'aria-labelledby': 'memory' }, h('div', {}, h('h2', { id: 'memory' }, 'Memory review'), text));
  const say = (words) => { text.className = ''; text.textContent = words; };

  begunUnits().then((units) => {
    const session = sessionOf(units);
    if (!session) return say(nothingNow(units));
    const { length: left } = session.queue;
    const begun = session === progress().review;
    say(begun ? `${count(left, 'question')} left, about ${minutes(left)}` : `${count(left, 'question')}, about ${minutes(left)}`);
    card.dataset.due = '';
    return card.append(h('a', { class: 'button', href: ADDRESS, 'aria-label': begun ? 'Continue the memory review' : null }, begun ? 'Continue' : 'Review'));
  }).catch(() => say('It could not be loaded. Check your internet connection, then reload the page.'));
  return card;
}

/** The page itself. */
export async function review() {
  const [units, { next: lesson }] = await Promise.all([begunUnits(), unitInUse()]);
  const session = sessionOf(units);
  if (!session) {
    return {
      title: 'Memory review',
      page: h('article', { class: 'sheet' },
        h('a', { href: '#/' }, 'Back to your units'),
        h('h1', {}, 'Memory review'),
        h('p', {}, nothingNow(units)),
        h('p', {}, h('a', { class: 'button', href: lesson.address }, whatItIs(lesson)))),
    };
  }
  const keep = (now) => save({ review: now });
  const { page, play, shown } = player({
    session, keep, finish, name: 'review', back: '#/',
    unitOf: (step) => units.find(({ id }) => id === step.unit),
  });

  /** The last screen: the score, when the next questions come, what deserves another look, and then more questions or a lesson. */
  function finish({ began, ...now }) {
    const { first, exercises } = score(now);
    save({ review: null });
    const more = sessionOf(units);
    return lastScreen({
      name: 'Memory review',
      score: `${first} of ${count(exercises, 'question')} right first time.`,
      sections: [h('p', {}, more ? 'More is waiting. You can go on now, or tomorrow.' : nextOnes(units)), anotherLook(units, began)],
      next: [
        more && h('button', { type: 'button', class: 'button', onclick: () => { keep(more); play(more); } }, count(more.steps.length, 'more question')),
        h('a', { class: more ? 'button quiet' : 'button', href: lesson.address }, whatItIs(lesson)),
        h('a', { href: '#/' }, 'Back to your units'),
      ],
    });
  }

  keep(session);
  return { title: 'Memory review', page, shown };
}
