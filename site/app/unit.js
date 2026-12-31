// A unit: its lessons, all its phrases with their sound, and where its facts come from. Its lessons open from here.
import { nextPart, parts } from './course.js';
import { h } from './dom.js';
import { ruleBody } from './exercises/cards.js';
import { rulesOf } from './grammar.js';
import { home } from './home.js';
import { icon } from './icons.js';
import { lesson } from './lesson.js';
import { allUnits, contentOf } from './library.js';
import { isHere } from './listener.js';
import { offer } from './offer.js';
import { listenSmall } from './sound.js';
import { progress } from './store.js';
import { explain, french, unitName } from './write.js';

/** The parts in which the learner speaks, as they are offered to somebody who does not have the listener yet. */
const SPOKEN = {
  aloud: { title: 'Read aloud', start: 'Start reading', about: 'You read French into your phone. The app marks each sound, and tells you how to fix what was off.' },
  conversation: { title: 'Conversation', start: 'Start', about: 'You listen to real people and follow their words. Then they speak to you, and you answer aloud. The app marks each sound that you say.' },
};

export async function unit(id, part) {
  const listed = (await allUnits()).find((item) => item.id === id);
  if (!listed?.ready) return home();
  const content = await contentOf(id);
  const list = parts(content, progress());
  if (!list.some((item) => item.id === `${id}/${part}`)) return overview(content, list);
  if (!SPOKEN[part]) return lesson(content, part);
  if (part === 'conversation' && !content.films) throw new Error(`films/${id}.json is missing`);
  const open = (hears) => lesson(content, part, { hears });
  return await isHere() ? open(true) : offer({ ...SPOKEN[part], back: `#/unit/${id}`, marks: true }, open);
}

function overview(content, list) {
  const next = nextPart(list);
  return {
    title: `Unit ${content.number}: ${content.title}`,
    page: h('article', { class: 'sheet' },
      h('a', { href: '#/' }, 'Back to your units'),
      french(content.title, 'h1'),
      h('p', {}, `Unit ${content.number}. ${content.goal}`),
      h('h2', {}, 'Lessons'),
      h('ol', { class: 'contents' }, list.map((item) => h('li', {},
        h('a', { href: item.address, 'data-next': item === next },
          h('span', {}, h('b', {}, item.name), ' ', h('span', {}, explain(item.title))),
          h('small', {}, item.open ? 'Continue' : item.done ? [icon('tick'), 'Done'] : `${item.minutes} minutes`))))),
      next.done && !next.open && content.next && h('p', {}, h('a', { class: 'button', href: `#/unit/${content.next.id}` }, 'Go on to ', unitName(content.next))),
      h('h2', {}, 'How French works'),
      rulesOf(content).map((rule) => h('details', { class: 'rule' }, h('summary', {}, explain(rule.title)), ruleBody(rule, content))),
      h('h2', {}, 'All phrases'),
      h('p', {}, 'Tap a phrase’s speaker to hear it. Letters in grey pencil are silent. For the others, see ', h('a', { href: '#/phonics' }, 'which letters write which sound'), '.'),
      h('ul', { class: 'phrases' }, Object.entries(content.phrases).map(([phrase, { fr, en }]) => h('li', {}, listenSmall(content, phrase), french(fr), h('span', { class: 'meaning' }, en)))),
      h('h2', {}, 'Where the facts come from'),
      h('ul', { class: 'points' }, content.sources.map((source) => h('li', {}, `${source.for}: `, h('a', { href: source.url }, source.name))))),
  };
}
