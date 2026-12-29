// Plays a lesson: shows one step at a time, checks each answer, and brings back what was wrong.
import { inShort } from './coach.js';
import { letterLine } from './boxes.js';
import { nextPart, parts, resume, stepsOf } from './course.js';
import { announce, h, toTop } from './dom.js';
import { changesWithSound, open } from './exercises/index.js';
import { entry, phrases as pieces, phrasesIn, plain, typeset } from './french.js';
import { icon } from './icons.js';
import { boxesOf, recordingOf } from './letters.js';
import { REMARKS, REWARD } from './remarks.js';
import { advance, begin, current, isReturning, passed, score } from './session.js';
import { listenSmall, recording, singleSound, stop, warm } from './sound.js';
import { canSave, progress, record, save, turnTo, unfinished } from './store.js';
import { video } from './video.js';
import { explain, french, unitName } from './write.js';

/** "Say *Salu[t]*." -> "Say Salut." */
const spokenText = (text) => pieces(text).map((piece) => piece.text ?? plain(piece.french)).join('');

/** The recordings a step will need: phrases and lines, and the single sounds of a word that is written. A phonics card starts with the slow one. */
function recordingsOf(unit, step) {
  if (step.do === 'grasp') return [];
  const spoken = [step.phrase, step.line, step.answer, ...(step.examples ?? []), ...Object.keys(step.forms ?? {}), ...(step.lines ?? []).map((line) => line.says)].filter(Boolean);
  const boxes = ['sounds', 'boxes', 'write'].includes(step.do) ? boxesOf(unit, step.phrase)?.flat() ?? [] : [];
  const keys = [...boxes.map((box) => box.key), ...(step.do === 'boxes' ? step.extra : []), step.do === 'says' && step.key].filter(Boolean);
  return [...spoken.map((id) => recording(unit, id, step.do === 'sounds')), ...keys.map((key) => singleSound(recordingOf(unit.letters, key)))];
}

/** hears: can the app hear the learner? See listener.js. */
export function lesson(unit, part, { hears = false } = {}) {
  const about = parts(unit, progress()).find((item) => item.part === part);
  const listening = part === 'watch'; // the video is the sound here, so the app itself only speaks when asked to
  let session = resume(unfinished(about.id), unit, part) ?? begin(about.id, stepsOf(unit, part, progress()));
  let exercise; // the step on the screen
  let state; // 'card', 'answering' or 'checked'
  let goesOn = false; // a conversation has more replies to come
  let settle = () => {}; // remembers a result that the learner may still improve by trying again
  let answered = 0; // varies the teacher's remarks

  const done = h('span', {});
  const bar = h('div', { class: 'progress', role: 'progressbar', 'aria-label': 'Progress in this lesson', 'aria-valuemin': 0, 'aria-valuemax': session.steps.length }, done);
  bar.style.setProperty('--steps', session.steps.length);
  const sound = h('button', { type: 'button', role: 'switch', class: 'plain-button', onclick: () => setQuiet(!progress().quiet) });
  const stage = h('div', { class: 'stage' });
  const feedback = h('div', { class: 'feedback' });
  const giveUp = h('button', { type: 'button', class: 'button quiet', onclick: () => answer(exercise.check(true)) }, 'I don’t know');
  const again = h('button', { type: 'button', class: 'button', onclick: repeat }, 'Say it again');
  const go = h('button', { type: 'submit', class: 'button' });
  const actions = h('div', { class: 'actions', onmousedown: (event) => event.preventDefault() }, giveUp, again, go); // a phone's keyboard stays open while a word is corrected
  const foot = h('div', {}, actions);
  const form = h('form', { class: 'lesson-form', novalidate: true, onsubmit: submit, onkeydown: (event) => {
    if (event.key === 'Enter' && event.repeat) event.preventDefault(); // holding the key down must not skip the correction
  } }, stage, h('div', { class: 'lesson-foot' }, feedback, foot));
  const top = h('header', { class: 'lesson-top' }, h('a', { class: 'plain-button', href: `#/unit/${unit.id}`, 'aria-label': 'Close this lesson' }, icon('close')), bar, !listening && sound);
  const all = [top, listening && video(unit.watch.video), form].filter(Boolean);
  const page = h('div', { class: 'lesson' }, all);

  function drawTop() {
    const count = passed(session);
    bar.setAttribute('aria-valuenow', count);
    done.style.width = `${(100 * count) / session.steps.length}%`;
    const { quiet } = progress();
    sound.replaceChildren(icon(quiet ? 'muted' : 'sound'), h('span', {}, 'Sound ', h('span', { 'aria-hidden': 'true' }, quiet ? 'off' : 'on')));
    sound.setAttribute('aria-checked', String(!quiet));
  }

  function setQuiet(quiet) {
    stop();
    save({ quiet });
    drawTop();
    if (state === 'answering' && changesWithSound(current(session))) show(); // other steps go on where they were
  }

  /** Put the current step on the screen. */
  function show() {
    const step = current(session);
    drawTop();
    if (!step) return finish();
    exercise = open(step, {
      unit,
      hears,
      returning: isReturning(session),
      get quiet() { return listening || progress().quiet; },
      ready: (yes) => { if (state === 'answering') go.disabled = !yes; },
      finish: () => answer(exercise.check()),
      skip: () => { goTo(advance(session, true, true)); show(); },
      mute: () => setQuiet(true),
    });
    const label = isReturning(session) ? 'Once more' : exercise.label;
    stage.replaceChildren(...[label && h('p', { class: 'step-label' }, label), exercise.title, ...exercise.body].filter(Boolean));
    ask(exercise.check ? 'answering' : 'card');
    if (page.isConnected) {
      toTop(stage);
      exercise.start?.();
    }
    return warm(session.queue.slice(0, 3).flatMap((index) => recordingsOf(unit, session.steps[index])));
  }

  function goTo(next) {
    session = next;
    save({ session });
  }

  /** Wait for an answer, or, for a card, for the learner to go on. */
  function ask(next) {
    state = next;
    feedback.replaceChildren();
    delete form.dataset.verdict;
    foot.replaceChildren(exercise.foot ?? actions);
    again.hidden = true;
    go.classList.remove('quiet');
    go.hidden = Boolean(exercise.byItself);
    go.disabled = state === 'answering';
    go.textContent = state === 'card' ? 'Continue' : 'Check';
    giveUp.hidden = state === 'card' || !exercise.skip;
  }

  function submit(event) {
    event.preventDefault();
    if (state === 'answering') return exercise.byItself ? undefined : answer(exercise.check());
    if (state === 'card') goTo(advance(session, true));
    else if (goesOn) {
      ask('answering');
      return exercise.next();
    } else settle();
    return show();
  }

  /** Try the same step once more. The advice stays in view, because now it is needed. */
  function repeat() {
    const advice = feedback.querySelector('.notes');
    settle = () => {};
    ask('answering');
    if (advice) feedback.append(advice);
    exercise.again();
  }

  /** Show how the answer was, remember it, and prepare what comes next. */
  function answer({ verdict, notes, results, answer: id, helped, retry, again: mayRepeat = false, faults = [], more = false, done: allRight = verdict === 'right' }) {
    if (faults.length) goTo({ ...session, faults: [...(session.faults ?? []), ...faults] }); // for the last screen
    const [remark, meaning] = REMARKS[verdict]?.[answered % REMARKS[verdict].length] ?? [];
    const [index] = session.queue;
    const next = retry || more ? session : advance(session, allRight, helped);
    const comesBack = next !== session && next.queue.includes(index);
    settle = () => {
      settle = () => {};
      record(unit.id, exercise.as, results);
      goTo(next);
    };
    if (!retry) {
      answered += 1;
      goesOn = more;
      if (!mayRepeat) settle();
    }
    if (verdict) form.dataset.verdict = verdict;
    feedback.replaceChildren(...[
      remark && h('p', { class: 'remark' }, h('b', { lang: 'fr' }, typeset(remark)), ' ', h('span', {}, retry ? `${meaning} Correct it and check again.` : meaning)),
      id && h('div', { class: 'right-answer' }, listenSmall(unit, id), h('p', {}, french(entry(unit, id).fr, 'b'), ' ', h('span', { class: 'meaning' }, entry(unit, id).en))),
      notes.length > 0 && h('ul', { class: 'notes' }, notes.map((note) => h('li', {}, explain(note)))),
      comesBack && h('p', { class: 'comes-back' }, verdict === 'right' ? 'This conversation comes back before the end, because of an earlier reply.' : 'This one comes back before the end.'),
    ].filter(Boolean));
    announce([{ right: 'Right.', nearly: 'Almost.', wrong: 'Not right.' }[verdict], id && verdict !== 'right' ? `The answer is ${plain(entry(unit, id).fr)}` : '', ...notes.map(spokenText)].filter(Boolean).join(' '));
    drawTop();
    if (retry) return exercise.retry();
    state = 'checked';
    foot.replaceChildren(actions);
    giveUp.hidden = true;
    const better = Boolean(mayRepeat && verdict && verdict !== 'right'); // then trying again is the first choice
    again.hidden = !mayRepeat;
    again.classList.toggle('quiet', !better);
    go.classList.toggle('quiet', better);
    go.hidden = false;
    go.disabled = false;
    go.textContent = 'Continue';
    return (better ? again : go).focus({ preventScroll: true });
  }

  /** The last screen: a "bon point", the score, and what deserves another look. */
  function finish() {
    stop();
    const { first, exercises } = score(session);
    const marked = part !== 'aloud' || progress().log.some(([when, , kind]) => when >= session.began && kind === 'aloud'); // without the listener, nothing is
    const sounds = inShort(unit, session.faults ?? []);
    const weak = progress().log.filter(([when, , , result]) => when >= session.began && result < 1).map(([, name]) => name.split('/'));
    const names = weak.filter(([where, name]) => where === unit.id && entry(unit, name)).map(([, name]) => name);
    const missed = [...new Set(names)].filter((id) => unit.phrases[id] || !phrasesIn(unit, id).some((phrase) => names.includes(phrase))); // a line, or else the phrases in it
    const letters = [...new Set(weak.filter(([where, name]) => where === 'letters' && unit.letters[name]).map(([, name]) => name))];
    save({ session: null, lessons: { ...progress().lessons, [session.id]: Date.now() } });
    const next = nextPart(parts(unit, progress()));
    page.replaceChildren(h('div', { class: 'finish' },
      h('div', { class: 'bon-point', 'aria-hidden': 'true' }, h('b', {}, REWARD.one), h('span', {}, about.name)),
      h('h1', {}, `${about.name} is done`),
      h('p', {}, marked ? `${first} of ${exercises} exercises right first time.` : 'Nothing was marked this time, so there is no score.'),
      sounds.length > 0 && h('section', { 'aria-labelledby': 'sounds' },
        h('h2', { id: 'sounds' }, 'Your sounds to practise'),
        h('ul', { class: 'sounds-left' }, sounds.map(({ advice, example }) => h('li', {}, listenSmall(unit, example), h('p', {}, explain(advice)))))),
      missed.length + letters.length > 0 && h('section', { 'aria-labelledby': 'missed' },
        h('h2', { id: 'missed' }, 'Worth another look'),
        missed.length > 0 && h('ul', { class: 'phrases' }, missed.map((id) => h('li', {}, listenSmall(unit, id), french(entry(unit, id).fr), h('span', { class: 'meaning' }, entry(unit, id).en)))),
        letters.length > 0 && h('ul', { class: 'letter-lines' }, letters.map((key) => letterLine(unit.letters, key)))),
      !canSave() && h('p', { class: 'warning' }, 'Your browser is not keeping your progress. This is normal in a private window.'),
      h('div', { class: 'finish-next' },
        next.part !== part ? h('a', { class: 'button', href: next.address }, `${next.name}: ${next.part === 'check' ? '12 mixed questions' : next.title}`)
          : unit.next && h('a', { class: 'button', href: `#/unit/${unit.next.id}` }, unitName(unit.next)),
        next.part === part && h('button', { type: 'button', class: unit.next ? 'button quiet' : 'button', onclick: restart }, 'Practise again'),
        h('a', { href: `#/unit/${unit.id}` }, 'Back to the unit')),
      h('p', { class: 'aside' }, 'French schools have long rewarded good work with small cards called ', h('b', { lang: 'fr' }, REWARD.many), '.')));
    if (page.isConnected) toTop(page);
  }

  function restart() {
    session = begin(about.id, stepsOf(unit, part, progress()));
    save({ session });
    page.replaceChildren(...all);
    show();
  }

  turnTo(session);
  show();
  return { title: `${about.name}: ${about.title}`, page, shown: () => exercise?.start?.() };
}
