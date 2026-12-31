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

/** The way out of a listening task for someone without headphones on a train. Usually, the app then stays silent and asks something else. */
export const cannotListen = (lesson, act = lesson.mute) => h('button', { type: 'button', class: 'link', onclick: act }, 'I can’t listen now');

/** Mark something as right or wrong, with a sign for the eye and words for a screen reader. Never by colour alone. */
export function mark(element, right, words) {
  element.dataset.mark = right ? 'right' : 'wrong';
  element.append(icon(right ? 'tick' : 'cross'), h('span', { class: 'unseen' }, ` ${words}`));
}

/**
 * Options with one right answer, as native radio buttons.
 * show: what an option looks like: 'french' or 'meaning' for a phrase, 'text' if the option is an English answer itself, or a function that says it in English.
 * speak: an option is said aloud when it is picked.
 * voice(option): a speaker for it, which is only shown after the answer. French has one anyway.
 */
export function choices(lesson, ids, { show = 'french', speak = false, labelledby = 'question', voice } = {}) {
  const { unit } = lesson;
  const speaker = voice ?? (show === 'french' ? (id) => listenSmall(unit, id) : () => '');
  const looks = { french: (id) => french(entry(unit, id).fr), meaning: (id) => h('span', {}, entry(unit, id).en), text: (text) => h('span', {}, text) };
  const look = looks[show] ?? ((id) => h('span', {}, show(id)));
  let picked = null;
  const rows = shuffle(ids).map((id) => {
    const input = h('input', { type: 'radio', name: 'answer', value: id, onchange: () => {
      picked = id;
      if (speak && !lesson.quiet) say(unit, id);
      lesson.ready(true);
    } });
    return { id, input, row: h('div', { class: 'choice' }, h('label', {}, input, look(id))) };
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
        row.append(speaker(id));
      }
    },
  };
}
