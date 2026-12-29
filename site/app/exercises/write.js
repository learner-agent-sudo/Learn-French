// Type what you hear, or, while sound is off, type the French for an English meaning.
import { covered } from '../boxes.js';
import { h } from '../dom.js';
import { groupsIn } from '../letters.js';
import { listen } from '../sound.js';
import { checkSpelling } from '../spelling.js';
import { cannotListen, question } from './parts.js';
import { keepCursor, typing } from './typing.js';

export function write({ phrase }, lesson) {
  const { unit, quiet } = lesson;
  const { fr, en } = unit.phrases[phrase];
  const boxes = covered(unit, phrase); // null for a word that breaks the rules
  const help = boxes && h('button', { type: 'button', class: 'button quiet', 'aria-expanded': 'false', onclick: () => open(boxes.element.hidden) }, 'Help');
  const sound = listen(unit, phrase, { follow: boxes?.light, more: help });
  const field = typing(lesson, { describedby: 'meaning' });
  const top = quiet ? help && h('div', { class: 'listen' }, help) : sound.element; // while sound is off, the recording would give the answer away
  let helped = false; // an accent or a sign was wrong at the first try
  if (boxes) boxes.element.hidden = true;
  keepCursor(top, boxes?.element);

  function open(yes) {
    boxes.element.hidden = !yes;
    help.setAttribute('aria-expanded', String(yes));
    field.bringUp();
  }

  return {
    as: quiet ? 'recall' : 'write',
    title: question(quiet ? 'Type this in French.' : 'Type what you hear.'),
    body: [top, h('p', { class: 'meaning', id: 'meaning' }, en), boxes?.element, field.element, !quiet && cannotListen(lesson)],
    skip: true,
    start() {
      field.focus();
      if (!quiet) sound.play();
    },
    check(gaveUp) {
      const { verdict, marks, notes, far } = checkSpelling(field.text(), fr, { groups: groupsIn(unit, phrase), variants: unit.variants });
      if (verdict === 'nearly' && !helped && !gaveUp) {
        helped = true;
        field.slip(marks);
        return { verdict, notes, retry: true };
      }
      const right = verdict === 'right' && !gaveUp;
      helped ||= Boolean(boxes?.seen());
      field.settle({ right, marks, plain: gaveUp || far });
      if (!right && boxes) { // which letters write which sound? It stands under the correction, where all of it can be seen
        boxes.element.hidden = false;
        field.element.after(boxes.element);
      }
      boxes?.reveal();
      help?.remove();
      return {
        verdict: right ? 'right' : 'wrong', helped, answer: phrase, notes: gaveUp ? [] : notes.slice(0, 3),
        results: { [phrase]: gaveUp || verdict === 'wrong' ? 0 : helped ? 0.5 : 1 },
      };
    },
    retry: field.retry,
  };
}
