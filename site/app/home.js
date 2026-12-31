// The first screen: the memory review, the notebook in use, and the pile of all other notebooks.
import { h } from './dom.js';
import { typeset } from './french.js';
import { icon } from './icons.js';
import { allUnits, unitInUse } from './library.js';
import { installed } from './phone.js';
import { reviewCard } from './review.js';
import { progress } from './store.js';
import { explain } from './write.js';

export async function home() {
  const [units, { unit: open, list, next }] = await Promise.all([allUnits(), unitInUse()]);
  const aloud = list.find((item) => item.part === 'aloud' && item !== next); // always at hand, whatever comes next
  const finished = Object.keys(progress().lessons);
  const others = units.filter((unit) => unit.id !== open.id);
  const [written, planned] = [true, false].map((ready) => others.filter((unit) => unit.ready === ready));

  const spine = (unit) => [h('b', {}, String(unit.number)), h('span', { lang: 'fr' }, typeset(unit.title)), h('small', {}, unit.goal)];
  const how = ({ id }) => { // how far a unit is
    if (finished.includes(`${id}/check`)) return h('span', { class: 'spine-state' }, icon('tick'), h('span', { class: 'unseen' }, 'Done'));
    return finished.some((name) => name.startsWith(`${id}/`)) && h('span', { class: 'spine-state' }, 'Begun');
  };
  return {
    title: 'Learn French',
    page: h('div', { class: 'home' },
      h('header', { class: 'home-top' },
        h('h1', {}, 'Learn French'),
        h('a', { href: '#/progress' }, 'Your progress'),
        h('p', {}, 'A free course for complete beginners, in short lessons.')),
      h('div', { class: 'today' },
        reviewCard(),
        h('section', { class: 'book', 'data-cover': open.number, 'aria-labelledby': 'open-book' },
          h('div', { class: 'book-label' },
            h('h2', { id: 'open-book', lang: 'fr' }, typeset(open.title)),
            h('p', { class: 'book-goal' }, `Unit ${open.number}. ${open.goal}`)),
          h('div', { class: 'book-next' },
            h('p', {}, `${next.name}, ${next.minutes} minutes`),
            h('strong', {}, explain(next.title)),
            h('div', { class: 'book-buttons' },
              h('a', { class: 'button', href: next.address }, next.open ? 'Continue' : next.done ? 'Practise' : 'Start'),
              h('a', { class: 'button quiet wide', href: '#/conversations' }, icon('talk'), 'Conversations'),
              h('a', { class: 'button quiet', href: '#/phonics' }, icon('sound'), 'Phonics'),
              h('a', { class: 'button quiet', href: '#/grammar' }, icon('table'), 'Grammar'),
              aloud && h('a', { class: 'button quiet', href: aloud.address }, icon('microphone'), aloud.name),
              h('a', { class: 'button quiet', href: '#/vowels' }, icon('mouth'), 'Vowels')),
            h('a', { href: `#/unit/${open.id}` }, 'All lessons and phrases')))),
      h('div', { class: 'piles' },
        written.length > 0 && h('section', { class: 'pile', 'aria-labelledby': 'more-units' },
          h('h2', { id: 'more-units' }, 'More units'),
          h('ol', {}, written.map((unit) => h('li', { 'data-cover': unit.number }, h('a', { class: 'spine', href: `#/unit/${unit.id}` }, spine(unit), how(unit)))))),
        planned.length > 0 && h('section', { class: 'pile', 'aria-labelledby': 'planned-units' },
          h('h2', { id: 'planned-units' }, 'Not written yet'),
          h('ol', {}, planned.map((unit) => h('li', { class: 'spine', 'data-cover': unit.number }, spine(unit)))))),
      h('footer', { class: 'home-foot' },
        !installed() && h('a', { href: '#/phone' }, 'Put this app on your phone'),
        h('a', { href: '#/about' }, 'About this app and your privacy'))),
  };
}
