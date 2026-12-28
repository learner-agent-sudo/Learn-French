// A unit: its lessons, all its phrases with their sound, and where its facts come from. Its lessons open from here.
import { nextPart, parts } from './course.js';
import { h } from './dom.js';
import { read } from './files.js';
import { home } from './home.js';
import { icon } from './icons.js';
import { lesson } from './lesson.js';
import { isHere } from './listener.js';
import { offer } from './offer.js';
import { listenSmall } from './sound.js';
import { progress } from './store.js';
import { french } from './write.js';

/** All that the app knows about a unit. */
export async function contentOf(id) {
  const [written, letters, times] = await Promise.all([
    read(`units/${id}.json`),
    read('units/letters.json'), // the phonics table, the same for all units
    read(`audio/${id}.json`).catch(() => ({})), // when each sound begins in the slow recordings. Without it, only the lights are missing.
  ]);
  return { ...written, letters, times };
}

export async function unit(id, part) {
  const listed = (await read('units/index.json')).find((item) => item.id === id);
  if (!listed?.ready) return home();
  const content = await contentOf(id);
  const list = parts(content, progress());
  if (!list.some((item) => item.part === part)) return overview(content, list);
  if (part !== 'aloud') return lesson(content, part);
  const open = (hears) => lesson(content, part, { hears });
  return await isHere() ? open(true) : offer(content, open);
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
          h('span', {}, h('b', {}, item.name), ' ', item.title),
          h('small', {}, item.open ? 'Continue' : item.done ? [icon('tick'), 'Done'] : `${item.minutes} minutes`))))),
      h('h2', {}, 'All phrases'),
      h('p', {}, 'Tap a phrase’s speaker to hear it. Letters in grey pencil are silent. For the others, see ', h('a', { href: '#/phonics' }, 'which letters write which sound'), '.'),
      h('ul', { class: 'phrases' }, Object.entries(content.phrases).map(([phrase, { fr, en }]) => h('li', {}, listenSmall(content, phrase), french(fr), h('span', { class: 'meaning' }, en)))),
      h('h2', {}, 'Where the facts come from'),
      h('ul', { class: 'points' }, content.sources.map((source) => h('li', {}, `${source.for}: `, h('a', { href: source.url }, source.name))))),
  };
}
