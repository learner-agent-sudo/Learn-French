// The page before the first reading aloud: what it does, what it needs, and the download of the listener.
import { h, toTop } from './dom.js';
import { legend } from './exercises/speaking.js';
import { icon } from './icons.js';
import { download, isDownloading, megabytes, stopDownload } from './listener.js';

const WIFI = 'Wi-\u2060Fi'; // the invisible sign in it keeps the word on one line

const problem = (error, size) => {
  if (error.name === 'AbortError') return 'Paused. What is already here is kept.';
  if (error.name === 'QuotaExceededError') return `There is not enough room for it. It needs ${size} MB: delete something you no longer need, then go on.`;
  if (!globalThis.caches) return 'This browser cannot keep the listener. This is normal in a private window.';
  return 'The download stopped. Check your connection, then go on. What is already here is kept.';
};

/**
 * title, about, back, start: the name of what is offered and what it does, the address of the closing button, and the word on the button that begins.
 * marks: explain the marks that sounds get.   open(hears): shows the lesson, in which the app can or cannot hear the learner.
 */
export async function offer({ title, about, back, start: begin, marks = false }, open) {
  const size = await megabytes();
  const bar = h('progress', { max: 1, value: 0, 'aria-label': 'Download of the listener' });
  const count = h('p', {});
  const progress = h('div', { class: 'download', hidden: true }, bar, count);
  const status = h('p', { role: 'status' });
  const without = h('button', { type: 'button', class: 'button quiet', onclick: () => start(false) }, 'Practise without it');
  const main = h('button', { type: 'button', class: 'button', onclick: () => act() }, `Download (${size} MB)`);
  let act = get;

  function start(hears) {
    const view = open(hears);
    page.replaceWith(view.page);
    document.title = view.title;
    toTop(view.page);
    view.shown();
  }

  async function get() {
    act = stopDownload;
    main.textContent = 'Pause';
    main.classList.add('quiet');
    progress.hidden = false;
    status.textContent = 'You can use the rest of the app while you wait. Keep it open.';
    try {
      await download((share) => {
        bar.value = share;
        count.textContent = `${Math.floor(share * size)} of ${size} MB`;
      });
      act = () => start(true);
      main.textContent = begin;
      status.textContent = 'The listener is ready.';
      without.hidden = true;
    } catch (error) {
      if (error.name !== 'AbortError') console.error(error);
      act = get;
      main.textContent = 'Go on';
      status.textContent = problem(error, size);
    }
    main.classList.remove('quiet');
  }

  const page = h('div', { class: 'lesson offer' },
    h('header', { class: 'lesson-top' }, h('a', { class: 'plain-button', href: back, 'aria-label': 'Close' }, icon('close'))),
    h('div', { class: 'lesson-form' },
      h('div', { class: 'stage' },
        h('h1', {}, title),
        h('p', {}, about),
        marks && legend(),
        h('h2', {}, 'What it needs'),
        h('ul', { class: 'points' },
          h('li', {}, h('b', {}, 'The listener.'), ` It hears which sounds you said. It is one download of ${size}\u00a0MB, kept on your phone, so use ${WIFI} if you can.`,
            navigator.connection?.type === 'cellular' && h('b', {}, ` You are not on ${WIFI} now.`)),
          h('li', {}, h('b', {}, 'The microphone.'), ' When your browser asks, choose “Allow while visiting the site”. If your phone asks too, allow it there as well. It is on only while you speak.')),
        h('p', {}, 'Your voice stays on your phone. It is never saved or sent.'),
        h('p', { class: 'aside' }, 'It is guidance, not a verdict. In our tests it missed about one mistake in four, and marked about one good sound in a hundred as wrong.')),
      h('div', { class: 'lesson-foot' }, progress, status, h('div', { class: 'actions' }, without, main))));
  if (isDownloading()) get(); // it was started on an earlier visit to this page
  return { title, page };
}
