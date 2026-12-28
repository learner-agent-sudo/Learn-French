// Pair each French phrase with its meaning: tap one, then the other.
import { announce, h } from '../dom.js';
import { plain } from '../french.js';
import { shuffle } from '../practice.js';
import { say } from '../sound.js';
import { french } from '../write.js';
import { question } from './parts.js';

export function match({ phrases: ids }, lesson) {
  const { unit } = lesson;
  const picked = { fr: null, en: null };
  const missed = new Set();
  let pairs = 0;

  const tile = (id, side) => {
    const { fr, en } = unit.phrases[id];
    const button = h('button', { type: 'button', class: 'tile', 'aria-pressed': 'false', onclick: () => {
      if (side === 'fr' && !lesson.quiet) say(unit, id);
      pick(side, { id, button });
    } }, side === 'fr' ? french(fr) : en);
    return button;
  };

  function pick(side, tapped) {
    const again = picked[side]?.button === tapped.button; // a second tap lets go of the tile
    picked[side]?.button.setAttribute('aria-pressed', 'false');
    picked[side] = again ? null : tapped;
    if (!again) tapped.button.setAttribute('aria-pressed', 'true');
    if (picked.fr && picked.en) compare(picked.fr, picked.en);
  }

  function compare(left, right) {
    picked.fr = picked.en = null;
    const match = left.id === right.id;
    for (const { button } of [left, right]) {
      button.setAttribute('aria-pressed', 'false');
      button.dataset.mark = match ? 'right' : 'wrong';
      if (match) button.disabled = true;
      else setTimeout(() => { if (button.dataset.mark === 'wrong') delete button.dataset.mark; }, 900);
    }
    if (!match) {
      missed.add(left.id);
      announce('These two do not belong together.');
      return;
    }
    pairs += 1;
    for (const { button } of [left, right]) button.append(h('span', { class: 'pair' }, h('span', { class: 'unseen' }, ' pair '), String(pairs)));
    announce(`Yes: ${plain(unit.phrases[left.id].fr)} means ${unit.phrases[left.id].en}`);
    if (pairs === ids.length) lesson.finish();
    else if (left.button === document.activeElement || right.button === document.activeElement) columns.querySelector('button:enabled').focus(); // a finished tile cannot hold the keyboard
  }

  const column = (side, label) => h('ul', { 'aria-label': label }, shuffle(ids).map((id) => h('li', {}, tile(id, side))));
  const columns = h('div', { class: 'match' }, column('fr', 'French'), column('en', 'Meanings'));
  return {
    title: question('Which belong together?'),
    body: [h('p', {}, 'Tap a French phrase, then its meaning.'), columns],
    byItself: true, // it ends with the last pair, so there is no "Check" button
    check: () => ({
      verdict: missed.size ? 'wrong' : 'right',
      notes: [...missed].slice(0, 3).map((id) => `*${unit.phrases[id].fr}* means “${unit.phrases[id].en}”`),
      results: Object.fromEntries(ids.map((id) => [id, Number(!missed.has(id))])),
    }),
  };
}
