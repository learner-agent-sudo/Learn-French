// Type what you hear, or, while sound is off, type the French for an English meaning.
import { covered } from '../boxes.js';
import { h } from '../dom.js';
import { listen } from '../sound.js';
import { checkSpelling } from '../spelling.js';
import { cannotListen, question } from './parts.js';

const LETTERS = [...'àâçéèêîôùûœ', '’', '-'];
const NAMES = { '’': 'apostrophe', '-': 'hyphen' };
let keysWanted = false; // the extra keys stay open or closed, as the last exercise left them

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
    type: 'text', class: 'written', placeholder: 'Type with your keyboard', 'aria-labelledby': 'question', 'aria-describedby': 'meaning', maxlength: 60, enterkeyhint: 'done',
    autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', // the phone must not correct what this app wants to check
    oninput: changed,
  });
  const insert = (letter) => {
    input.setRangeText(letter, input.selectionStart, input.selectionEnd, 'end');
    input.focus();
    changed();
  };
  const keys = h('div', { class: 'accents', id: 'accents', role: 'group', 'aria-label': 'Accents and signs' },
    LETTERS.map((letter) => h('button', { type: 'button', 'aria-label': NAMES[letter], onclick: () => insert(letter) }, letter)));
  const more = h('button', { type: 'button', class: 'link', 'aria-controls': 'accents', onclick: () => { showKeys(keys.hidden); bringUp(); } }, 'Need an accent, like é or ç?');
  const answer = h('div', { class: 'typed' }, input, more, keys);
  const top = quiet ? help && h('div', { class: 'listen' }, help) : sound.element; // while sound is off, the recording would give the answer away
  if (boxes) boxes.element.hidden = true;
  for (const part of [top, boxes?.element, more, keys]) part?.addEventListener('mousedown', (event) => event.preventDefault()); // the cursor and the phone's keyboard stay
  changed();
  showKeys(keysWanted);

  function changed() {
    input.lang = input.value ? 'fr' : 'en'; // the hint in an empty field is English
    lesson.ready(Boolean(input.value.trim()));
  }

  /** A row of letters looks like answers to choose from. So these keys only appear when they are asked for, or when one of them is needed. */
  function showKeys(yes) {
    keysWanted = yes;
    keys.hidden = !yes;
    more.setAttribute('aria-expanded', String(yes));
  }

  function open(yes) {
    boxes.element.hidden = !yes;
    help.setAttribute('aria-expanded', String(yes));
    bringUp();
  }

  /** The keyboard of a phone leaves little room. Keep the field and its keys in view above the buttons, and show the advice, if there is any. */
  function bringUp(advice = false) {
    const room = 8;
    const field = answer.getBoundingClientRect();
    const foot = document.querySelector('.lesson-foot').getBoundingClientRect(); // on a low screen, it is not fixed, and may be out of sight
    const hidden = Math.max(0, field.bottom + room - Math.min(foot.top, innerHeight), advice ? foot.bottom - innerHeight : 0);
    scrollBy(0, Math.min(hidden, field.top - room)); // but never past the field itself
  }

  return {
    as: quiet ? 'recall' : 'write',
    title: question(quiet ? 'Type this in French.' : 'Type what you hear.'),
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
        if (marks.some(({ kind, right }) => kind !== 'right' && LETTERS.includes(right.replace("'", '’')))) showKeys(true);
        return { verdict, notes, retry: true };
      }
      const right = verdict === 'right' && !gaveUp;
      helped ||= Boolean(boxes?.seen());
      if (right) input.readOnly = true;
      else if (gaveUp || far) answer.replaceChildren(typed && h('p', {}, `You wrote: ${typed}`));
      else answer.replaceChildren(h('p', { class: 'unseen' }, `You wrote: ${typed}`), corrected(marks));
      if (right) {
        more.remove();
        keys.remove();
      } else if (boxes) { // which letters write which sound? It stands under the correction, where all of it can be seen
        boxes.element.hidden = false;
        answer.after(boxes.element);
      }
      boxes?.reveal();
      help?.remove();
      return {
        verdict: right ? 'right' : 'wrong', helped, answer: phrase, notes: gaveUp ? [] : notes.slice(0, 3),
        results: { [phrase]: gaveUp || verdict === 'wrong' ? 0 : helped ? 0.5 : 1 },
      };
    },
    retry() {
      input.focus({ preventScroll: true });
      bringUp(true);
    },
  };
}
