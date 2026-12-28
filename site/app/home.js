// The first screen: the notebook in use, and the pile of notebooks still to come.
import { nextPart, parts } from './course.js';
import { h } from './dom.js';
import { read } from './files.js';
import { typeset } from './french.js';
import { icon } from './icons.js';
import { installed } from './phone.js';
import { progress } from './store.js';

export async function home() {
  const units = await read('units/index.json');
  const [open, ...pile] = units;
  const content = await read(`units/${open.id}.json`);
  const list = parts(content, progress());
  const next = nextPart(list);
  const aloud = list.find((item) => item.part === 'aloud' && item !== next); // always at hand, whatever comes next
  return {
    title: 'Learn French',
    page: h('div', { class: 'home' },
      h('header', { class: 'home-top' },
        h('h1', {}, 'Learn French'),
        h('p', {}, 'A free course for complete beginners, in short lessons.')),
      h('section', { class: 'book', 'data-cover': open.number, 'aria-labelledby': 'open-book' },
        h('div', { class: 'book-label' },
          h('h2', { id: 'open-book', lang: 'fr' }, typeset(open.title)),
          h('p', { class: 'book-goal' }, `Unit ${open.number}. ${open.goal}`)),
        h('div', { class: 'book-next' },
          h('p', {}, `${next.name}, ${next.minutes} minutes`),
          h('strong', {}, next.title),
          h('div', { class: 'book-buttons' },
            h('a', { class: 'button', href: next.address }, next.open ? 'Continue' : next.done ? 'Practise' : 'Start'),
            h('a', { class: 'button quiet', href: '#/phonics' }, icon('sound'), 'Phonics'),
            aloud && h('a', { class: 'button quiet', href: aloud.address }, icon('microphone'), aloud.name)),
          h('a', { href: `#/unit/${open.id}` }, 'All lessons and phrases'))),
      h('section', { class: 'pile', 'aria-labelledby': 'pile' },
        h('h2', { id: 'pile' }, 'Next in the pile'),
        h('ol', {}, pile.map((unit) => h('li', { class: 'spine', 'data-cover': unit.number },
          h('b', {}, String(unit.number)), h('span', { lang: 'fr' }, typeset(unit.title)), h('small', {}, unit.goal)))),
        h('p', { class: 'pile-note' }, 'These units are not written yet.')),
      h('footer', { class: 'home-foot' },
        !installed() && h('a', { href: '#/phone' }, 'Put this app on your phone'),
        h('a', { href: '#/about' }, 'About this app and your privacy'))),
  };
}
