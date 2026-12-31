// What all exercises share in which the learner speaks: a phrase with a mark under each sound, the button of the microphone, and the answer to a recording.
import { correct, correctVowel } from '../coach.js';
import { h } from '../dom.js';
import { entry, plain, typeset } from '../french.js';
import { icon } from '../icons.js';
import { OWN, soundsIn } from '../letters.js';
import { hear } from '../listener.js';
import { record } from '../microphone.js';
import { replay, stop } from '../sound.js';
import { heardIn, trainingsFor, vowelOf } from '../training.js';

const NOISY = 20; // with fewer decibels between voice and room, the marks are less certain: the learner is told

const BUTTON = { wait: 'One moment…', on: 'Speak now', speaking: 'I am listening…', judging: 'Checking…' };
const PROBLEMS = { // {button}: the name of the button
  closed: 'The microphone is still off. Tap “{button}” again, and choose “Allow while visiting the site”.',
  blocked: 'Your browser blocks the microphone for this app. In Chrome, tap the three dots at the top right, then Settings, Site settings, Microphone. Under “Blocked”, tap this site, then “Allow”. Is it not there? Then open your phone’s Settings, Apps, Chrome, Permissions, Microphone, and allow it.',
  missing: 'I cannot reach a microphone. If you opened this page inside another app, open it in Chrome instead.',
  busy: 'Another app is using the microphone. Close it, then try again.',
  dead: 'Your phone sends only silence. Swipe down twice from the top of the screen, and switch the microphone on.',
  silence: 'I did not hear you. Hold the phone closer to your mouth, and speak a little louder.',
  noise: 'It is too noisy here: I cannot tell your voice from the rest. Try a quieter place, or hold the phone closer.',
  failed: 'The recording did not work. Check your connection, then try again.',
};
const PAUSE = { short: 1.1, long: 1.9 }; // seconds of silence that end a recording: longer if the phrase itself has a pause

/** A phrase in large letters. Each group of letters that writes a sound can be marked. Silent letters are in pencil, and words of the learner's own in a box. */
export function lettering(fr, groups, tag = 'p') {
  const words = [h('span', { class: 'word' })];
  const spans = groups.map(({ letters, sounds, silent }) => {
    if (sounds || silent) {
      const span = h('span', { class: silent ? 'sound silent' : sounds.includes(OWN) ? 'sound own' : 'sound' }, typeset(letters));
      words.at(-1).append(span);
      return span;
    }
    const [, sign, space] = typeset(letters).match(/^(.*?)( ?)$/); // a comma stays with its word; the space after it is where a line may end
    words.at(-1).append(sign);
    if (space || sign === '-') words.push(space, h('span', { class: 'word' }));
    return null;
  });
  return {
    element: h(tag, { class: 'sounds', lang: 'fr' }, h('span', { class: 'unseen' }, plain(typeset(fr))), h('span', { 'aria-hidden': 'true' }, words)),
    /** marks: from the listener. The worst mark of a group counts. */
    mark(marks) {
      spans.forEach((span, group) => {
        const [worst] = ['off', 'unsure', 'right'].filter((mark) => marks.some((one) => one.group === group && one.mark === mark && (one.sound || mark !== 'right')));
        if (worst) span.dataset.mark = worst;
        else delete span?.dataset.mark;
      });
    },
  };
}

/** What the marks mean. */
export const legend = () => h('ul', { class: 'legend' }, [
  ['right', 'on', 'You said this sound.'], ['off', 'u', 'I heard something else.'], ['unsure', 'e', 'I am not sure.'], [null, 'r', 'No mark: I cannot judge the r.'],
].map(([mark, letters, meaning]) => h('li', {}, h('span', { class: 'sounds', lang: 'fr' }, h('span', { class: 'sound', 'data-mark': mark }, letters)), h('span', {}, meaning))));

/** The same, folded up: it is shown once there are marks. */
export const marksExplained = () => h('details', { hidden: true }, h('summary', {}, 'What do the marks mean?'), legend());

/** The "You" button, which plays the learner's own voice. own(): their latest recording. It is shown once there is one. */
export function yourVoice(own) {
  const button = h('button', { type: 'button', class: 'button quiet', hidden: true, onclick: () => replay(own(), (state) => { button.dataset.state = state; }) }, icon('play'), 'You');
  return button;
}

/**
 * The microphone: a button that starts a recording and ends it, and a line for what goes wrong.
 * name      the word on the button     press()   a tap on it while it is 'ready'
 * changed   is told its state: 'ready', 'wait', 'on' and 'speaking' while it would hear everything that the app plays, and 'judging'
 * -> button, hint
 *    take(texts, judge): records the learner, who is to say one of these texts. -> what judge(recording) makes of it, or undefined if there is no recording: then the hint says why
 *    leave(): ends a recording and throws it away. -> a promise
 */
export function microphone({ name, press, changed }) {
  let taking; // the recording in progress
  const hint = h('p', { class: 'mic-hint', role: 'status' });
  const words = h('span', {}, name);
  const button = h('button', { type: 'button', class: 'button mic', 'data-state': 'ready', onclick: () => {
    if (button.dataset.state === 'ready') press();
    else if (['on', 'speaking'].includes(button.dataset.state)) taking.stop(); // no need to wait for the pause at the end
  } }, icon('microphone'), words);

  function show(state) {
    button.dataset.state = state;
    button.style.setProperty('--level', 0);
    words.textContent = BUTTON[state] ?? name;
    button.setAttribute('aria-disabled', String(['wait', 'judging'].includes(state))); // a button that is truly switched off would lose the keyboard
    changed(state);
  }

  async function take(texts, judge) {
    stop();
    hint.textContent = '';
    show('wait');
    const pauses = texts.some((fr) => /[,.!?] \S/.test(plain(fr).replace(/ ([!?])/g, '$1')));
    taking = record({ pause: pauses ? PAUSE.long : PAUSE.short }, (news) => {
      if (typeof news === 'number') button.style.setProperty('--level', news.toFixed(2));
      else if (news === 'asking') hint.textContent = 'Your browser asks for the microphone. Choose “Allow while visiting the site”.';
      else {
        hint.textContent = '';
        show(news);
      }
    });
    const recording = await taking.over;
    if (recording.problem) {
      hint.textContent = (PROBLEMS[recording.problem] ?? '').replace('{button}', name); // there is nothing to say if the learner left
      show('ready');
      return undefined;
    }
    show('judging');
    const slow = setTimeout(() => { hint.textContent = 'Your phone is working on it. The first answer takes longest.'; }, 4000);
    try {
      return await judge(recording);
    } finally {
      clearTimeout(slow);
      hint.textContent = '';
      show('ready');
    }
  }

  return { button, hint, take, async leave() { taking?.leave(); await taking?.over; } };
}

/**
 * Let the listener judge a recording.
 * phrases    what may be said, each as a list of groups: see letters.js
 * others     names of phrases and lines that might be said instead     trained   the vowel that counts, in a vowel training
 * misheard(fr), unclear(said)   what to say if it was another phrase, and if it cannot be recognised at all
 * -> said, the number of the phrase, its marks, and what player.js needs for the answer. { failed } if the listener does not work, and null if the learner left
 */
export async function judged(unit, { samples, clear, early }, { phrases, others, trained, misheard, unclear }) {
  try {
    const heard = await hear(samples, { phrases, others: others.map((id) => [id, soundsIn(entry(unit, id).ipa)]), strict: Boolean(trained) });
    const { said } = heard;
    const marks = trained ? heard.marks.filter(({ sound }) => sound && vowelOf(unit.vowels, sound) === trained) : heard.marks; // those that count
    const { verdict, tally, notes, faults, doubt } = trained ? correctVowel(phrases[said], heard, marks) : correct(phrases[said], heard);
    const cut = early && verdict !== 'right' && 'You may have begun before I was listening. Wait for “Speak now”.';
    if (verdict === 'other' || verdict === 'unclear') {
      return { said, marks: [], verdict: 'again', notes: [cut, verdict === 'other' ? misheard(entry(unit, heard.other).fr) : unclear(said)].filter(Boolean) };
    }
    return {
      said, marks, verdict, tally, faults, notes: [cut, ...notes, clear < NOISY && 'It is noisy around you, so I may be wrong.'].filter(Boolean),
      vowels: heardIn(unit.vowels, trained ? marks : marks.filter(({ mark }) => mark !== 'unsure')), train: trained ? [] : trainingsFor(unit.vowels, doubt ? [doubt] : faults),
    };
  } catch (error) {
    if (error.name === 'AbortError') return null;
    console.error(error);
    return { failed: 'The listener does not work right now. Your phone may be short of memory: closing other apps can help.' };
  }
}

/** What an answer is worth. tries: how often it was said. best: the best score so far, or null. Saying it again never makes it worse, so that practice is free. */
export const worth = (verdict, tries, best) => Math.max(best ?? 0, { right: tries > 1 ? 0.5 : 1, nearly: 0.5, wrong: 0 }[verdict]);
