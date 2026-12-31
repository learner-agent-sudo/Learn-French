// Plays the recordings of phrases and lines.
// On an iPhone, a page may only start sound by itself through an <audio> element that a tap has prepared.
// So the whole app shares one, and the first tap anywhere prepares it.
import { announce, h } from './dom.js';
import { entry, plain, typeset } from './french.js';
import { icon } from './icons.js';

const audio = new Audio();
let tell = () => {}; // informs whoever started the current sound
let player; // for the learner's own voice, which is not a file
let voice = null; // the learner's voice that is being played

addEventListener('click', () => { if (audio.paused) audio.load(); }, { once: true, capture: true });
addEventListener('hashchange', stop);
audio.addEventListener('ended', () => tell('ready', true));
audio.addEventListener('error', () => tell('failed'));

/** Where the recordings are: of a phrase or a line, and of a single sound. */
export const recording = (unit, id, slow = false) => `audio/${unit.id}/${id}${slow ? '-slow' : ''}.mp3`;
export const singleSound = (name) => `audio/sounds/${name}.mp3`;

export function stop() {
  silence(false);
}

function silence(over) {
  audio.pause();
  voice?.stop();
  voice = null;
  player?.suspend();
  tell('ready', over);
  tell = () => {};
}

/** Something else will be heard: a film. From now on, report is told 'ready' when it has to stop. */
export function takeOver(report) {
  stop();
  tell = report;
}

/**
 * Play a recording. report is told what happens: 'playing', 'ready' (it was played to its end if the second word is true, or else it was stopped),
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

/** Get the player for the learner's voice ready. An iPhone only allows this during a tap. After that, it may play later as well. */
export function prepareVoice() {
  player ??= new AudioContext();
  player.resume();
}

/** Play the learner's own voice: samples that microphone.js recorded. */
export function replay({ sound, rate }, report) {
  stop();
  tell = report;
  prepareVoice();
  const buffer = player.createBuffer(1, sound.length, rate);
  buffer.copyToChannel(sound, 0);
  const source = player.createBufferSource();
  voice = source;
  source.buffer = buffer;
  source.connect(player.destination);
  source.addEventListener('ended', () => { if (voice === source) silence(true); });
  source.start();
  report('playing');
}

/** Start a sound, with start(report), and wait. -> was it played to its end, without being interrupted? */
export const toItsEnd = (start) => new Promise((resolve) => { start((state, over = false) => { if (state !== 'playing') resolve(over); }); });

/** Load recordings that will be needed soon, so that they start without a pause. */
const loaded = new Set();
export function warm(files) {
  for (const file of files.filter((name) => !loaded.has(name))) {
    loaded.add(file);
    fetch(file, { priority: 'low' }).catch(() => loaded.delete(file));
  }
}

const HINTS = {
  blocked: (name) => `Tap “${name}” to hear it.`,
  failed: (name) => `The recording could not be loaded. Check your connection, then tap “${name}”.`,
};

/** A row of buttons, each for one recording: [{ name, file, follow }]. play(index) starts one without a tap. more: another button for the same row. */
export function players(list, more) {
  const hint = h('p', { class: 'listen-hint', role: 'status' });
  const buttons = list.map(({ name }, index) => h('button', { type: 'button', class: 'button quiet', onclick: () => start(index) }, index === 0 && icon('sound'), name));
  function start(index = 0) {
    const { name, file, follow } = list[index];
    play(file, { follow, report: (state) => {
      buttons[index].dataset.state = state;
      hint.textContent = HINTS[state]?.(name) ?? '';
    } });
  }
  return { element: h('div', { class: 'listen' }, buttons, more, hint), play: start };
}

/** The "Listen" and "Slowly" buttons of a phrase. follow: is told how far the slow recording is. */
export const listen = (unit, id, { follow, more } = {}) => players([{ name: 'Listen', file: recording(unit, id) }, { name: 'Slowly', file: recording(unit, id, true), follow }], more);

const PAUSE = 450; // thousandths of a second between two recordings that are compared

/** Play recordings one after the other. lit(index) is told which one is playing, and lit(-1) that none is. -> 'ready', or what went wrong, as for play() */
export async function inTurn(files, lit) {
  for (const [index, file] of files.entries()) {
    let report;
    const state = await new Promise((over) => {
      report = (now) => { if (now === 'playing') lit(index); else over(now); };
      play(file, { report });
    });
    lit(-1);
    if (state !== 'ready') return state;
    await new Promise((go) => { setTimeout(go, PAUSE); });
    if (tell !== report) break; // meanwhile, something else was played, or stopped this
  }
  return 'ready';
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
