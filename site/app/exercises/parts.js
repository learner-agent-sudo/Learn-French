// Parts that several exercises share.
import { h } from '../dom.js';
import { entry, phrasesIn } from '../french.js';
import { icon } from '../icons.js';
import { shuffle } from '../practice.js';
import { listenSmall, say } from '../sound.js';
import { french } from '../write.js';

/** The question of an exercise is the heading of the screen. */
export const question = (...children) => h('h1', { id: 'question' }, ...children);

/** The same score for every phrase that a line contains. */
export const scores = (unit, id, score) => Object.fromEntries(phrasesIn(unit, id).map((phrase) => [phrase, score]));

/** The way out of a listening task for someone without headphones on a train. */
export const cannotListen = (lesson) => h('button', { type: 'button', class: 'link', onclick: lesson.mute }, 'I can’t listen now');

/** Mark something as right or wrong, with a sign for the eye and words for a screen reader. Never by colour alone. */
export function mark(element, right, words) {
  element.dataset.mark = right ? 'right' : 'wrong';
  element.append(icon(right ? 'tick' : 'cross'), h('span', { class: 'unseen' }, ` ${words}`));
}

/**
 * Options with one right answer, as native radio buttons.
 * inEnglish: the options are meanings. speak: an option is said aloud when it is picked.
 */
export function choices(lesson, ids, { inEnglish = false, speak = false, labelledby = 'question' } = {}) {
  const { unit } = lesson;
  let picked = null;
  const rows = shuffle(ids).map((id) => {
    const { fr, en } = entry(unit, id);
    const input = h('input', { type: 'radio', name: 'answer', value: id, onchange: () => {
      picked = id;
      if (speak && !lesson.quiet) say(unit, id);
      lesson.ready(true);
    } });
    return { id, input, row: h('div', { class: 'choice' }, h('label', {}, input, inEnglish ? h('span', {}, en) : french(fr))) };
  });
  return {
    element: h('div', { class: 'choices', role: 'radiogroup', 'aria-labelledby': labelledby }, rows.map(({ row }) => row)),
    picked: () => picked,
    /** After the answer: show what was right, and let the learner compare how the options sound. */
    reveal(answer) {
      for (const { id, input, row } of rows) {
        input.disabled = true;
        if (id === answer) mark(row, true, 'Right answer');
        else if (id === picked) mark(row, false, 'Your answer');
        if (!inEnglish) row.append(listenSmall(unit, id));
      }
    },
  };
}
