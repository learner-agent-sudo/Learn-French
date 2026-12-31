// The film of a conversation. It stays above the steps about it, and every step says what it plays.
// An iPhone only lets a film start by itself once a tap has started it. So all films share one element, like the recordings in sound.js.
import { h } from './dom.js';
import { icon } from './icons.js';
import { takeOver } from './sound.js';
import { away } from './video.js';

const SLOW = 0.75; // times the normal speed
const LEAD = 0.12; // how many seconds of the film are played before the first word of a line,
const TAIL = 0.2; // and after its last one
const EARLY = 0.05; // a word lights up a little before it is heard: the eye needs longer than the ear

/** Who made the films. More about them is in about.js. */
const SOURCES = {
  fi: ['Français interactif', 'fr', ', University of Texas at Austin, CC BY 3.0'],
  fsi: ['FSI French Basic Course', 'en', '. An acted scene, sound only'],
};

const screen = h('video', { playsinline: true, preload: 'auto' });
const KIND = screen.canPlayType('video/webm; codecs="vp9, opus"') ? 'webm' : 'mp4'; // older iPhones know only the second
let end = () => {}; // ends what is being played: 'over', 'stopped', 'blocked' or 'failed'
let halt = () => {}; // the film has to wait for more of it to arrive

screen.addEventListener('pause', () => { if (screen.paused) end(screen.ended ? 'over' : 'stopped'); }); // the phone does this too, for example when a call comes in
screen.addEventListener('error', () => end('failed'));
screen.addEventListener('waiting', () => halt());
document.addEventListener('visibilitychange', () => { if (document.hidden) end('stopped'); });

/**
 * Play from one moment to another. report is told 'wait' and 'playing', and follow, many times a second, how far the film is. -> a promise of how it ended
 * Whether it plays can only be seen from its position: in Safari's engine, after a jump, neither play() nor the event "playing" tells it.
 */
function run(from, to, { slow, report, follow }) {
  takeOver(() => end('stopped')); // when something else wants to be heard. It also ends what was played until now.
  return new Promise((resolve) => {
    let on = true;
    const mine = (how) => {
      on = false;
      end = halt = () => {};
      screen.pause();
      resolve(how);
    };
    end = mine;
    halt = () => report('wait');
    halt();
    if (screen.error) screen.load(); // try again
    screen.playbackRate = slow ? SLOW : 1;
    if (Math.abs(screen.currentTime - from) > 0.02) screen.currentTime = from;
    screen.play().catch(({ name }) => { if (on) mine({ NotAllowedError: 'blocked', AbortError: 'stopped' }[name] ?? 'failed'); });
    let last = screen.currentTime;
    (function step() {
      if (!on) return;
      const now = screen.currentTime;
      if (!screen.seeking && now !== last) {
        if (now >= to) return mine('over');
        report('playing');
        follow(now);
      }
      last = now;
      requestAnimationFrame(step);
    }());
  });
}

/** The first letter of a name, without "Mrs". */
const initial = (who) => who.split(' ').at(-1)[0];

/**
 * element      the picture, which stays in view, with a button over it
 * by           a line that says who made the film
 * show(step)   puts the film of a step on the screen. step.play: the lines that a tap on it plays, if not all
 * tapped(act)  a tap on the film does this instead, until the next step. Without an act, it does nothing
 * look(lines)  shows who will say these lines, before they do
 * play(lines, options), stop()
 * says()       the captions of this film
 */
export function film({ id: unit, conversation, films }) {
  if (!films) throw new Error(`films/${unit}.json is missing`);
  let name; // the film on the screen
  let tap; // what a tap on it does
  let turn = 0; // counts what was played, so that the last one has the last word

  const button = h('button', { type: 'button', class: 'film-button', onclick: () => (element.dataset.state === 'ready' ? tap() : stop()) });
  const picture = h('div', { class: 'film-picture' });
  const element = h('section', { class: 'film', 'aria-label': 'Film' }, picture);
  const by = h('p', { class: 'film-by' });

  function report(state) { // 'ready', 'wait' or 'playing'
    if (element.dataset.state === state) return;
    element.dataset.state = state;
    button.replaceChildren(icon(state === 'ready' ? 'play' : 'pause'));
    button.setAttribute('aria-label', state === 'ready' ? 'Play the film' : 'Pause the film');
  }

  /** Where these lines are, from one moment to another. Lines that follow each other are one piece. */
  function piecesOf(ids) {
    const all = Object.entries(films[name].lines);
    const pieces = [];
    all.forEach(([id, [starts, over]], index) => {
      if (!ids.includes(id)) return;
      const before = all[index - 1]?.[1][1] ?? 0;
      const after = all[index + 1]?.[1][0][0] ?? films[name].seconds;
      const to = Math.max(over, Math.min(over + TAIL, after - EARLY));
      if (index && ids.includes(all[index - 1][0])) pieces.at(-1)[1] = to;
      else pieces.push([Math.max(starts[0] - LEAD, before), to]);
    });
    return pieces;
  }

  /** What is being said at a moment: a line, and the number of its word, or -1 between two words. */
  function saidAt(time) {
    const line = Object.entries(films[name].lines).findLast(([, [[start]]]) => start - EARLY <= time);
    if (!line) return [null, -1];
    const [starts, over] = line[1];
    return [line[0], time > over + EARLY ? -1 : starts.findLastIndex((start) => start - EARLY <= time)];
  }

  function tapped(act) {
    tap = act;
    button.disabled = !act;
  }

  function look(lines) {
    const [[from]] = piecesOf(lines);
    if (Math.abs(screen.currentTime - from) > 0.02) screen.currentTime = from;
  }

  function show({ film: next, play: lines }) {
    tapped(() => play(lines));
    if (next === name) return;
    name = next;
    const { by: maker, sound, lines: says } = conversation.films[name];
    const [title, lang, more] = SOURCES[maker];
    const file = `films/${unit}/${name}`;
    screen.src = `${file}.${KIND}`;
    if (sound) screen.removeAttribute('poster');
    else screen.setAttribute('poster', `${file}.webp`);
    const people = [...new Set(Object.values(says).map(({ who }) => who))];
    picture.replaceChildren(sound ? h('ul', { class: 'voices' }, people.map((who) => h('li', { 'data-who': who }, h('b', { 'aria-hidden': 'true' }, initial(who)), who))) : screen, button);
    picture.toggleAttribute('data-sound', Boolean(sound));
    by.replaceChildren('From ', away('#/about', h('span', { lang }, title)), more);
    report('ready');
  }

  const stop = () => end('stopped');

  /**
   * lines: their names, or nothing for the whole film
   * follow(line, word): is told what is being said, and (null) at the end. See saidAt()
   * -> how it ended: 'over', 'stopped', 'blocked' (the browser wants a tap first) or 'failed' (it could not be loaded)
   */
  async function play(lines, { slow = false, follow = () => {} } = {}) {
    const mine = ++turn;
    const speakers = [...picture.querySelectorAll('[data-who]')];
    const { lines: says } = conversation.films[name];
    let how;
    let last = '';
    const tell = (line, word) => {
      if (last === `${line} ${word}`) return;
      last = `${line} ${word}`;
      for (const speaker of speakers) speaker.toggleAttribute('data-lit', word >= 0 && speaker.dataset.who === says[line].who);
      follow(line, word);
    };
    const said = (time) => {
      const [line, word] = saidAt(time);
      if (!lines || lines.includes(line)) tell(line, word); // not the end of the line before
    };
    for (const [from, to] of lines ? piecesOf(lines) : [[0, Infinity]]) {
      how = await run(from, to, { slow, report, follow: said });
      if (how !== 'over') break;
    }
    tell(null, -1);
    if (mine === turn) report('ready');
    return how;
  }

  return { element, by, show, play, stop, tapped, look, says: () => conversation.films[name].lines };
}
