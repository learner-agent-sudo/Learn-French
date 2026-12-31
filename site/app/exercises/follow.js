// Follow a film: its captions light up word by word while people speak. There is nothing to answer.
import { bringIntoView, h } from '../dom.js';
import { icon } from '../icons.js';
import { explain } from '../write.js';
import { caption } from './captions.js';
import { question } from './parts.js';

const PROBLEMS = {
  blocked: 'Your browser wants another tap. Tap “Play”.',
  failed: 'The film could not be loaded. Check your connection, then tap “Play”.',
};
let english = true; // is it shown? The choice holds for all films.

export function follow({ title, text = [] }, { film }) {
  const lines = Object.entries(film.says()).map(([id, line]) => ({ id, ...caption(line, () => play({ line: id })) }));
  const script = h('ol', { class: 'captions', 'aria-label': 'What they say' }, lines.map(({ element }) => element));
  const hint = h('p', { class: 'listen-hint', role: 'status' });
  let at = 0; // the line where the film goes on after a pause

  /** Two buttons that play the film. While it plays, the same button stops it. */
  const [normal, slowly] = [['Play', false], ['Slowly', true]].map(([name, slow]) => {
    const words = h('span', {}, name);
    const way = { slow, on: false, button: h('button', { type: 'button', class: 'button quiet', onclick: () => (way.on ? film.stop() : play({ way })) }, !slow && icon('play'), words) };
    way.show = (on) => {
      way.on = on;
      way.button.dataset.state = on ? 'playing' : 'ready';
      if (!slow) way.button.firstChild.replaceWith(icon(on ? 'pause' : 'play'));
      words.textContent = on ? 'Pause' : name;
    };
    return way;
  });
  let last = normal; // the way in which it was played last

  /** Play one line again, or the film from where it was stopped. */
  async function play({ line, way }) {
    const foot = script.closest('form').querySelector('.lesson-foot');
    const show = (...some) => bringIntoView(some.filter(Boolean).map(({ element }) => element), film.element, foot);
    let seen = at;
    hint.textContent = '';
    last = way ?? last;
    if (way) show(lines[at], lines.at(-1)); // as many of them as there is room for
    const over = film.play(line ? [line] : at ? lines.slice(at).map(({ id }) => id) : null, { slow: last.slow, follow: (id, word) => {
      for (const one of lines) one.light(one.id === id ? word : undefined);
      const now = lines.findIndex((one) => one.id === id);
      if (!way || now < 0 || now === seen) return;
      at = seen = now;
      show(lines[now], lines[now + 1]);
    } });
    way?.show(true); // after film.play(), which has stopped the other button's film
    const how = await over;
    way?.show(false);
    if (way && how === 'over') at = 0;
    hint.textContent = PROBLEMS[how] ?? '';
  }

  const meaning = h('button', { type: 'button', class: 'link', onclick: () => {
    english = !english;
    showEnglish();
  } });
  function showEnglish() {
    script.toggleAttribute('data-plain', !english);
    meaning.textContent = english ? 'Hide English' : 'Show English';
  }
  showEnglish();
  film.tapped(() => play({ way: last }));

  return {
    label: 'Follow the words',
    title: question(explain(title)),
    body: [...text.map((paragraph) => h('p', {}, explain(paragraph))), h('div', { class: 'listen' }, normal.button, slowly.button, meaning, hint), script],
  };
}
