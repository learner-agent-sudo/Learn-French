// Grammar by hand: type the word that is missing in a sentence, such as the right form of a verb.
import { h } from '../dom.js';
import { entry, plain, typeset } from '../french.js';
import { groupsIn } from '../letters.js';
import { say } from '../sound.js';
import { checkSpelling } from '../spelling.js';
import { otherForm } from '../verbs.js';
import { explain, french } from '../write.js';
import { question } from './parts.js';
import { typing } from './typing.js';

/** hide: the missing word, in marked French. hint: which word it is a form of. because: the rule, shown after a wrong answer. */
export function form({ line, hide, hint, because }, lesson) {
  const { unit } = lesson;
  const { fr, en } = entry(unit, line);
  const [before, after] = typeset(fr).split(typeset(hide));
  const hole = h('span', { class: 'gap' });
  const field = typing(lesson, { describedby: 'meaning sentence hint', changed: (text) => {
    hole.replaceChildren(text.trim() ? h('span', { lang: 'fr' }, text) : h('span', { class: 'unseen', lang: 'en' }, 'gap'), text.trim() ? '' : '\u00a0');
  } });
  let helped = false; // an accent or a sign was wrong at the first try

  return {
    title: question('Type the missing word.'),
    body: [
      h('p', { class: 'meaning', id: 'meaning' }, en),
      h('p', { class: 'written', lang: 'fr', id: 'sentence' }, before && french(before), hole, after && french(after)),
      h('p', { class: 'hint', id: 'hint' }, explain(hint)),
      field.element,
    ],
    skip: true,
    start: field.focus,
    check(gaveUp) {
      const typed = field.text();
      const { verdict, marks, notes, far } = checkSpelling(typed, hide, { groups: groupsIn(unit, line), variants: unit.variants });
      const other = otherForm(unit, typed, plain(hide)); // the right verb, but not the right form of it
      if (verdict === 'nearly' && !other && !helped && !gaveUp) {
        helped = true;
        field.slip(marks);
        return { verdict, notes, retry: true };
      }
      const right = verdict === 'right' && !gaveUp;
      field.settle({ right, marks, plain: gaveUp || far || Boolean(other) });
      hole.replaceChildren(french(hide));
      hole.dataset.mark = right ? 'right' : 'wrong';
      if (!lesson.quiet) say(unit, line);
      const why = other ? [other] : notes.slice(0, 2);
      return {
        verdict: right ? 'right' : 'wrong', helped, answer: line, notes: right ? [] : [...(gaveUp ? [] : why), because].filter(Boolean),
        results: { [line]: right ? (helped ? 0.5 : 1) : 0 },
      };
    },
    retry: field.retry,
  };
}
