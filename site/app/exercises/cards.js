// Cards that teach: a new phrase, or a rule. There is nothing to answer.
import { h } from '../dom.js';
import { entry } from '../french.js';
import { listen, listenSmall } from '../sound.js';
import { explain, french } from '../write.js';
import { question } from './parts.js';

export function meet({ phrase }, { unit, quiet }) {
  const { fr, en, note, how } = unit.phrases[phrase];
  const sound = listen(unit, phrase);
  return {
    label: 'New phrase',
    title: french(fr, 'h1', { id: 'question', class: 'written meet' }), // the stylesheet fades the silent letters to pencil
    body: [
      h('p', { class: 'meaning' }, en),
      sound.element,
      h('dl', { class: 'facts' },
        h('div', {}, h('dt', {}, 'When'), h('dd', {}, explain(note))),
        h('div', {}, h('dt', {}, 'Sound'), h('dd', {}, explain(how)))),
    ],
    start: () => { if (!quiet) sound.play(); },
  };
}

export function rule({ title, text, examples }, { unit }) {
  return {
    label: 'How French works',
    title: question(title),
    body: [
      ...text.map((paragraph) => h('p', {}, explain(paragraph))),
      h('ul', { class: 'examples' }, examples.map((id) => h('li', {},
        listenSmall(unit, id), h('div', {}, french(entry(unit, id).fr, 'span', { class: 'written' }), h('span', { class: 'meaning' }, entry(unit, id).en))))),
    ],
  };
}
