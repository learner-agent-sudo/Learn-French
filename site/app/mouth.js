// The lines of a mouth from the side and from the front, for drawing.js. A mouth is described by five numbers from 0 to 1
// (units/vowels.json): open: how far the jaw is down   round: how round and far forward the lips are
//   front: how far forward the tongue is   high: how close it is to the roof of the mouth   nose: whether air goes through the nose
// The drawings are simplified. They follow the usual descriptions of French vowels, not pictures of real people.

const mix = (from, to, share) => from + (to - from) * share;
/** A number for a path. */
export const n = (value) => String(Math.round(value * 10) / 10);

/** The mouth on its way from one sound to another. share: 0 is the beginning, 1 the end. */
export const between = (from, to, share) => Object.fromEntries(['open', 'round', 'front', 'high', 'nose'].map((name) => [name, mix(from[name] ?? 0, to[name] ?? 0, share)]));

/** A smooth line through all these points. */
function smooth(points) {
  return `M${n(points[0][0])} ${n(points[0][1])}${points.slice(1).map((to, i) => {
    const [before, from, after] = [points[i - 1] ?? points[i], points[i], points[i + 2] ?? to];
    return `C${[from[0] + (to[0] - before[0]) / 6, from[1] + (to[1] - before[1]) / 6, to[0] - (after[0] - from[0]) / 6, to[1] - (after[1] - from[1]) / 6, ...to].map(n).join(' ')}`;
  }).join('')}`;
}

/** The lines of a head that looks to the left, cut open. Everything below the mouth goes down with the jaw. */
export function sideView({ open, round, front, high, nose = 0 }) {
  const jaw = 38 * open;
  const out = 13 * round; // how far the lips come forward
  const top = [mix(116, 82, front), mix(116 + jaw * 0.15, 79, high)]; // where the tongue is highest
  const tip = [57, 107 + jaw * 0.86];
  const palate = [mix(150, 141, nose), mix(78, 100, nose)]; // the soft end of the roof hangs down to let air into the nose
  const back = smooth([tip, [mix(tip[0], top[0], 0.36), mix(tip[1], top[1], 0.36 + 0.42 * front)], top, [mix(top[0], 150, 0.55), mix(top[1], 140, 0.3)], [149, 146], [150, 182]]);
  const under = smooth([[112, 182], [105, 154 + jaw * 0.32], [82, 142 + jaw * 0.64], [64, 132 + jaw * 0.92], [59, 118 + jaw * 0.92], tip]);
  return {
    tongue: `${back}L${under.slice(1)}Z`,
    lipUp: `${smooth([[46, 83], [39 - out * 0.8, 84], [31 - out, 90], [33 - out, 96], [40 - out * 0.7, 98], [48, 96]])}Z`,
    lipDown: `${smooth([[48, 103 + jaw], [41 - out * 0.7, 101 + jaw], [34 - out, 103 + jaw], [33 - out, 109 + jaw], [39 - out * 0.8, 114 + jaw], [48, 114 + jaw]])}Z`,
    face: smooth([[74, 4], [64, 22], [58, 38], [45, 54], [28, 67], [27, 74], [36, 78], [42, 79], [40, 84]]),
    chin: smooth([[42, 112 + jaw], [45, 118 + jaw], [42, 125 + jaw], [44, 136 + jaw], [56, 144 + jaw * 0.97], [80, 149 + jaw * 0.66], [99, 160 + jaw * 0.3], [104, 182]]),
    roof: smooth([[55, 88], [62, 74], [80, 66], [104, 64], [128, 67], palate]),
    throat: smooth([[132, 26], [152, 36], [164, 60], [167, 100], [167, 182]]),
    toothUp: 'M48 83L56 86Q55 95 50 98Q47 92 48 83Z',
    toothDown: `M50 ${n(118 + jaw)}L56 ${n(115 + jaw)}Q55 ${n(106 + jaw)} 51 ${n(104 + jaw)}Q48 ${n(109 + jaw)} 50 ${n(118 + jaw)}Z`,
  };
}
export const AIR = `${smooth([[157, 132], [158, 104], [152, 74], [132, 53], [98, 47], [64, 54], [40, 72]])}M52 71L39 73L42 60`; // through the nose, with the head of an arrow

/** The lines of a mouth from the front. */
export function frontView({ open, round }) {
  const [x, y] = [60, 48 + 10 * open]; // its middle
  const wide = mix(mix(37, 32, open), 9 + 7 * open, round);
  const tall = mix(3 + 25 * open, 5.5 + 15 * open, round);
  const thick = { side: mix(7.5, 10, round), up: mix(8, 10, round), down: mix(10, 12, round) }; // the lips
  /** An outline, from the middle. bow: how deep the bow of the upper lip is. */
  const outline = (width, above, below, bow) => {
    const corner = { x: width * mix(0.72, 1, round), y: above * mix(0.62, mix(0.1, 0.56, round), round) }; // pointed, or round
    const lower = { x: width * mix(0.8, 1, round), y: below * 0.6 };
    const peak = { x: width * mix(0.5, 0.56, round), y: above + bow * 0.8 };
    const middle = { x: mix(5.5, 3.5, round), y: above + bow * 0.5 };
    const at = (dx, dy) => `${n(x + dx)} ${n(y + dy)}`;
    return [`M${at(-width, 0)}`, `C${at(-corner.x, -corner.y)}`, at(-peak.x, -peak.y), at(-middle.x, -middle.y), `Q${at(0, bow - above)}`, at(middle.x, -middle.y),
      `C${at(peak.x, -peak.y)}`, at(corner.x, -corner.y), at(width, 0), `C${at(lower.x, lower.y)}`, at(width * 0.56, below), at(0, below), `C${at(-width * 0.56, below)}`, at(-lower.x, lower.y), at(-width, 0)].join(' ') + 'Z';
  };
  const [above, below] = [tall, tall * 1.15];
  return {
    lips: outline(wide + thick.side, above + thick.up, below + thick.down, 3),
    hole: outline(wide, above, below, mix(1.2, 0.4, round)),
    teeth: `M${n(x - wide)} ${n(y - above - 6)}h${n(2 * wide)}v${n(6 + Math.min(7, above * 0.7) * (1 - round))}h${n(-2 * wide)}Z`,
    tongue: `M${n(x - wide * 0.7)} ${n(y + tall * 1.35)}a${n(wide * 0.7)} ${n(tall * 0.95 * Math.max(0, open - 0.2))} 0 0 1 ${n(wide * 1.4)} 0Z`,
    chin: `M${n(x - 22)} ${n(y + below + thick.down + 12)}q22 11 44 0`,
    nose: 'M46 10q-1 6 6 5q4 -1 8 2q4 -3 8 -2q7 1 6 -5',
  };
}
