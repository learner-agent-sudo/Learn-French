// Small helpers for building the page. Text always goes in as text, never as HTML.

/** Create an element: h('p', { class: 'note' }, 'Hello ', h('b', {}, 'you')). */
export function h(tag, props = {}, ...children) {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (typeof value === 'function') element.addEventListener(name.replace(/^on/, ''), value);
    else element.setAttribute(name, value === true ? '' : value);
  }
  element.append(...children.flat(Infinity).filter((child) => child !== undefined && child !== null && child !== false));
  return element;
}

/** A new screen: start at its top, and take the keyboard and the screen reader to its heading. */
export function toTop(screen) {
  scrollTo(0, 0);
  const heading = screen.querySelector('h1');
  heading?.setAttribute('tabindex', '-1');
  heading?.focus({ preventScroll: true });
}

const waiting = document.getElementById('announce');

/** Read a short message aloud to people using a screen reader. */
export function announce(message) {
  waiting.textContent = '';
  setTimeout(() => { waiting.textContent = message; }, 50); // a pause, so that a repeated message is read again
}
