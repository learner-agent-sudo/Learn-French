// Plays the recordings of phrases and lines.
// On an iPhone, a page may only start sound by itself through an <audio> element that a tap has prepared.
// So the whole app shares one, and the first tap anywhere prepares it.
import { announce, h } from './dom.js';
import { entry, plain, typeset } from './french.js';
import { icon } from './icons.js';

const audio = new Audio();
let tell = () => {}; // informs the buttons that started the current recording
let voice = null; // plays the learner's own voice

addEventListener('click', () => { if (audio.paused) audio.load(); }, { once: true, capture: true });
addEventListener('hashchange', stop);
audio.addEventListener('ended', () => tell('ready'));
audio.addEventListener('error', () => tell('failed'));

/** Where the recordings are: of a phrase or a line, and of a single sound. */
export const recording = (unit, id, slow = false) => `audio/${unit.id}/${id}${slow ? '-slow' : ''}.mp3`;
export const singleSound = (name) => `audio/sounds/${name}.mp3`;

export function stop() {
  audio.pause();
  voice?.close();
  voice = null;
  tell('ready');
  tell = () => {};
}

/**
 * Play a recording. report is told what happens: 'playing', 'ready' (it is over),
 * 'blocked' (the browser wants a tap first) or 'failed' (it could not be loaded).
 * follow is told, many times a second, how many seconds have been played, and null at the end.
 */
async function play(file, { report = () => {}, follow } = {}) {
  stop();
  tell = report;
  audio.src = file;
  try {
    await audio.play();
    if (tell !== report || audio.paused) return;
    report('playing');
    if (follow) step();
  } catch (error) {
    if (tell !== report || error.name === 'AbortError') return; // another recording took over
    report(error.name === 'NotAllowedError' ? 'blocked' : 'failed');
  }
  function step() {
    const on = tell === report && !audio.paused && !audio.ended;
    follow(on ? audio.currentTime : null);
    if (on) requestAnimationFrame(step);
  }
}

/** Say a phrase or a line of a unit. */
export const say = (unit, id, { slow = false, ...options } = {}) => play(recording(unit, id, slow), options);

/** Say one single sound, by the name of its recording. */
export const saySound = (name, options) => play(singleSound(name), options);

/** Play the learner's own voice: samples that microphone.js recorded. It is not a file, so the shared player cannot do it. */
export function replay({ sound, rate }, report) {
  stop();
  tell = report;
  const player = new AudioContext();
  voice = player;
  const buffer = player.createBuffer(1, sound.length, rate);
  buffer.copyToChannel(sound, 0);
  const source = player.createBufferSource();
  source.buffer = buffer;
  source.connect(player.destination);
  source.addEventListener('ended', () => { if (voice === player) stop(); });
  source.start();
  report('playing');
}

/** Load recordings that will be needed soon, so that they start without a pause. */
const loaded = new Set();
export function warm(files) {
  for (const file of files.filter((name) => !loaded.has(name))) {
    loaded.add(file);
    fetch(file, { priority: 'low' }).catch(() => loaded.delete(file));
  }
}

const HINTS = {
  blocked: 'Tap “Listen” to hear it.',
  failed: 'The recording could not be loaded. Check your connection, then tap “Listen”.',
};

/**
 * The "Listen" and "Slowly" buttons of a phrase. play() starts the recording without a tap.
 * follow: is told how far the slow recording is. more: another button for the same row.
 */
export function listen(unit, id, { follow, more } = {}) {
  const hint = h('p', { class: 'listen-hint', role: 'status' });
  const buttons = [
    h('button', { type: 'button', class: 'button quiet', onclick: () => start() }, icon('sound'), 'Listen'),
    h('button', { type: 'button', class: 'button quiet', onclick: () => start(true) }, 'Slowly'),
  ];
  function start(slow = false) {
    say(unit, id, { slow, follow: slow ? follow : undefined, report: (state) => {
      buttons[Number(slow)].dataset.state = state;
      hint.textContent = HINTS[state] ?? '';
    } });
  }
  return { element: h('div', { class: 'listen' }, buttons, more, hint), play: start };
}

/** A button that is only a speaker. tapped() runs as well. */
function speaker(label, file, tapped = () => {}) {
  const button = h('button', { type: 'button', class: 'listen-small', 'aria-label': label, onclick: () => {
    play(file, { report: (state) => {
      button.dataset.state = state;
      button.replaceChildren(icon(state === 'failed' ? 'muted' : 'sound'));
      if (state === 'failed') announce('The recording could not be loaded. Check your connection.');
    } });
    tapped();
  } }, icon('sound'));
  return button;
}

/** A small "Listen" button for a phrase or a line, for lists. */
export const listenSmall = (unit, id) => speaker(`Listen to “${typeset(plain(entry(unit, id).fr))}”`, recording(unit, id));

/** A small "Listen" button for one single sound. */
export const listenSound = (name, label, tapped) => speaker(label, singleSound(name), tapped);
