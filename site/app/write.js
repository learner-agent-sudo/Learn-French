// Puts French on the page, with the silent letters in pencil.
import { h } from './dom.js';
import { phrases, plain, segments } from './french.js';

/** French text. A screen reader hears the whole word; the pencil marking is only for the eye. */
export function french(marked, tag = 'span', props = {}) {
  const pieces = segments(marked);
  if (!pieces.some((piece) => piece.silent)) return h(tag, { lang: 'fr', ...props }, plain(marked));
  return h(tag, { lang: 'fr', ...props },
    h('span', { class: 'unseen' }, plain(marked)),
    h('span', { 'aria-hidden': 'true' }, pieces.map((piece) => (piece.silent ? h('span', { class: 'silent' }, piece.text) : piece.text))));
}

/** An English explanation with its French examples. */
export const explain = (text) => phrases(text).map((piece) => piece.text ?? french(piece.french, 'b'));
