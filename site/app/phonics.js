// Phonics: which letters write which sound, for all letters that the units so far have. The place to look a sound up, and to practise.
import { letterLine } from './boxes.js';
import { parts } from './course.js';
import { h } from './dom.js';
import { read } from './files.js';
import { boxesOf, phrasesWith } from './letters.js';
import { listenSmall, listenSound } from './sound.js';
import { progress } from './store.js';
import { contentOf } from './unit.js';
import { explain, spelled } from './write.js';

export async function phonics() {
  const [open] = (await read('units/index.json')).filter((item) => item.ready); // one unit so far
  const unit = await contentOf(open.id);
  const { letters: table } = unit;
  const quiz = parts(unit, progress()).find((item) => item.part === 'phonics');
  const line = (key, phrase = phrasesWith(unit, key)[0]) => letterLine(table, key, h('p', { class: 'in-word' }, listenSmall(unit, phrase), spelled(unit, phrase, key)));
  const lessons = unit.lessons.map(({ title, steps }) => ({ title, cards: steps.filter((step) => step.do === 'sounds') }));
  const taught = new Set(lessons.flatMap(({ cards }) => cards.flatMap((card) => card.new)));
  const found = new Set(Object.keys(unit.phrases).flatMap((id) => boxesOf(unit, id)?.flat() ?? []).map((box) => box.key).filter(Boolean));
  const rest = Object.keys(table).filter((key) => found.has(key) && !taught.has(key));
  const lines = (keys) => h('ul', { class: 'letter-lines' }, keys);
  return {
    title: 'Phonics',
    page: h('article', { class: 'sheet' },
      h('a', { href: '#/' }, 'Back to your units'),
      h('h1', {}, 'Phonics'),
      h('p', {}, 'Which letters write which sound. Tap a speaker to hear the sound alone, or in a word.'),
      h('p', {}, h('a', { class: 'button', href: quiz.address }, quiz.open ? 'Continue the quiz' : 'Quiz: 10 questions')),
      lessons.map(({ title, cards }, index) => [
        h('h2', {}, `Lesson ${index + 1}: ${title}`),
        lines(cards.flatMap((card) => card.new.map((key) => line(key, card.phrase)))),
      ]),
      h('h2', {}, 'In other words of this unit'),
      lines(rest.filter((key) => table[key].like).map((key) => line(key))),
      h('h2', {}, 'Almost as in English'),
      h('p', {}, 'The voice cannot say these alone, so you hear a very short “uh” after them.'),
      h('ul', { class: 'plain-letters' }, rest.filter((key) => !table[key].like).map((key) => h('li', {}, listenSound(key, `Listen to “${table[key].write}”`), h('b', { lang: 'fr' }, table[key].write)))),
      h('h2', {}, 'Good to know'),
      h('ul', { class: 'points' },
        h('li', {}, explain('Letters in grey pencil are silent: *Salu[t]*, *Madam[e]*, *vou[s]*.')),
        h('li', {}, explain('From letters to sound, French has clear rules. The other way round, one sound can have several spellings: the “s” sound is written s in *Salu[t]*, c in *Merci* and ç in *Ça va*. So learn how each word is written together with how it sounds.')),
        h('li', {}, 'The comparisons with English are approximate. The recordings are closer.')),
      h('p', {}, h('a', { href: `#/unit/${unit.id}` }, 'Where these facts come from'))),
  };
}
