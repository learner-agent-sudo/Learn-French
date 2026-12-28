// Works on recorded sound as plain lists of samples: how loud is it, where does the speech begin and end, and how does it get
// the number of samples per second that the listener needs?

/** The length of the pieces in which loudness is measured, in seconds. */
export const PIECE = 0.02;

/** The loudness of a piece of sound, in decibels. 0 is the loudest there can be; a quiet room is about -60. */
export const loudness = (samples) => 10 * Math.log10(samples.reduce((sum, value) => sum + value ** 2, 0) / samples.length + 1e-12);

const DEAD = -95; // no microphone is this quiet: it has not started yet
const middle = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];

/**
 * Where is the speech? levels: the loudness of every piece so far.
 * -> the numbers of its first and last piece, and by how many decibels it stands out from the room; null if there is none yet.
 */
export function speechIn(levels) {
  const smooth = levels.map((_, i) => middle(levels.slice(Math.max(0, i - 2), i + 3)));
  const start = smooth.findIndex((level) => level > DEAD);
  const sorted = start < 0 ? [] : smooth.slice(start).sort((a, b) => a - b);
  if (sorted.length < 10) return null;
  const room = sorted[Math.floor(sorted.length / 10)];
  const loudest = sorted.at(-1);
  const clear = loudest - room;
  if (clear < 10 || loudest < -60) return null;
  const bar = room + Math.max(9, 0.45 * clear);
  const runs = []; // stretches of loud pieces, as [first, last]
  smooth.forEach((level, i) => {
    if (level <= bar) return;
    if (runs.length && i - runs.at(-1)[1] <= 3) runs.at(-1)[1] = i;
    else runs.push([i, i]);
  });
  const spoken = runs.filter(([first, last]) => last - first >= 5); // shorter ones are a tap on the screen, or noise
  return spoken.length ? { first: spoken[0][0], last: spoken.at(-1)[1], clear } : null;
}

/** Put pieces of sound together, with a soft start and end, so that they do not click. */
export function join(pieces, rate) {
  const whole = new Float32Array(pieces.reduce((sum, piece) => sum + piece.length, 0));
  pieces.reduce((start, piece) => { whole.set(piece, start); return start + piece.length; }, 0);
  const edge = Math.min(Math.round(rate / 100), whole.length >> 1);
  for (let i = 0; i < edge; i++) {
    whole[i] *= i / edge;
    whole[whole.length - 1 - i] *= i / edge;
  }
  return whole;
}

/** The same sound, as loud as the app's own voice, but never so loud that it is distorted. */
export function evenOut(sound, wanted = -20) {
  const loud = [];
  for (let start = 0; start + 480 <= sound.length; start += 480) loud.push(loudness(sound.subarray(start, start + 480)));
  const speech = loud.sort((a, b) => b - a).slice(0, Math.ceil(loud.length / 2)); // the louder half: pauses do not count
  const level = speech.reduce((sum, value) => sum + value, 0) / speech.length;
  const peak = sound.reduce((most, value) => Math.max(most, Math.abs(value)), 1e-6);
  const factor = Math.min(10 ** ((wanted - level) / 20), 0.95 / peak);
  return sound.map((value) => value * factor);
}

/** Change the number of samples per second. High sounds that no longer fit are filtered out first; otherwise they would come back as noise. */
export function resample(sound, from, to) {
  if (from === to) return sound;
  const FINE = 256; // steps per sample in the table of the filter
  const cut = 0.95 * Math.min(1, to / from);
  const reach = 16 / cut; // the samples on either side that count
  const table = Float32Array.from({ length: Math.ceil(reach * FINE) + 2 }, (_, i) => {
    const x = i / FINE;
    if (x >= reach) return 0;
    const angle = Math.PI * cut * x;
    return cut * (x ? Math.sin(angle) / angle : 1) * (0.5 + 0.5 * Math.cos((Math.PI * x) / reach));
  });
  return Float32Array.from({ length: Math.floor((sound.length * to) / from) }, (_, i) => {
    const centre = (i * from) / to;
    let sum = 0;
    for (let k = Math.max(0, Math.ceil(centre - reach)); k <= Math.min(sound.length - 1, centre + reach); k++) sum += sound[k] * table[Math.round(Math.abs(k - centre) * FINE)];
    return sum;
  });
}
