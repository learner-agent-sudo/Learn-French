// A lesson, or another part of a unit: what it plays, and its last screen.
import { inShort } from './coach.js';
import { nextPart, parts, resume, stepsOf } from './course.js';
import { h } from './dom.js';
import { film } from './film.js';
import { anotherLook, lastScreen } from './finish.js';
import { player } from './player.js';
import { begin, score } from './session.js';
import { listenSmall } from './sound.js';
import { progress, save, turnTo, unfinished } from './store.js';
import { trainingsFor } from './training.js';
import { video } from './video.js';
import { explain, toTraining, unitName } from './write.js';

/** hears: can the app hear the learner? See listener.js. */
export function lesson(unit, part, { hears = false } = {}) {
  const about = parts(unit, progress()).find((item) => item.part === part);
  const afresh = () => begin(about.id, stepsOf(unit, part, progress()));
  const session = resume(unfinished(about.id), unit, part) ?? afresh();
  turnTo(session);
  const scenes = part === 'conversation' ? film(unit) : undefined;
  const { page, play, shown } = player({
    session, hears, finish, name: 'lesson', back: `#/unit/${unit.id}`,
    above: part === 'watch' ? [video(unit.watch.video)] : scenes && [scenes.element, scenes.by], film: scenes,
    unitOf: () => unit,
    keep: (now) => save({ session: now }),
  });

  /** The last screen: the score, what deserves another look, and what comes next. */
  function finish({ id, began, faults = [], ...session }) {
    const heard = progress().log.some(([when, , kind]) => when >= began && kind === 'aloud');
    const { first, exercises } = score(session, (step) => heard || !['aloud', 'reply'].includes(step.do)); // without the listener, what was said is not marked
    const sounds = inShort(unit, faults);
    save({ session: null, lessons: { ...progress().lessons, [id]: Date.now() } });
    const next = nextPart(parts(unit, progress()));
    return lastScreen({
      name: about.name,
      score: exercises ? `${first} of ${exercises} exercises right first time.` : 'Nothing was marked this time, so there is no score.',
      sections: [
        sounds.length > 0 && h('section', { 'aria-labelledby': 'sounds' },
          h('h2', { id: 'sounds' }, 'Your sounds to practise'),
          h('ul', { class: 'sounds-left' }, sounds.map(({ sound = '', advice, example }) => h('li', {}, listenSmall(unit, example),
            h('div', {}, h('p', {}, explain(advice)), trainingsFor(unit.vowels, [sound]).map((vowel) => toTraining(unit, vowel))))))),
        anotherLook([unit], began),
      ],
      next: [
        next.part !== part ? h('a', { class: 'button', href: next.address }, h('span', {}, `${next.name}: `, next.part === 'check' ? '12 mixed questions' : explain(next.title)))
          : unit.next && h('a', { class: 'button', href: `#/unit/${unit.next.id}` }, unitName(unit.next)),
        next.part === part && h('button', { type: 'button', class: unit.next ? 'button quiet' : 'button', onclick: restart }, 'Practise again'),
        h('a', { href: `#/unit/${unit.id}` }, 'Back to the unit'),
      ],
    });
  }

  function restart() {
    const session = afresh();
    save({ session });
    play(session);
  }

  return { title: `${about.name}: ${about.title}`, page, shown };
}
