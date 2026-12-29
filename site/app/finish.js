// The last screen of a lesson or of the memory review.
import { letterLine } from './boxes.js';
import { h } from './dom.js';
import { entry, phrasesIn } from './french.js';
import { REWARD } from './remarks.js';
import { listenSmall } from './sound.js';
import { canSave, progress } from './store.js';
import { french } from './write.js';

/** For a browser that keeps nothing. False for all others. */
export const notKept = () => !canSave() && h('p', { class: 'warning' }, 'Your browser is not keeping your progress. This is normal in a private window.');

/** A "bon point", how it went, and what comes next. name: what is done. sections: anything between the two. next: its buttons and links. */
export const lastScreen = ({ name, score, sections = [], next }) => h('div', { class: 'finish' },
  h('div', { class: 'bon-point', 'aria-hidden': 'true' }, h('b', {}, REWARD.one), h('span', {}, name)),
  h('h1', {}, `${name} is done`),
  h('p', {}, score),
  sections,
  notKept(),
  h('div', { class: 'finish-next' }, next),
  h('p', { class: 'aside' }, 'French schools have long rewarded good work with small cards called ', h('b', { lang: 'fr' }, REWARD.many), '.'));

/** "Worth another look": what was not right since then, in these units, with its sound. Null if there is nothing. */
export function anotherLook(units, since) {
  const weak = progress().log.filter(([when, , , result]) => when >= since && result < 1).map(([, name]) => name.split('/'));
  const of = (where) => [...new Set(weak.filter(([one]) => one === where).map(([, name]) => name))];
  const missed = units.flatMap((unit) => {
    const names = of(unit.id).filter((id) => entry(unit, id));
    return names.filter((id) => unit.phrases[id] || !phrasesIn(unit, id).some((phrase) => names.includes(phrase))).map((id) => [unit, id]); // a line, or else the phrases in it
  });
  const [{ letters: table }] = units;
  const letters = of('letters').filter((key) => table[key]);
  if (missed.length + letters.length === 0) return null;
  return h('section', { 'aria-labelledby': 'missed' },
    h('h2', { id: 'missed' }, 'Worth another look'),
    missed.length > 0 && h('ul', { class: 'phrases' }, missed.map(([unit, id]) => h('li', {}, listenSmall(unit, id), french(entry(unit, id).fr), h('span', { class: 'meaning' }, entry(unit, id).en)))),
    letters.length > 0 && h('ul', { class: 'letter-lines' }, letters.map((key) => letterLine(table, key))));
}
