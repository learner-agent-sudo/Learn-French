// Small line drawings. They are decoration: the words next to them, or an aria-label, carry the meaning.
const SHAPES = {
  sound: 'M4 9.5v5h3.5l4.5 4v-13l-4.5 4zM15.5 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11',
  muted: 'M4 9.5v5h3.5l4.5 4v-13l-4.5 4zM16 9.5l5 5M21 9.5l-5 5',
  table: 'M4.5 5.5h15v13h-15zM4.5 10h15M4.5 14.2h15M10 10v8.5',
  close: 'M6 6l12 12M18 6 6 18',
  play: 'M8 5.5v13L18.5 12z',
  pause: 'M8.5 6v12M15.5 6v12',
  mouth: 'M2.5 12c2.6-2.6 5-5.6 7.3-5.6 1 0 1.5.7 2.2.7s1.2-.7 2.2-.7c2.3 0 4.7 3 7.3 5.6-2.4 3.6-5.6 6-9.5 6s-7.1-2.4-9.5-6zM6.5 12c3.6-1.4 7.4-1.4 11 0-3.4 2.4-7.6 2.4-11 0z',
  talk: 'M4 4.5h11.5v8.5H9l-3 3v-3H4zM18 8.5h2.5V17h-2v3l-3-3h-5',
  microphone: 'M12 3.5a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0v-5a3 3 0 0 0-3-3zM5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7',
  tick: 'M4 13c2 1.3 3.6 3.2 5 5.8C11.4 13 15 8 20.5 4.2', // a teacher's tick, drawn in one stroke
  cross: 'M6 5.5c3.5 3.8 7.5 8.6 12 13M18.2 5C14 9.5 9.5 14 5.8 19',
};
const SVG = 'http://www.w3.org/2000/svg';

export function icon(name) {
  const drawing = document.createElementNS(SVG, 'svg');
  const line = document.createElementNS(SVG, 'path');
  for (const [key, value] of Object.entries({ viewBox: '0 0 24 24', class: 'icon', 'aria-hidden': 'true' })) drawing.setAttribute(key, value);
  line.setAttribute('d', SHAPES[name]);
  line.setAttribute('pathLength', '1'); // lets the stylesheet draw every shape at the same pace
  drawing.append(line);
  return drawing;
}
