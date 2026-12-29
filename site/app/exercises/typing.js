// A field to type French in, with extra keys for accents and signs, and the correction that takes its place.
import { h } from '../dom.js';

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

/** A tap on these parts leaves the cursor where it is, so that the keyboard of a phone stays open. */
export const keepCursor = (...parts) => {
  for (const part of parts) part?.addEventListener('mousedown', (event) => event.preventDefault());
};

/** describedby: the id of what tells the learner what to type. changed(text): runs whenever the text changes. */
export function typing(lesson, { describedby, changed = () => {} }) {
  const input = h('input', {
    type: 'text', class: 'written', placeholder: 'Type with your keyboard', 'aria-labelledby': 'question', 'aria-describedby': describedby, maxlength: 60, enterkeyhint: 'done',
    autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', // the phone must not correct what this app wants to check
    oninput: update,
  });
  const insert = (letter) => {
    input.setRangeText(letter, input.selectionStart, input.selectionEnd, 'end');
    input.focus();
    update();
  };
  const keys = h('div', { class: 'accents', id: 'accents', role: 'group', 'aria-label': 'Accents and signs' },
    LETTERS.map((letter) => h('button', { type: 'button', 'aria-label': NAMES[letter], onclick: () => insert(letter) }, letter)));
  const more = h('button', { type: 'button', class: 'link', 'aria-controls': 'accents', onclick: () => { showKeys(keys.hidden); bringUp(); } }, 'Need an accent, like é or ç?');
  const element = h('div', { class: 'typed' }, input, more, keys);
  keepCursor(more, keys);
  update();
  showKeys(keysWanted);

  function update() {
    input.lang = input.value ? 'fr' : 'en'; // the hint in an empty field is English
    lesson.ready(Boolean(input.value.trim()));
    changed(input.value);
  }

  /** A row of letters looks like answers to choose from. So these keys only appear when they are asked for, or when one of them is needed. */
  function showKeys(yes) {
    keysWanted = yes;
    keys.hidden = !yes;
    more.setAttribute('aria-expanded', String(yes));
  }

  /** The keyboard of a phone leaves little room. Keep the field and its keys in view above the buttons, and show the advice, if there is any. */
  function bringUp(advice = false) {
    const room = 8;
    const field = element.getBoundingClientRect();
    const foot = document.querySelector('.lesson-foot').getBoundingClientRect(); // on a low screen, it is not fixed, and may be out of sight
    const hidden = Math.max(0, field.bottom + room - Math.min(foot.top, innerHeight), advice ? foot.bottom - innerHeight : 0);
    scrollBy(0, Math.min(hidden, field.top - room)); // but never past the field itself
  }

  return {
    element,
    bringUp,
    text: () => input.value.trim(),
    focus: () => input.focus({ preventScroll: true }),
    /** A small slip, which the learner may correct: offer the extra keys if one of them is needed. */
    slip(marks) {
      if (marks.some(({ kind, right }) => kind !== 'right' && LETTERS.includes(right.replace("'", '’')))) showKeys(true);
    },
    /** After a small slip: back to the field, with the advice in view. */
    retry() {
      input.focus({ preventScroll: true });
      bringUp(true);
    },
    /** The answer is final. A wrong one is replaced by its correction; plain: the letters are not compared, because it is too different. */
    settle({ right, marks, plain }) {
      const typed = input.value.trim();
      if (right) {
        input.readOnly = true;
        more.remove();
        keys.remove();
      } else if (plain) element.replaceChildren(typed && h('p', {}, `You wrote: ${typed}`));
      else element.replaceChildren(h('p', { class: 'unseen' }, `You wrote: ${typed}`), corrected(marks));
    },
  };
}
