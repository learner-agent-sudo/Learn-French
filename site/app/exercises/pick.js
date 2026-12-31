// Exercises with one right option: hear it, know what it means, choose what fits, understand a video, fill the gap, know letters and their sound.
import { h } from '../dom.js';
import { entry, typeset } from '../french.js';
import { aroundLetters, recordingOf, soundLike, whyNot, whyNotLike } from '../letters.js';
import { shuffle, tested } from '../practice.js';
import { listen, listenSound, saySound } from '../sound.js';
import { howBothSound } from '../training.js';
import { explain, french, spelled } from '../write.js';
import { cannotListen, choices, mark, question, scores } from './parts.js';

/** vowel: in a vowel training, the options differ in this vowel only. Then the ear is what counts, so nothing is remembered about the words. */
export function hear({ phrase, line, options, vowel }, lesson) {
  const { unit } = lesson;
  const id = phrase ?? line;
  const sound = listen(unit, id);
  const list = choices(lesson, options);
  return {
    title: question('Which one do you hear?'),
    body: [sound.element, list.element, cannotListen(lesson, vowel ? lesson.skip : lesson.mute)],
    start: () => { if (!lesson.quiet) sound.play(); },
    check() {
      const right = list.picked() === id;
      list.reveal(id);
      return {
        verdict: right ? 'right' : 'wrong', answer: id, results: vowel ? {} : { [id]: Number(right) },
        notes: right ? [] : [`${vowel ? `${howBothSound(unit, options)} ` : ''}Listen to both, one after the other.`],
      };
    },
  };
}

export function mean({ phrase, line, options }, lesson) {
  const { unit, quiet } = lesson;
  const id = phrase ?? line;
  const sound = listen(unit, id);
  const list = choices(lesson, options, { show: 'meaning' });
  return {
    title: question('What does this mean?'),
    body: [french(entry(unit, id).fr, 'p', { class: 'written' }), sound.element, list.element],
    start: () => { if (!quiet) sound.play(); },
    check() {
      const picked = list.picked();
      list.reveal(id);
      const other = entry(unit, picked);
      return {
        verdict: picked === id ? 'right' : 'wrong', answer: id, results: { [id]: Number(picked === id) },
        notes: picked === id ? [] : [`“${other.en}” is *${other.fr}*`],
      };
    },
  };
}

export function choose({ ask, options, answer, why }, lesson) {
  const { unit } = lesson;
  const list = choices(lesson, options, { speak: true });
  return {
    title: question(explain(ask)),
    body: [list.element],
    check() {
      const picked = list.picked();
      list.reveal(answer);
      return { verdict: picked === answer ? 'right' : 'wrong', answer, notes: picked === answer ? [] : [why[picked]], results: scores(unit, answer, Number(picked === answer)) };
    },
  };
}

/** A question about what happens in a video, with answers in English. The explanation helps after a right answer too: it may have been a guess. */
export function grasp({ ask, options, answer, because }, lesson) {
  const list = choices(lesson, options, { show: 'text' });
  return {
    title: question(explain(ask)),
    body: [list.element],
    check() {
      const right = list.picked() === answer;
      list.reveal(answer);
      return { verdict: right ? 'right' : 'wrong', notes: right ? [because] : [`The answer is “${answer}”${/[.!?]$/.test(answer) ? '' : '.'}`, because], results: {} };
    },
  };
}

/** French with a gap, and what could stand in it, as native radio buttons. look(option): an option in marked French. */
function filling(lesson, before, after, options, look = (option) => option) {
  let picked = null;
  const hole = h('span', { class: 'gap' }, h('span', { class: 'unseen', lang: 'en' }, 'gap'), '\u00a0');
  const rows = shuffle(options).map((option) => {
    const input = h('input', { type: 'radio', name: 'answer', value: option, onchange: () => {
      picked = option;
      hole.replaceChildren(french(look(option)));
      lesson.ready(true);
    } });
    return { option, input, row: h('div', { class: 'choice' }, h('label', {}, input, french(look(option)))) };
  });
  return {
    text: h('p', { class: 'written', lang: 'fr' }, before && french(before), hole, after && french(after)),
    options: (label) => h('div', { class: 'choices side-by-side', role: 'radiogroup', 'aria-label': label }, rows.map(({ row }) => row)),
    picked: () => picked,
    reveal(answer) {
      for (const { option, input, row } of rows) {
        input.disabled = true;
        if (option === answer) mark(row, true, 'Right answer');
        else if (option === picked) mark(row, false, 'Your answer');
      }
      hole.dataset.mark = picked === answer ? 'right' : 'wrong';
    },
  };
}

export function gap(step, lesson) {
  const { ask, line, hide, options, why } = step;
  const { unit } = lesson;
  const { fr, en } = entry(unit, line);
  const [before, after] = typeset(fr).split(typeset(hide));
  const words = filling(lesson, before, after, options);
  return {
    title: question(explain(ask)),
    body: [
      h('p', {}, 'Fill the gap.'),
      words.text,
      h('p', { class: 'meaning' }, en.replace(/ \([^)]*\)$/, '')), // without "(to a friend)", which would give the answer away
      words.options('Words for the gap'),
    ],
    check() {
      const right = words.picked() === hide;
      words.reveal(hide);
      return { verdict: right ? 'right' : 'wrong', answer: line, notes: right ? [] : [why[words.picked()]], results: Object.fromEntries(tested(unit, step).map((id) => [id, Number(right)])) };
    },
  };
}

/** Which letters are missing in the word you hear? key and options: letters, by their names in the phonics table. */
export function missing({ phrase, key, options }, lesson) {
  const { unit, quiet } = lesson;
  const table = unit.letters;
  const sound = listen(unit, phrase);
  const [before, , after] = aroundLetters(unit, phrase, key);
  const letters = filling(lesson, before, after, options, (option) => table[option].write);
  return {
    title: question('What is missing?'), // one letter or more: the learner has to hear it
    body: [sound.element, letters.text, h('p', { class: 'meaning' }, unit.phrases[phrase].en), letters.options('Letters for the gap')],
    start: () => { if (!quiet) sound.play(); },
    check() {
      const picked = letters.picked();
      const right = picked === key;
      letters.reveal(key);
      return { verdict: right ? 'right' : 'wrong', answer: phrase, results: { [`letters/${key}`]: Number(right) },
        notes: right ? [] : [whyNot(table, { letters: table[picked].write, key: picked }, { letters: table[key].write, key })] };
    },
  };
}

/** How do these letters sound? options: letters that sound differently, or 'english', the way English reads them. */
export function says({ phrase, key, options }, lesson) {
  const { unit } = lesson;
  const table = unit.letters;
  const like = (option) => soundLike(table, key, option);
  const list = choices(lesson, options, { show: like, voice: (option) => (option === 'english' ? '' : listenSound(recordingOf(table, option), `Listen to ${like(option)}`)) });
  return {
    title: question('How does ', french(table[key].write, 'b'), ' sound here?'),
    body: [spelled(unit, phrase, key, 'p', { class: 'written' }), list.element],
    check() {
      const picked = list.picked();
      const right = picked === key;
      list.reveal(key);
      if (!lesson.quiet) saySound(recordingOf(table, key));
      return { verdict: right ? 'right' : 'wrong', answer: phrase, notes: right ? [] : [whyNotLike(table, key, picked)], results: { [`letters/${key}`]: Number(right) } };
    },
  };
}
