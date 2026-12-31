// Phonics: which letters write which sound, for all units that are written. The place to look a sound up, and to practise.
import { letterLine } from './boxes.js';
import { h } from './dom.js';
import { boxesOf } from './letters.js';
import { readyUnits, unitInUse } from './library.js';
import { listenSmall, listenSound } from './sound.js';
import { explain, spelled, unitName } from './write.js';

const count = (number) => `${number} new ${number === 1 ? 'spelling' : 'spellings'}`;

export async function phonics() {
  const [units, { unit: current, list }] = await Promise.all([readyUnits(), unitInUse()]);
  const { letters: table } = current;
  const quiz = list.find((item) => item.part === 'phonics');
  const found = new Map(); // where each group of letters comes first: [unit, phrase]
  for (const unit of units) {
    for (const phrase of Object.keys(unit.phrases)) {
      for (const { key } of boxesOf(unit, phrase)?.flat() ?? []) if (key && !found.has(key)) found.set(key, [unit, phrase]);
    }
  }
  const line = (key, unit, phrase) => letterLine(table, key, h('p', { class: 'in-word' }, listenSmall(unit, phrase), spelled(unit, phrase, key)));
  const lines = (items) => h('ul', { class: 'letter-lines' }, items);
  const rest = Object.keys(table).filter((key) => found.has(key) && !table[key].unit); // letters without a card of their own
  return {
    title: 'Phonics',
    page: h('article', { class: 'sheet' },
      h('a', { href: '#/' }, 'Back to your units'),
      h('h1', {}, 'Phonics'),
      h('p', {}, 'Which letters write which sound. Tap a speaker to hear the sound alone, or in a word.'),
      h('p', {}, h('a', { class: 'button', href: quiz.address }, quiz.open ? 'Continue the quiz' : 'Quiz: 10 questions')),
      h('p', {}, 'How to make a vowel with your mouth is on the page ', h('a', { href: '#/vowels' }, 'Vowels'), '.'),
      units.map((unit) => {
        const cards = unit.lessons.flatMap(({ steps }) => steps).filter((step) => step.do === 'sounds' && step.new.length > 0);
        return cards.length > 0 && h('details', { class: 'by-unit', open: unit.id === current.id },
          h('summary', {}, h('h2', {}, unitName(unit)), h('span', { class: 'summary-more' }, count(cards.flatMap((card) => card.new).length))),
          lines(cards.flatMap((card) => card.new.map((key) => line(key, unit, card.phrase)))));
      }),
      h('h2', {}, 'In other words'),
      lines(rest.filter((key) => table[key].like).map((key) => line(key, ...found.get(key)))),
      h('h2', {}, 'Almost as in English'),
      h('p', {}, 'The voice cannot say these alone, so you hear a very short “uh” after them.'),
      h('ul', { class: 'plain-letters' }, rest.filter((key) => !table[key].like).map((key) => h('li', {}, listenSound(key, `Listen to “${table[key].write}”`), h('b', { lang: 'fr' }, table[key].write)))),
      h('h2', {}, 'Good to know'),
      h('ul', { class: 'points' },
        h('li', {}, explain('Letters in grey pencil are silent: *Salu[t]*, *Madam[e]*, *vou[s]*.')),
        h('li', {}, explain('From letters to sound, French has clear rules. The other way round, one sound can have several spellings: the “s” sound is written s in *Salu[t]*, c in *Merci* and ç in *Ça va*. So learn how each word is written together with how it sounds.')),
        h('li', {}, 'The comparisons with English are approximate. The recordings are closer.')),
      h('p', {}, h('a', { href: `#/unit/${units[0].id}` }, 'Where these facts come from'))),
  };
}
