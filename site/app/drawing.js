// Draws a mouth, and moves it from one sound to another. Its lines come from mouth.js.
import { h } from './dom.js';
import { AIR, between, frontView, n, sideView } from './mouth.js';

const SVG = 'http://www.w3.org/2000/svg';
const TIME = 1100; // thousandths of a second that a movement takes: slow enough to see what moves

const s = (tag, attributes = {}, ...children) => {
  const element = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  element.append(...children);
  return element;
};
let count = 0; // for names that are used once on a page

/** A mouth as a picture. label: what it shows, for people who cannot see it; without one, it is only decoration. lips: true draws it from the front only. -> { element, show(mouth) } */
export function drawing(mouth, label, { lips = false } = {}) {
  const lines = (names) => Object.fromEntries(names.map((name) => [name, s('path', { class: `mouth-${name.replace(/Up|Down/, '').toLowerCase()}` })]));
  const side = lines(lips ? [] : ['tongue', 'lipUp', 'lipDown', 'face', 'chin', 'roof', 'toothUp', 'toothDown', 'throat']);
  const front = lines(['nose', 'lips', 'hole', 'teeth', 'tongue', 'chin']);
  const air = s('path', { class: 'mouth-air', d: AIR });
  const name = `mouth-${count += 1}`;
  const edge = s('path');
  const rim = s('path', { class: 'mouth-rim' }); // the edge of the lips, over the teeth and the tongue
  const inside = s('g', { 'clip-path': `url(#${name})` }, front.hole, front.teeth, front.tongue);
  const element = s('svg', { viewBox: lips ? '176 14 132 150' : '14 0 288 188', class: 'mouth', ...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': 'true' }) },
    s('clipPath', { id: name }, edge),
    ...(lips ? [] : [s('g', {}, ...Object.values(side), air)]),
    s('g', { transform: 'translate(178 22) scale(1.08)' }, front.nose, front.lips, inside, rim, front.chin));
  const show = (now) => {
    const [fromSide, fromFront] = [sideView(now), frontView(now)];
    for (const [part, path] of Object.entries(side)) path.setAttribute('d', fromSide[part]);
    for (const [part, path] of Object.entries(front)) path.setAttribute('d', fromFront[part]);
    for (const path of [edge, rim]) path.setAttribute('d', fromFront.hole);
    air.setAttribute('opacity', n(now.nose ?? 0));
  };
  show(mouth);
  return { element, show };
}

/**
 * The same with a slider, which goes from a sound that the learner knows to a new one, as slowly as they like.
 * from, to: { mouth, name, words }: the name stands at the end of the slider, words is the same as plain text.
 * arrived: runs when the learner has moved the slider to the new sound.
 * -> element, and play(), which goes there once by itself. It is true when nothing has interrupted it.
 */
export function moving(from, to, { label, arrived }) {
  const picture = drawing(from.mouth, label);
  let run = 0; // the number of the movement in progress. A finger on the slider ends it
  const slider = h('input', { type: 'range', min: 0, max: 100, value: 0, 'aria-label': `Move the mouth from ${from.words} to ${to.words}`,
    oninput: () => { run = 0; show(slider.value / 100); },
    onchange: () => { if (Number(slider.value) === 100) arrived(); } });
  function show(share) {
    picture.show(between(from.mouth, to.mouth, share));
    slider.value = 100 * share;
    slider.setAttribute('aria-valuetext', share < 0.05 ? from.words : share > 0.95 ? to.words : 'in between');
  }
  async function play() {
    const mine = run = (count += 1);
    show(0);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { // no movement, only the two ends
      show(1);
      return true;
    }
    const frame = () => new Promise((go) => { requestAnimationFrame(go); });
    const start = await frame() + 700; // first a look at the known sound
    for (let now = start; run === mine && slider.isConnected; now = await frame()) {
      const share = Math.min(Math.max((now - start) / TIME, 0), 1);
      show(share * share * (3 - 2 * share)); // it begins and ends softly
      if (share === 1) return true;
    }
    return false;
  }
  show(0);
  return { element: h('div', { class: 'moving' }, picture.element, h('div', { class: 'moving-ends' }, h('span', {}, from.name), h('span', {}, to.name)), slider), play };
}
