// Starts the app and shows the page named in the address, for example "#/about".
import { h, toTop } from './dom.js';
import { about } from './about.js';
import { conversations } from './conversations.js';
import { grammar } from './grammar.js';
import { home } from './home.js';
import { phone } from './phone.js';
import { phonics } from './phonics.js';
import { yourProgress } from './progress.js';
import { review } from './review.js';
import { unit } from './unit.js';
import { vowels } from './vowels.js';

const main = document.getElementById('main');
const pages = { '': home, about, conversations, grammar, phone, phonics, progress: yourProgress, review, unit, vowels };
let visit = 0;

async function show() {
  const [name, ...details] = location.hash.replace(/^#\/?/, '').split('/');
  const thisVisit = ++visit;
  let view;
  let problem;
  try {
    view = await (pages[name] ?? home)(...details);
  } catch (error) {
    problem = error;
    view = { title: 'Something went wrong', page: h('div', { class: 'problem' },
      h('h1', {}, 'This page could not be loaded'),
      h('p', {}, 'Check your internet connection, then reload the page.')) };
  }
  if (thisVisit !== visit) return; // another page was opened while this one was loading
  document.title = view.title;
  main.replaceChildren(view.page);
  if (thisVisit > 1) toTop(main); // on the first visit, the browser itself starts at the top
  view.shown?.();
  if (problem) reportError(problem); // start.js knows a remedy for one kind of problem
}

addEventListener('hashchange', show);
show();
