// The page with the conversations of all units. None of them is locked.
import { parts } from './course.js';
import { h } from './dom.js';
import { icon } from './icons.js';
import { readyUnits } from './library.js';
import { progress } from './store.js';
import { explain } from './write.js';

const list = new Intl.ListFormat('en-GB');
const NAMELESS = { Baker: 'a baker', Greengrocer: 'a greengrocer', Guide: 'a guide' }; // people who do not say who they are

/** A conversation as a line of the list: a picture from its last film, its title, the people in its films, and how far it is. */
function entry(unit) {
  const { address, title, minutes, open, done } = parts(unit, progress()).find(({ part }) => part === 'conversation');
  const films = Object.entries(unit.conversation.films).filter(([, { sound }]) => !sound);
  const people = new Set(films.flatMap(([, { lines }]) => Object.values(lines).map(({ who }) => who)).filter((who) => who !== 'Interviewer'));
  const names = [...people].map((who) => NAMELESS[who] ?? who);
  return h('li', {}, h('a', { href: address },
    h('img', { src: `films/${unit.id}/${films.at(-1)[0]}.webp`, alt: '', loading: 'lazy' }),
    h('span', {},
      h('b', {}, explain(title)),
      h('span', {}, `Unit ${unit.number}, with ${list.format(names)}`),
      h('small', {}, open ? 'Continue' : done ? [icon('tick'), 'Done'] : `${minutes} minutes`))));
}

export async function conversations() {
  const units = (await readyUnits()).filter(({ conversation }) => conversation);
  return {
    title: 'Conversations',
    page: h('article', { class: 'sheet' },
      h('a', { href: '#/' }, 'Back to your units'),
      h('h1', {}, 'Conversations'),
      h('p', {}, 'Real people speak French. First you listen, and follow their words. Then they speak to you, and you answer aloud.'),
      h('p', {}, 'You can open all of them now. Each one uses the words of its unit, so it is easier after the lessons.'),
      h('ul', { class: 'scenes' }, units.map(entry))),
  };
}
