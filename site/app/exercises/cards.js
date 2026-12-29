// Cards that teach: a new phrase, a rule, or what to listen for in a video. There is nothing to answer.
import { h } from '../dom.js';
import { entry, plain } from '../french.js';
import { listen, listenSmall } from '../sound.js';
import { away, onYouTube } from '../video.js';
import { explain, french, withPart } from '../write.js';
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

/** What to listen for. The video itself stays above all the steps about it: see video.js. last: the card after the questions. */
export function watch({ title, text, last }, { unit }) {
  const film = unit.watch.video;
  const read = away(film.transcript, 'Read the conversation');
  return {
    label: 'Watch and listen',
    title: question(title),
    body: [
      ...text.map((paragraph) => h('p', {}, explain(paragraph))),
      last ? h('p', {}, read, ` on the website of ${film.by}.`)
        : h('p', { class: 'aside' }, 'Too fast? The player’s settings have a slower speed. Can you not listen now? ', read, ' instead. Does it not play? ', away(onYouTube(film), 'Open it on YouTube'), '.'),
    ],
  };
}

/**
 * What a rule card says: its text, a table of forms if it has one, and examples.
 * forms: { "nous-parlons": "on[s]" }, the lines of the table, each with the part that should stand out.
 */
export function ruleBody({ text, forms, examples = [] }, unit) {
  const long = Object.keys(forms ?? {}).some((id) => plain(entry(unit, id).fr).length > 14); // on a phone, there is no room for the English beside it
  return [
    ...text.map((paragraph) => h('p', {}, explain(paragraph))),
    forms && h('ul', { class: long ? 'forms long' : 'forms' }, Object.entries(forms).map(([id, part]) => h('li', {},
      listenSmall(unit, id), withPart(entry(unit, id).fr, part), h('span', { class: 'meaning' }, entry(unit, id).en)))),
    examples.length > 0 && h('ul', { class: 'examples' }, examples.map((id) => h('li', {},
      listenSmall(unit, id), h('div', {}, french(entry(unit, id).fr, 'span', { class: 'written' }), h('span', { class: 'meaning' }, entry(unit, id).en))))),
  ].filter(Boolean);
}

export const rule = (step, { unit }) => ({ label: 'How French works', title: question(explain(step.title)), body: ruleBody(step, unit) });
