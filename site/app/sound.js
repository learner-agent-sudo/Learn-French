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

const path = (unit, id, slow = false) => `audio/${unit.id}/${id}${slow ? '-slow' : ''}.mp3`;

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
 */
export async function say(unit, id, { slow = false, report = () => {} } = {}) {
  stop();
  tell = report;
  audio.src = path(unit, id, slow);
  try {
    await audio.play();
    if (tell === report && !audio.paused) report('playing');
  } catch (error) {
    if (tell !== report || error.name === 'AbortError') return; // another recording took over
    report(error.name === 'NotAllowedError' ? 'blocked' : 'failed');
  }
}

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
export function warm(unit, ids) {
  for (const file of ids.map((id) => path(unit, id)).filter((name) => !loaded.has(name))) {
    loaded.add(file);
    fetch(file, { priority: 'low' }).catch(() => loaded.delete(file));
  }
}

const HINTS = {
  blocked: 'Tap “Listen” to hear it.',
  failed: 'The recording could not be loaded. Check your connection, then tap “Listen”.',
};

/** The "Listen" and "Slowly" buttons of a phrase. play() starts the recording without a tap. */
export function listen(unit, id) {
  const hint = h('p', { class: 'listen-hint', role: 'status' });
  const buttons = [
    h('button', { type: 'button', class: 'button quiet', onclick: () => play() }, icon('sound'), 'Listen'),
    h('button', { type: 'button', class: 'button quiet', onclick: () => play(true) }, 'Slowly'),
  ];
  function play(slow = false) {
    say(unit, id, { slow, report: (state) => {
      buttons[Number(slow)].dataset.state = state;
      hint.textContent = HINTS[state] ?? '';
    } });
  }
  return { element: h('div', { class: 'listen' }, buttons, hint), play };
}

/** A small "Listen" button, for lists. */
export function listenSmall(unit, id) {
  const button = h('button', { type: 'button', class: 'listen-small', 'aria-label': `Listen to “${typeset(plain(entry(unit, id).fr))}”`, onclick: () => {
    say(unit, id, { report: (state) => {
      button.dataset.state = state;
      button.replaceChildren(icon(state === 'failed' ? 'muted' : 'sound'));
      if (state === 'failed') announce('The recording could not be loaded. Check your connection.');
    } });
  } }, icon('sound'));
  return button;
}
