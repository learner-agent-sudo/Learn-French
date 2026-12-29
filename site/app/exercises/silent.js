// Tap the last letters that are written but not said.
import { h } from '../dom.js';
import { segments, typeset } from '../french.js';
import { listen } from '../sound.js';
import { question } from './parts.js';

/** "S'il vou[s]" -> words, each a list of letters that knows whether it is silent and whether it ends the word. */
function spell(marked) {
  const parts = [];
  for (const { text, silent } of segments(typeset(marked))) {
    for (const sign of text) {
      const inWord = /[\p{L}’]/u.test(sign);
      if (!inWord) parts.push(sign);
      else if (Array.isArray(parts.at(-1))) parts.at(-1).push({ sign, silent });
      else parts.push([{ sign, silent }]);
    }
  }
  for (const word of parts.filter(Array.isArray)) word.at(-1).last = true;
  return parts;
}

export function silent({ phrase }, lesson) {
  const { unit, quiet } = lesson;
  const { fr, en } = unit.phrases[phrase];
  const sound = listen(unit, phrase);
  const letters = [];
  const text = [];
  for (const part of spell(fr)) {
    if (!Array.isArray(part)) { // a comma or a question mark stays with its word, also at the end of a line
      if (part === ' ' || !text.at(-1)?.append) text.push(part);
      else text.at(-1).append(part);
      continue;
    }
    const word = part.map(({ sign }) => sign).join('');
    text.push(h('span', { class: 'word', role: 'group', 'aria-label': word }, part.map((letter) => {
      if (letter.sign === '’') return letter.sign;
      const button = h('button', { type: 'button', class: 'letter', 'aria-pressed': 'false', onclick: () => {
        letter.tapped = !letter.tapped;
        button.setAttribute('aria-pressed', String(letter.tapped));
        lesson.ready(letters.some(({ tapped }) => tapped));
      } }, letter.sign);
      letters.push(Object.assign(letter, { button, word, ending: part.filter((other) => other.silent).map(({ sign }) => sign).join('') }));
      return button;
    })));
  }
  return {
    title: question('Which last letters are silent? Tap them.'),
    body: [h('p', { class: 'letters', lang: 'fr' }, text), h('p', { class: 'meaning' }, en), sound.element],
    skip: true,
    start: () => { if (!quiet) sound.play(); },
    check(gaveUp) {
      const missed = letters.filter((letter) => letter.silent && !letter.tapped);
      const extra = letters.filter((letter) => !letter.silent && letter.tapped);
      for (const letter of letters) {
        letter.button.disabled = true;
        if (letter.silent) letter.button.dataset.mark = letter.tapped ? 'right' : 'missed';
        else if (letter.tapped) letter.button.dataset.mark = 'wrong';
      }
      const right = !missed.length && !extra.length;
      return {
        verdict: right ? 'right' : 'wrong', answer: phrase, results: { [phrase]: Number(right) },
        notes: gaveUp ? [] : [
          ...new Set(missed.map(({ ending, word }) => `The ${ending} at the end of *${word}* ${ending.length > 1 ? 'are' : 'is'} silent.`)),
          ...extra.filter(({ last }) => last).map(({ sign, word }) => `You do hear the ${sign} at the end of *${word}* here.`),
          ...(extra.some(({ last }) => !last) ? ['Look only at the last letter of each word.'] : []),
        ],
      };
    },
  };
}
