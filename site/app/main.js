// Starts the app and shows the page named in the address, for example "#/about".
import { h } from './dom.js';
import { about } from './about.js';
import { home } from './home.js';
import { phone } from './phone.js';
import { unit } from './unit.js';

const main = document.getElementById('main');
const pages = { '': home, about, phone, unit };
let visit = 0;

async function show() {
  const [name, ...details] = location.hash.replace(/^#\/?/, '').split('/');
  const thisVisit = ++visit;
  let view;
  try {
    view = await (pages[name] ?? home)(...details);
  } catch (error) {
    console.error(error);
    view = { title: 'Something went wrong', page: h('div', { class: 'problem' },
      h('h1', {}, 'This page could not be loaded'),
      h('p', {}, 'Check your internet connection, then reload the page.')) };
  }
  if (thisVisit !== visit) return; // another page was opened while this one was loading
  document.title = view.title;
  main.replaceChildren(view.page);
  scrollTo(0, 0);
  if (thisVisit > 1) { // take keyboard and screen-reader users to the top of the new page
    const heading = main.querySelector('h1');
    heading?.setAttribute('tabindex', '-1');
    heading?.focus({ preventScroll: true });
  }
  view.shown?.();
}

addEventListener('hashchange', show);
show();
