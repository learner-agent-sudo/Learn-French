// Phonics: which letters write which sound. A card shows how a word is written, and an exercise puts its letters in their boxes.
import { boxes, letterLine } from '../boxes.js';
import { announce, h } from '../dom.js';
import { icon } from '../icons.js';
import { boxesOf, elsewhere, recordingOf, whyNot } from '../letters.js';
import { shuffle } from '../practice.js';
import { listen, saySound } from '../sound.js';
import { explain, french } from '../write.js';
import { question } from './parts.js';

/** new: the letters that this word teaches, by their names in the phonics table. The others were taught before, or sound as in English. */
export function sounds({ phrase, text = [], new: fresh, last }, { unit, quiet }) {
  const row = boxes(unit, phrase, ({ letters }) => h('b', { class: 'in-box', lang: 'fr' }, letters));
  const sound = listen(unit, phrase, { follow: row.light });
  return {
    label: 'Phonics',
    title: question('How to write ', french(unit.phrases[phrase].fr.replace(/\s*[.!?]$/, ''))),
    body: [
      sound.element, row.element,
      ...text.map((paragraph) => h('p', {}, explain(paragraph))),
      h('ul', { class: 'letter-lines', 'aria-label': 'New letters' }, fresh.map((key) => letterLine(unit.letters, key))),
      last && h('p', { class: 'aside' }, explain(last)),
    ],
    start: () => { if (!quiet) sound.play(true); }, // slowly, so that the boxes light up one by one
  };
}

/** Put the letters of a word in its boxes. extra: letters that do not belong in it, by their names in the phonics table. */
export function fill({ phrase, extra }, lesson) {
  const { unit } = lesson;
  const table = unit.letters;
  const all = boxesOf(unit, phrase).flat();
  const tiles = shuffle([...all.map(({ letters, key }) => ({ letters, key: key ?? elsewhere(table, letters) })), ...extra.map((key) => ({ letters: table[key].write, key }))]);
  const placed = all.map(() => null); // which tile lies in each box
  let next = 0; // the box that waits for a tile
  const slots = []; // the boxes on the screen, as buttons

  const row = boxes(unit, phrase, (box) => {
    const index = slots.length;
    const slot = h('button', { type: 'button', class: 'in-box', onclick: () => {
      placed[index] = null; // a letter in it goes back
      next = index;
      draw();
    } });
    slots.push(Object.assign(slot, { box }));
    return slot;
  });
  const pool = h('div', { class: 'tiles', role: 'group', 'aria-label': 'Letters' }, tiles.map((tile, index) => h('button', { type: 'button', class: 'tile', lang: 'fr', onclick: () => {
    if (!lesson.quiet && tile.key) saySound(recordingOf(table, tile.key));
    placed[next] = index;
    announce(`${tile.letters}: ${slots[next].box.name}`);
    const empty = [...all.keys()].filter((at) => placed[at] === null);
    next = empty.find((at) => at > next) ?? empty[0] ?? null;
    draw();
    (pool.querySelector('button:enabled') ?? slots[0]).focus({ preventScroll: true }); // the used letter can no longer hold the keyboard
  } }, tile.letters)));

  /** A letter in its box. A screen reader hears more: "Sound 2: on". */
  const label = (slot, letters, words = '') => slot.replaceChildren(h('span', { class: 'unseen' }, `${slot.box.name}: ${words} `), letters ? h('b', { lang: 'fr' }, letters) : '');

  function draw() {
    slots.forEach((slot, index) => {
      const letters = tiles[placed[index]]?.letters;
      label(slot, letters, letters ? undefined : 'empty');
      slot.toggleAttribute('data-next', index === next);
    });
    [...pool.children].forEach((button, index) => { button.disabled = next === null || placed.includes(index); });
    lesson.ready(next === null);
  }
  draw();

  const sound = listen(unit, phrase, { follow: row.light });
  return {
    title: question('Tap letters to fill the boxes.'),
    body: [h('p', { class: 'meaning' }, unit.phrases[phrase].en), sound.element, row.element, pool],
    skip: true,
    start: () => { if (!lesson.quiet) sound.play(); },
    check(gaveUp) {
      const wrong = [];
      slots.forEach((slot, index) => {
        const { box } = slot;
        const tile = tiles[placed[index]];
        const fits = tile?.letters === box.letters;
        slot.disabled = true;
        slot.removeAttribute('data-next');
        if (!tile) return label(slot, box.letters);
        slot.dataset.mark = fits ? 'right' : 'wrong';
        label(slot, tile.letters, fits ? 'right,' : 'not');
        slot.after(fits ? icon('tick') : h('b', { class: 'should-be', lang: 'fr' }, box.letters));
        return fits || wrong.push([tile, box]);
      });
      pool.remove();
      const right = !gaveUp && !wrong.length;
      const missed = gaveUp ? all : wrong.map(([, box]) => box);
      const letters = all.filter((box) => table[box.key]?.mix).map(({ key }) => [`letters/${key}`, Number(!missed.some((box) => box.key === key))]); // for the quiz
      return {
        verdict: right ? 'right' : 'wrong', answer: phrase, results: { [phrase]: Number(right), ...Object.fromEntries(letters) },
        notes: gaveUp ? [] : [...new Set(wrong.map(([tile, box]) => whyNot(table, tile, box)))].slice(0, 3),
      };
    },
  };
}
