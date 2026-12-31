// Puts French on the page, with the silent letters in pencil.
import { h } from './dom.js';
import { phrases, plain, segments, typeset } from './french.js';
import { aroundLetters } from './letters.js';

/** Marked French as a list of pieces, the silent letters in pencil. */
export const inPencil = (marked) => segments(typeset(marked)).map((piece) => (piece.silent ? h('span', { class: 'silent' }, piece.text) : piece.text));

/** French text. A screen reader hears the whole word; the pencil marking is only for the eye. */
export function french(marked, tag = 'span', props = {}) {
  const whole = plain(typeset(marked));
  if (whole === typeset(marked)) return h(tag, { lang: 'fr', ...props }, whole);
  return h(tag, { lang: 'fr', ...props }, h('span', { class: 'unseen' }, whole), h('span', { 'aria-hidden': 'true' }, inPencil(marked)));
}

/** The name of a unit, as a link or a heading shows it: "Unit 2: Je m’appelle…" */
export const unitName = ({ number, title }) => h('span', {}, `Unit ${number}: `, h('span', { lang: 'fr' }, typeset(title)));

/** An English explanation with its French examples. */
export const explain = (text) => phrases(text).map((piece) => piece.text ?? french(piece.french, 'b'));

/** The way to the training of a vowel: "Practise *a*" */
export const toTraining = ({ letters }, { id, sound }) => h('a', { class: 'to-training', href: `#/vowels/${id}` }, explain(`Practise *${letters[sound].write}*`));

/** Marked French in three pieces, of which the middle one stands out. */
function standingOut([before, these, after], tag, props) {
  return h(tag, { lang: 'fr', ...props },
    h('span', { class: 'unseen' }, plain(before + these + after)),
    h('span', { 'aria-hidden': 'true' }, inPencil(before), h('b', { class: 'these' }, inPencil(these)), inPencil(after)));
}

/** A phrase in which some letters stand out, by their name in the phonics table: "B(on)jour !" */
export const spelled = (unit, phrase, key, tag = 'span', props = {}) => standingOut(aroundLetters(unit, phrase, key), tag, props);

/** A phrase in which its last such part stands out: "Nous parl(ons)" */
export function withPart(marked, part) {
  const at = typeset(marked).lastIndexOf(typeset(part));
  return standingOut([typeset(marked).slice(0, at), typeset(part), typeset(marked).slice(at + part.length)], 'span', {});
}
