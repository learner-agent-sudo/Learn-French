// The two cards of a vowel training: how the mouth makes the vowel, and the mistake to listen for. See training.js.
import { h } from '../dom.js';
import { entry, plain } from '../french.js';
import { icon } from '../icons.js';
import { recordingOf } from '../letters.js';
import { moving } from '../drawing.js';
import { inTurn, players, recording, singleSound } from '../sound.js';
import { explain, french } from '../write.js';
import { question } from './parts.js';

/** "*à* or *â*" */
const either = (list) => list.map((letters) => `*${letters}*`).join(', ').replace(/, ([^,]+)$/, ' or $1');

export function mouth({ vowel }, lesson) {
  const { unit } = lesson;
  const { sound, example, also, from, mouth: to, how } = unit.vowels.find(({ id }) => id === vowel);
  const { write } = unit.letters[sound];
  const sounds = players([{ name: 'The sound', file: singleSound(recordingOf(unit.letters, sound)) }, { name: 'The word', file: recording(unit, example) }]);
  const say = () => { if (!lesson.quiet) sounds.play(); }; // sound may be switched off while the picture moves
  const picture = moving(
    { mouth: from.mouth, name: explain(from.like), words: plain(from.like).replace(/\*/g, '') },
    { mouth: to, name: french(write, 'b'), words: write },
    { label: 'A mouth, from the side and from the front. The text below says what moves.', arrived: say },
  );
  return {
    label: 'Vowel training',
    title: question(explain(`How to say *${write}*`)),
    body: [
      h('p', {}, explain(`As in *${entry(unit, example).fr.replace(/ ?[.!?]$/, '').toLowerCase()}*. Also written ${either(also)}.`)),
      picture.element,
      h('p', { class: 'aside' }, 'Move the slider, and let your own mouth do the same.'),
      sounds.element,
      h('dl', { class: 'facts' }, Object.entries(how).map(([name, text]) => h('div', {}, h('dt', {}, explain(name)), h('dd', {}, explain(text))))),
    ],
    async start() {
      if (await picture.play()) say();
    },
  };
}

export function trap({ vowel }, { unit, quiet }) {
  const { trap: { title, text, right, wrong } } = unit.vowels.find(({ id }) => id === vowel);
  const row = (id, good) => {
    const word = entry(unit, id);
    return h('li', { 'data-mark': good ? 'right' : 'wrong' }, icon(good ? 'tick' : 'cross'), h('span', { class: 'unseen' }, good ? 'Right: ' : 'The mistake: '),
      h('div', {}, word ? [french(word.fr, 'b'), h('span', { class: 'meaning' }, word.en)] : h('b', {}, unit.mistakes[id].like)));
  };
  const rows = [row(right, true), row(wrong, false)];
  const hint = h('p', { class: 'listen-hint', role: 'status' });
  const buttons = [
    h('button', { type: 'button', class: 'button quiet', onclick: () => compare() }, icon('sound'), 'Listen to both'),
    h('button', { type: 'button', class: 'button quiet', onclick: () => compare(true) }, 'Slowly'),
  ];
  async function compare(slow = false) {
    hint.textContent = '';
    const state = await inTurn([right, wrong].map((id) => recording(unit, id, slow)), (index) => rows.forEach((one, i) => one.toggleAttribute('data-lit', i === index)));
    hint.textContent = { blocked: 'Tap “Listen to both” to hear them.', failed: 'The recording could not be loaded. Check your connection, then try again.' }[state] ?? '';
  }
  return {
    label: 'The usual mistake',
    title: question(explain(title)),
    body: [h('ul', { class: 'trap' }, rows), h('div', { class: 'listen' }, buttons, hint), ...text.map((paragraph) => h('p', {}, explain(paragraph)))],
    start: () => { if (!quiet) compare(); },
  };
}
