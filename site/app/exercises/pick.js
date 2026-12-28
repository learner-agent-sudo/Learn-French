// Exercises with one right option: hear it, know what it means, choose what fits, understand a video, fill the gap.
import { h } from '../dom.js';
import { entry, phrasesIn, typeset } from '../french.js';
import { shuffle } from '../practice.js';
import { listen } from '../sound.js';
import { explain, french } from '../write.js';
import { cannotListen, choices, mark, question, scores } from './parts.js';

export function hear({ phrase, options }, lesson) {
  const { unit } = lesson;
  const sound = listen(unit, phrase);
  const list = choices(lesson, options);
  return {
    title: question('Which one do you hear?'),
    body: [sound.element, list.element, cannotListen(lesson)],
    start: () => sound.play(),
    check() {
      const right = list.picked() === phrase;
      list.reveal(phrase);
      return { verdict: right ? 'right' : 'wrong', answer: phrase, notes: right ? [] : ['Listen to both, one after the other.'], results: { [phrase]: Number(right) } };
    },
  };
}

export function mean({ phrase, options }, lesson) {
  const { unit, quiet } = lesson;
  const sound = listen(unit, phrase);
  const list = choices(lesson, options, { show: 'meaning' });
  return {
    title: question('What does this mean?'),
    body: [french(unit.phrases[phrase].fr, 'p', { class: 'written' }), sound.element, list.element],
    start: () => { if (!quiet) sound.play(); },
    check() {
      const picked = list.picked();
      list.reveal(phrase);
      const other = unit.phrases[picked];
      return {
        verdict: picked === phrase ? 'right' : 'wrong', answer: phrase, results: { [phrase]: Number(picked === phrase) },
        notes: picked === phrase ? [] : [`“${other.en}” is *${other.fr}*`],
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
      return { verdict: right ? 'right' : 'wrong', notes: right ? [because] : [`The answer is “${answer}”.`, because], results: {} };
    },
  };
}

export function gap({ ask, line, hide, options, why }, lesson) {
  const { unit } = lesson;
  const { fr, en } = entry(unit, line);
  const [before, after] = typeset(fr).split(typeset(hide));
  let picked = null;
  const hole = h('span', { class: 'gap' }, h('span', { class: 'unseen', lang: 'en' }, 'gap'), '\u00a0');
  const words = shuffle(options).map((word) => {
    const input = h('input', { type: 'radio', name: 'answer', value: word, onchange: () => {
      picked = word;
      hole.replaceChildren(french(word));
      lesson.ready(true);
    } });
    return { word, input, row: h('div', { class: 'choice' }, h('label', {}, input, french(word))) };
  });
  return {
    title: question(explain(ask)),
    body: [
      h('p', {}, 'Fill the gap.'),
      h('p', { class: 'written', lang: 'fr' }, before && french(before), hole, after && french(after)),
      h('p', { class: 'meaning' }, en.replace(/ \([^)]*\)$/, '')), // without "(to a friend)", which would give the answer away
      h('div', { class: 'choices side-by-side', role: 'radiogroup', 'aria-label': 'Words for the gap' }, words.map(({ row }) => row)),
    ],
    check() {
      const right = picked === hide;
      for (const { word, input, row } of words) {
        input.disabled = true;
        if (word === hide) mark(row, true, 'Right answer');
        else if (word === picked) mark(row, false, 'Your answer');
      }
      hole.dataset.mark = right ? 'right' : 'wrong';
      // only the phrases that contain the missing word were tested
      const tested = phrasesIn(unit, line).filter((id) => unit.phrases[id].fr.includes(hide));
      return { verdict: right ? 'right' : 'wrong', answer: line, notes: right ? [] : [why[picked]], results: Object.fromEntries(tested.map((id) => [id, Number(right)])) };
    },
  };
}
