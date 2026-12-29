// Build a sentence from paper word labels.
import { announce, h } from '../dom.js';
import { entry, plain, typeset } from '../french.js';
import { shuffle, tested } from '../practice.js';
import { french } from '../write.js';
import { question } from './parts.js';

/** "Au revoir, madam[e] !" -> the words "au", "revoir", "madam[e]", and the sign "!" */
function labels(fr) {
  const words = fr.replace(/[.,!?…]/g, ' ').trim().split(/\s+/);
  return { words: [words[0].toLowerCase(), ...words.slice(1)], sign: fr.at(-1) };
}

/** The words of one list that are not in the other. A word that is used twice counts twice. */
function without(list, others) {
  const rest = [...others];
  return list.filter((word) => {
    const at = rest.indexOf(word);
    if (at >= 0) rest.splice(at, 1);
    return at < 0;
  });
}

export function build(step, lesson) {
  const { line, extra, also = [] } = step;
  const { unit } = lesson;
  const { fr, en } = entry(unit, line);
  const { words, sign } = labels(fr);
  const tiles = shuffle([...words, ...extra]);
  let placed = []; // positions in tiles, in the order of the sentence

  const sentence = h('div', { class: 'written sentence', role: 'group', 'aria-label': 'Your sentence' });
  const pool = h('div', { class: 'tiles', role: 'group', 'aria-label': 'Words' }, tiles.map((word, index) => (
    h('button', { type: 'button', class: 'tile', onclick: () => {
      placed.push(index);
      changed();
      (pool.querySelector('button:enabled') ?? sentence.querySelector('button')).focus(); // the used label can no longer hold the keyboard
    } }, french(word)))));

  function draw() {
    sentence.replaceChildren(
      ...placed.map((index) => h('button', { type: 'button', class: 'tile', onclick: () => {
        placed = placed.filter((other) => other !== index);
        changed();
        pool.children[index].focus();
      } }, french(tiles[index]))),
      h('span', { class: 'sign', lang: 'fr' }, sign));
    [...pool.children].forEach((button, index) => { button.disabled = placed.includes(index); });
  }
  function changed() {
    draw();
    announce(placed.map((index) => plain(tiles[index])).join(' ') || 'No words yet');
    lesson.ready(placed.length > 0);
  }
  draw();

  return {
    title: question('Tap words to build the sentence.'),
    body: [h('p', { class: 'meaning' }, en), sentence, pool],
    skip: true,
    check(gaveUp) {
      const mine = placed.map((index) => tiles[index]);
      const said = plain(mine.join(' '));
      const right = !gaveUp && [plain(words.join(' ')), ...also].some((answer) => typeset(answer) === typeset(said));
      const tooMany = without(mine, words);
      const missing = without(words, mine);
      for (const button of [...sentence.querySelectorAll('button'), ...pool.children]) button.disabled = true;
      sentence.dataset.mark = right ? 'right' : 'wrong';
      return {
        verdict: right ? 'right' : 'wrong', answer: line, results: Object.fromEntries(tested(unit, step).map((id) => [id, Number(right)])),
        notes: right || gaveUp ? [] : tooMany.length || missing.length
          ? [...missing.map((word) => `*${word}* is missing.`), ...tooMany.map((word) => `*${word}* does not belong here.`)].slice(0, 3)
          : ['The words are right, but not their order.'],
      };
    },
  };
}
