// Write what you hear, or, while sound is off, write the French for an English meaning.
import { covered } from '../boxes.js';
import { h } from '../dom.js';
import { listen } from '../sound.js';
import { checkSpelling } from '../spelling.js';
import { cannotListen, question } from './parts.js';

const LETTERS = [...'àâçéèêîôùûœ', '’', '-'];
const NAMES = { '’': 'apostrophe', '-': 'hyphen' };

/** The answer with a teacher's corrections: wrong letters struck out, right ones written above. The notes say the same in words. */
function corrected(marks) {
  return h('p', { class: 'written correction', 'aria-hidden': 'true' }, marks.map(({ kind, typed, right }) => (kind === 'right' ? typed
    : h('span', { class: 'fix', 'data-kind': kind },
      typed && h('s', {}, typed.replace(' ', '\u00a0')),
      right && (right === ' ' ? h('b', { class: 'space' }, '\u00a0') : h('b', {}, right))))));
}

export function write({ phrase }, lesson) {
  const { unit, quiet } = lesson;
  const { fr, en } = unit.phrases[phrase];
  const boxes = covered(unit, phrase); // null for a word that breaks the rules
  const help = boxes && h('button', { type: 'button', class: 'button quiet', 'aria-expanded': 'false', onclick: () => open(boxes.element.hidden) }, 'Help');
  const sound = listen(unit, phrase, { follow: boxes?.light, more: help });
  let helped = false; // an accent or a sign was wrong at the first try
  const input = h('input', {
    type: 'text', class: 'written', lang: 'fr', 'aria-labelledby': 'question', 'aria-describedby': 'meaning', maxlength: 60, enterkeyhint: 'done',
    autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', // the phone must not correct what this app wants to check
    oninput: () => lesson.ready(Boolean(input.value.trim())),
  });
  const insert = (letter) => {
    input.setRangeText(letter, input.selectionStart, input.selectionEnd, 'end');
    input.focus();
    lesson.ready(true);
  };
  const keys = h('div', { class: 'accents', role: 'group', 'aria-label': 'Accents and signs' }, LETTERS.map((letter) => h('button', {
    type: 'button', 'aria-label': NAMES[letter],
    onmousedown: (event) => event.preventDefault(), // keeps the cursor, and the phone's keyboard, where they are
    onclick: () => insert(letter),
  }, letter)));
  const answer = h('div', { class: 'typed' }, input, keys);
  const top = quiet ? help && h('div', { class: 'listen' }, help) : sound.element; // while sound is off, the recording would give the answer away
  if (boxes) boxes.element.hidden = true;
  for (const part of [top, boxes?.element]) part?.addEventListener('mousedown', (event) => event.preventDefault()); // here too, the keyboard stays open

  function open(yes) {
    boxes.element.hidden = !yes;
    help.setAttribute('aria-expanded', String(yes));
    input.scrollIntoView({ block: 'nearest' });
  }

  return {
    as: quiet ? 'recall' : 'write',
    title: question(quiet ? 'Write this in French.' : 'Write what you hear.'),
    body: [top, h('p', { class: 'meaning', id: 'meaning' }, en), boxes?.element, answer, !quiet && cannotListen(lesson)],
    skip: true,
    start() {
      input.focus({ preventScroll: true });
      if (!quiet) sound.play();
    },
    check(gaveUp) {
      const typed = input.value.trim();
      const { verdict, marks, notes, far } = checkSpelling(typed, fr, unit);
      if (verdict === 'nearly' && !helped && !gaveUp) {
        helped = true;
        return { verdict, notes, retry: true };
      }
      const right = verdict === 'right' && !gaveUp;
      helped ||= Boolean(boxes?.seen());
      if (right) input.readOnly = true;
      else if (gaveUp || far) answer.replaceChildren(typed && h('p', {}, `You wrote: ${typed}`));
      else answer.replaceChildren(h('p', { class: 'unseen' }, `You wrote: ${typed}`), corrected(marks));
      if (right) keys.remove();
      else if (boxes) { // which letters write which sound? It stands under the correction, and all of it can be seen now
        boxes.reveal();
        boxes.element.hidden = false;
        answer.after(boxes.element);
      }
      help?.remove();
      return {
        verdict: right ? 'right' : 'wrong', helped, answer: phrase, notes: gaveUp ? [] : notes.slice(0, 3),
        results: { [phrase]: gaveUp || verdict === 'wrong' ? 0 : helped ? 0.5 : 1 },
      };
    },
    retry: () => input.focus(),
  };
}
