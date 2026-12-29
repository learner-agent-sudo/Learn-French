// Phonics on the page: a word as a row of boxes. One box is one sound, with a speaker above it and its letters inside.
import { h } from './dom.js';
import { boxesOf, clue, recordingOf } from './letters.js';
import { listenSound } from './sound.js';
import { explain } from './write.js';

const TAP = 'Tap a speaker to hear one sound.';

/**
 * A phrase as boxes. A silent letter has a dashed box, and no speaker.
 * inside(box): what stands in the box, an element. box.name is what a screen reader calls it: "Sound 2".
 * Under the boxes stands a line of help. Once a speaker was tapped, it says what that sound is like, and tapped() runs.
 * Returns the element, light(seconds), which lights up the box that the slow recording has reached, and hint(text), which changes the line.
 */
export function boxes(unit, phrase, inside, tapped = () => {}) {
  const words = boxesOf(unit, phrase);
  const all = words.flat();
  const spoken = all.filter((box) => !box.silent);
  const silent = all.filter((box) => box.silent);
  spoken.forEach((box, index) => { box.name = `Sound ${index + 1}`; });
  silent.forEach((box, index) => { box.name = silent.length > 1 ? `Silent letter ${index + 1}` : 'Silent letter'; });
  const line = h('p', { class: 'aside', role: 'status' }, TAP);
  const columns = new Map(all.map((box) => [box, h('div', { class: 'box', 'data-silent': box.silent },
    box.silent ? h('small', {}, 'silent') : listenSound(recordingOf(unit.letters, box.key), box.name, () => { line.textContent = `Like ${clue(unit.letters, box.key)}.`; tapped(); }),
    inside(box))]));
  const starts = unit.times[phrase];
  let lit = -1; // which of the spoken boxes is lit, or -1
  return {
    element: h('div', { class: 'boxes' },
      h('div', { class: 'boxes-row', role: 'group', 'aria-label': 'Sound by sound' }, words.map((word) => h('div', { class: 'box-word' }, word.map((box) => columns.get(box))))),
      line),
    light(seconds) {
      if (!starts) return;
      const reached = seconds === null ? -1 : Math.max(0, spoken.findLastIndex((box) => seconds >= starts[box.first]));
      lit = Math.min(lit + 1, reached); // on a busy phone, time jumps: still, each box gets its turn
      spoken.forEach((box, index) => columns.get(box).toggleAttribute('data-lit', index === lit));
    },
    hint: (text = TAP) => { line.textContent = text; },
  };
}

/**
 * Help for writing a phrase: its boxes, with the letters covered. Looking at letters counts as help. So does hearing a sound,
 * but not in a dictation (heard), where all of them are said anyway.
 * used(): did it help? reveal(): show all letters. Returns null for a phrase that has no boxes.
 */
export function covered(unit, phrase, heard) {
  if (!boxesOf(unit, phrase)) return null;
  let used = false;
  const covers = [];
  const row = boxes(unit, phrase, (box) => {
    const show = () => cover.replaceChildren(h('span', { class: 'unseen' }, `${box.name}: `), h('b', { lang: 'fr' }, box.letters));
    const cover = h('button', { type: 'button', class: 'in-box', onclick: () => { used = true; show(); } },
      h('span', { class: 'unseen' }, `${box.name}: show its letters`), h('span', { 'aria-hidden': 'true' }, '?'));
    covers.push(show);
    return cover;
  }, () => { used ||= !heard; });
  row.hint(`${TAP} Tap “?” to see its letters.`);
  return { ...row, used: () => used, reveal() { covers.forEach((show) => show()); row.hint(); } };
}

/** One line of the phonics table: a speaker, the letters, and what they sound like. more: what stands under it. */
export function letterLine(table, key, ...more) {
  const { write, more: rule = '' } = table[key];
  return h('li', {}, listenSound(recordingOf(table, key), `Listen to “${write}”`), h('b', { lang: 'fr' }, write), h('div', {}, h('p', {}, explain(`Like ${clue(table, key)}. ${rule}`)), more));
}
