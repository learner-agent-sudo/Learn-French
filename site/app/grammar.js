// The page with every rule and verb table so far. The place to look something up.
import { h } from './dom.js';
import { ruleBody } from './exercises/cards.js';
import { readyUnits, unitInUse } from './library.js';
import { explain, unitName } from './write.js';

/** The rule cards of a unit, in the order of its lessons. */
export const rulesOf = (unit) => unit.lessons.flatMap(({ steps }) => steps).filter((step) => step.do === 'rule');

export async function grammar() {
  const [units, { unit: current }] = await Promise.all([readyUnits(), unitInUse()]);
  return {
    title: 'Grammar',
    page: h('article', { class: 'sheet' },
      h('a', { href: '#/' }, 'Back to your units'),
      h('h1', {}, 'Grammar'),
      h('p', {}, 'All rules and verb tables so far. Tap a unit to open it. Tap a speaker to hear an example.'),
      units.map((unit) => h('details', { class: 'by-unit', open: unit.id === current.id },
        h('summary', {}, h('h2', {}, unitName(unit))),
        rulesOf(unit).map((rule) => h('section', { class: 'rule' }, h('h3', {}, explain(rule.title)), ruleBody(rule, unit)))))),
  };
}
