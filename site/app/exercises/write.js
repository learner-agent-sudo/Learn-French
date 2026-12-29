// Type what you hear, or write the French for an English meaning from memory.
import { covered } from '../boxes.js';
import { h } from '../dom.js';
import { firstLetters } from '../french.js';
import { groupsIn } from '../letters.js';
import { listen, say } from '../sound.js';
import { checkSpelling } from '../spelling.js';
import { cannotListen, question } from './parts.js';
import { keepCursor, typing } from './typing.js';

/** Many meanings can be said in more than one way. With the first letters, it is clear which one the app wants. */
function begins(fr) {
  const letters = firstLetters(fr);
  return h('p', { id: 'begins', class: 'begins' }, 'First letters: ',
    h('span', { class: 'unseen', lang: 'fr' }, letters.replaceAll('_', '')), h('span', { lang: 'fr', 'aria-hidden': 'true' }, letters));
}

/** heard: true for a dictation, false for writing from memory. */
function typed({ phrase }, lesson, heard) {
  const { unit } = lesson;
  const { fr, en } = unit.phrases[phrase];
  const boxes = covered(unit, phrase, heard); // null for a word that breaks the rules
  const help = boxes && h('button', { type: 'button', class: 'button quiet', 'aria-expanded': 'false', onclick: () => open(boxes.element.hidden) }, 'Help');
  const sound = heard && listen(unit, phrase, { follow: boxes?.light, more: help });
  const field = typing(lesson, { describedby: heard ? 'meaning' : 'meaning begins' });
  const buttons = heard ? sound.element : help && h('div', { class: 'listen' }, help); // from memory, the recording would give the answer away
  const meaning = h('p', { class: 'meaning', id: 'meaning' }, en);
  let helped = false; // an accent or a sign was wrong at the first try
  if (boxes) boxes.element.hidden = true;
  keepCursor(buttons, boxes?.element);

  function open(yes) {
    boxes.element.hidden = !yes;
    help.setAttribute('aria-expanded', String(yes));
    field.bringUp();
  }

  return {
    as: heard ? 'write' : 'recall',
    title: question(heard ? 'Type what you hear.' : 'Type this in French.'),
    body: heard ? [buttons, meaning, boxes?.element, field.element, cannotListen(lesson)] : [meaning, begins(fr), buttons, boxes?.element, field.element],
    skip: true,
    start() {
      field.focus();
      if (heard) sound.play();
    },
    check(gaveUp) {
      const { verdict, marks, notes, far } = checkSpelling(field.text(), fr, { groups: groupsIn(unit, phrase), variants: unit.variants });
      if (verdict === 'nearly' && !helped && !gaveUp) {
        helped = true;
        field.slip(marks);
        return { verdict, notes, retry: true };
      }
      const right = verdict === 'right' && !gaveUp;
      helped ||= Boolean(boxes?.used());
      field.settle({ right, marks, plain: gaveUp || far });
      if (!right && boxes) { // which letters write which sound? It stands under the correction, where all of it can be seen
        boxes.element.hidden = false;
        field.element.after(boxes.element);
      }
      boxes?.reveal();
      help?.remove();
      if (!heard && !lesson.quiet) say(unit, phrase);
      return {
        verdict: right ? 'right' : 'wrong', helped, answer: phrase, notes: gaveUp ? [] : notes.slice(0, 3),
        results: { [phrase]: gaveUp || verdict === 'wrong' ? 0 : helped ? 0.5 : 1 },
      };
    },
    retry: field.retry,
  };
}

/** Type what you hear. While sound is off, write it from memory. */
export const write = (step, lesson) => typed(step, lesson, !lesson.quiet);

/** Write it from memory. */
export const recall = (step, lesson) => typed(step, lesson, false);
