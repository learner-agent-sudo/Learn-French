// Talk with the people in a film. They say something, the film stops, and the learner answers aloud. Or the learner speaks first, and they answer.
// By heart, there are no words on the screen, the microphone opens by itself, and the conversation goes on without a tap.
import { bringIntoView, h } from '../dom.js';
import { capital, entry } from '../french.js';
import { icon } from '../icons.js';
import { join, OWN, withOwn } from '../letters.js';
import { wake } from '../listener.js';
import { listen, listenSmall, prepareVoice, replay, say as speak, stop, toItsEnd } from '../sound.js';
import { trainingsFor } from '../training.js';
import { explain } from '../write.js';
import { caption } from './captions.js';
import { question, scores } from './parts.js';
import { judged, lettering, marksExplained, microphone, worth, yourVoice } from './speaking.js';

// By heart, in thousandths of a second:
const BREATH = 250; // before the microphone opens by itself, so that it does not hear the end of the film
const GLANCE = 1500; // to see the marks, if nobody answers before it is the learner's turn again
const PROBLEMS = {
  blocked: 'Your browser wants another tap. Tap “Go on”.',
  failed: 'The film could not be loaded. Check your connection, then tap “Go on”.',
};

/** talk: the name of the talk in the unit. It has turns: { play: what is said in the film, slow: because the learner asked for it, cue: what the learner should say, in English, say: the replies that are right, own: a word that is the learner's own }. */
export function reply({ talk, heart = false }, lesson) {
  const { unit, film, hears } = lesson;
  const { title, text = [], turns } = unit.conversation.talks[talk];
  const says = film.says();
  const total = turns.filter(({ say }) => say).length;
  const script = h('ol', { class: 'captions', 'aria-label': 'Conversation', hidden: heart });
  const block = h('div', { class: 'turn' });
  const meaning = marksExplained();
  const mine = yourVoice(() => now.voice);

  let at = 0; // the turn
  let now; // the learner's reply in this turn: see begin()
  let opening; // the microphone is about to open by itself
  let result; // what the player will be told
  let last = null; // what was said in the film last, to be heard again
  let first = 0; // how many replies were right at once
  const conversation = []; // everything that was said, as functions that play it again
  const kept = { results: {}, faults: [], vowels: [] }; // by heart, the player learns of all replies at the end

  // ---------- The buttons at the bottom ----------

  const skip = h('button', { type: 'button', class: 'button quiet', onclick: () => (now || script.childElementCount ? skipReply() : lesson.skip()) }, 'Skip'); // before the start, it skips everything
  const go = h('button', { type: 'button', class: 'button', onclick: goOn }, 'Start');
  const mic = microphone({ name: 'Reply', press: take, changed(state) {
    const free = state === 'ready';
    for (const control of [...block.querySelectorAll('button:not(.link)'), ...script.querySelectorAll('button')]) control.disabled = !free;
    for (const control of [skip, ...block.querySelectorAll('.link')]) control.disabled = heart ? state === 'judging' : !free; // a microphone that opened by itself can be sent away
    film.tapped(free ? last : null);
  } });
  /** ready: the learner may speak. going: the film is playing. Otherwise a button lets it play. */
  function buttons({ ready = false, going = false }) {
    go.hidden = ready || going;
    mic.button.hidden = !go.hidden;
    mic.button.disabled = skip.disabled = going;
  }
  const show = (...elements) => bringIntoView(elements, film.element, block.closest('form').querySelector('.lesson-foot'));

  // ---------- The people in the film ----------

  /** A line of the film. The first one of a turn begins with a capital, even if the film has more before it. */
  const line = (id, place) => ({ ...says[id], ...(!place && { fr: capital(says[id].fr), en: capital(says[id].en) }) });
  const heard = turns.map(({ play: lines = [] }, turn) => lines.map((id, place) => ({ id, ...caption(line(id, place), () => play(turn, [id])) })));
  /** Play what is said in a turn, or some of it, and light up the words. -> how it ended */
  const play = (turn, ids = turns[turn].play) => film.play(ids, { slow: turns[turn].slow, follow: (id, word) => { for (const one of heard[turn]) one.light(one.id === id ? word : undefined); } });

  /** They speak, and then it is the learner's turn. */
  async function goOn() {
    const { play: lines, say } = turns[at];
    const turn = at;
    mic.hint.textContent = '';
    go.textContent = 'Go on'; // from now on, if the film is stopped
    film.tapped(goOn);
    script.append(...heard[at].map(({ element }) => element));
    buttons({ going: true });
    if (lines) {
      if (!heart) show(heard[at][0].element, heard[at].at(-1).element);
      last = () => play(turn);
      const how = await play(turn);
      if (how !== 'over') {
        mic.hint.textContent = PROBLEMS[how] ?? '';
        return buttons({});
      }
    } else if (turns[at + 1]?.play) film.look(turns[at + 1].play); // the learner speaks first, to the person who will answer
    return say ? begin() : next();
  }

  // ---------- The learner ----------

  function begin() {
    const { say, own } = turns[at];
    now = {
      answers: say.map((id) => {
        const { fr, en, ipa } = entry(unit, id);
        const groups = own ? withOwn(fr, ipa, own.fr) : join(fr, ipa);
        return { id, fr, en, groups, text: lettering(fr, groups) };
      }),
      words: !heart, // are they on the screen?
      tries: 0, best: null, helped: false,
      said: null, marks: [], voice: null, // which reply it was, its marks, and how it sounded
    };
    draw();
    buttons({ ready: true });
    film.tapped(last);
    block.firstChild.focus({ preventScroll: true });
    if (heart) opening = setTimeout(() => { if (block.isConnected) take(); }, BREATH);
  }

  /** The learner's turn on the screen. */
  function draw() {
    const { cue, own } = turns[at];
    const { answers, words } = now;
    const several = answers.length > 1;
    mine.hidden = !now.voice;
    block.replaceChildren(...[
      h('h2', { tabindex: '-1' }, 'Your turn'),
      h('p', {}, explain(cue)),
      !words && h('button', { type: 'button', class: 'link', onclick: showWords }, 'Show me the words'),
      words && h('p', {}, explain(`Tap “Reply”, and say ${several ? 'one of these' : 'this'}${own ? `, with ${own.is} in place of *${own.fr}*` : ''}:`)),
      words && several && h('ul', { class: 'answers' }, answers.map(({ id, en, text: { element } }) => h('li', {}, listenSmall(unit, id), h('div', {}, element, h('p', { class: 'meaning' }, en))))),
      words && several && h('div', { class: 'listen' }, mine),
      words && !several && [answers[0].text.element, h('p', { class: 'meaning' }, answers[0].en), listen(unit, answers[0].id, { more: mine }).element],
    ].flat().filter(Boolean));
    show(block);
  }

  async function showWords() {
    clearTimeout(opening);
    await mic.leave();
    now.words = now.helped = true;
    draw();
  }

  async function skipReply() {
    clearTimeout(opening);
    skip.disabled = true; // a second tap would skip the next reply, too
    await mic.leave();
    if (!now && turns[at].say) begin(); // the film was stopped before it was the learner's turn
    clearTimeout(opening);
    next();
  }

  /** How well the reply went so far: a try that is worse, or that fails, changes nothing. */
  const results = () => (now.said ? scores(unit, now.said.id, now.best) : {});

  async function judge(recording) {
    const { answers } = now;
    now.tries += 1;
    now.voice = recording.own;
    mine.hidden = false;
    const byEar = (...notes) => ({ verdict: null, results: results(), notes: [...notes, `Now compare: tap ${answers.length > 1 ? 'the speaker of your reply' : '“Listen”'}, then “You”.`] });
    if (!hears) return byEar();
    const accepted = answers.map(({ id }) => id);
    const { own } = turns[at];
    const answer = await judged(unit, recording, {
      phrases: answers.map(({ groups }) => groups), others: Object.keys({ ...unit.phrases, ...unit.lines }).filter((id) => !accepted.includes(id)),
      misheard: (instead) => `That sounded like *${instead}* Say ${answers.length > 1 ? 'one of the replies' : 'the reply'} on the screen.`,
      unclear: (said) => (own ? `I did not hear *${answers[said].fr.replace(own.fr, '…')}* Say the whole sentence, with ${own.is} in it.`
        : `I could not match this with the ${answers.length > 1 ? 'replies' : 'reply'} on the screen. Listen first, then say it a little more slowly.`),
    });
    if (!answer) return null;
    if (answer.failed) return byEar(answer.failed);
    answers.forEach(({ text }, i) => text.mark(i === answer.said ? answer.marks : []));
    if (answer.verdict === 'again') return { ...answer, results: results() };
    meaning.hidden = false;
    const { verdict, marks } = answer;
    Object.assign(now, { said: answers[answer.said], marks, best: worth(verdict, now.tries, now.best) });
    return { ...answer, results: results() };
  }

  async function take() {
    result = await mic.take(now.answers.map(({ fr }) => fr), judge);
    if (!result) return undefined;
    const { verdict, faults = [], vowels = [] } = result;
    if (heart && (verdict === 'right' || verdict === 'nearly' || !hears)) {
      Object.assign(kept.results, result.results);
      kept.faults.push(...faults);
      kept.vowels.push(...vowels);
      return next(); // the conversation goes on by itself
    }
    if (!now.words) showWords();
    Object.assign(result, { again: true, more: true, done: true });
    lesson.finish();
    return show(result.marks?.length ? now.said.text.element : block, block); // what the player says about it needs room: the marks, above all, stay in view
  }

  /** What the learner said, as a line of the conversation: with its marks, in their own voice. If they skipped it, the app says it. */
  function spoken() {
    const { own } = turns[at];
    const { said, marks, voice, answers: [main] } = now;
    const { id, fr, en, groups } = said ?? main;
    const blank = (words, word) => (own ? words.replace(word, '…') : words); // the learner's own word was never written down
    const words = lettering(blank(fr, own?.fr), groups.map((group) => (group.sounds?.includes(OWN) ? { ...group, letters: '…' } : group)), 'span');
    words.mark(marks);
    const start = (report) => {
      const tell = (state, ...more) => { element.toggleAttribute('data-on', state === 'playing'); report?.(state, ...more); };
      if (voice) replay(voice, tell);
      else speak(unit, id, { report: tell });
    };
    const element = h('li', { class: 'mine' },
      h('button', { type: 'button', class: 'listen-small', 'aria-label': voice ? 'Listen to yourself' : 'Listen to this reply', onclick: () => start() }, icon('sound')),
      h('p', {}, h('b', { class: 'who' }, 'You'), ' ', words.element, ' ', h('span', { class: 'meaning' }, blank(en, own?.en).replace('….', '…'))));
    return { element, hear: () => { show(element); return toItsEnd(start); } };
  }

  /** On to the next turn. What was said in this one joins the conversation. */
  async function next() {
    buttons({ going: true });
    const turn = at;
    const captions = heard[turn].map(({ element }) => element);
    if (captions.length) conversation.push(async () => { show(...captions); return await play(turn) === 'over'; });
    if (now) {
      if (now.best === 1 && !now.helped) first += 1;
      const { element, hear } = spoken();
      script.append(element);
      conversation.push(hear);
      block.replaceChildren(...(heart && now.said ? [now.said.text.element, h('p', { class: 'meaning' }, now.said.en)] : [])); // by heart, the marks can be seen while the film goes on
    }
    now = undefined;
    at += 1;
    if (at === turns.length) return end();
    if (block.childElementCount && !turns[at].play) await new Promise((resolve) => { setTimeout(resolve, GLANCE); });
    return block.isConnected ? goOn() : undefined;
  }

  /** The whole conversation, to be heard with the learner's own voice in it. */
  function end() {
    const listenAll = h('button', { type: 'button', class: 'button quiet', onclick: hearAll }, icon('play'), h('span', {}, 'Hear it all, with your voice'));
    let playing = false;
    async function hearAll() {
      if (playing) return stop();
      playing = true;
      prepareVoice(); // during the tap
      listenAll.dataset.state = 'playing';
      listenAll.replaceChildren(icon('pause'), h('span', {}, 'Stop'));
      film.tapped(null); // so that no button covers the faces while the learner is heard
      for (const part of conversation) if (!await part()) break;
      film.tapped(hearAll);
      playing = false;
      listenAll.dataset.state = 'ready';
      return listenAll.replaceChildren(icon('play'), h('span', {}, 'Hear it all, with your voice'));
    }
    block.replaceChildren(h('h2', {}, 'The whole conversation'), ...(hears ? [h('p', {}, `${total === 1 ? `Your reply was${first ? '' : ' not'}` : `${first} of ${total} replies ${first === 1 ? 'was' : 'were'}`} right at once.`)] : []), h('div', { class: 'listen' }, listenAll));
    script.before(block);
    script.hidden = false;
    film.tapped(hearAll);
    show(block);
    const all = first === total;
    result = { ...kept, verdict: hears && all ? 'right' : null, notes: [], train: trainingsFor(unit.vowels, kept.faults), helped: !all, done: true };
    return lesson.finish();
  }

  buttons({});
  film.tapped(goOn);
  return {
    as: 'aloud',
    label: heart ? 'By heart' : 'Speak with them',
    title: question(explain(title)),
    body: [...(heart ? ['The same once more, without the words. The microphone opens by itself when it is your turn.'] : text).map((paragraph) => h('p', {}, explain(paragraph))), script, block, meaning],
    foot: h('div', {}, mic.hint, h('div', { class: 'actions' }, skip, go, mic.button)),
    byItself: true,
    start() { if (hears) wake().catch(() => {}); }, // a failure is explained when it matters
    check: () => result,
    again() {
      mic.button.focus({ preventScroll: true });
      show(block);
      take();
    },
    next,
  };
}
