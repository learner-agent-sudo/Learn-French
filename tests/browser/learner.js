// A pretend learner. It answers every kind of exercise through the buttons and labels on the screen, as a person would.
import { readFileSync } from 'node:fs';
import { entry, plain, segments, typeset } from '../../site/app/french.js';
import { boxesOf, soundLike } from '../../site/app/letters.js';
import { expect } from './watch.js';

const read = (name) => JSON.parse(readFileSync(new URL(`../../site/units/${name}.json`, import.meta.url), 'utf8'));

/** The units that are written. */
export const ready = read('index').filter((unit) => unit.ready);

/** Questions such as those of the phonics quiz, which the app makes afresh each time. */
const QUIZ = [
  { do: 'missing', phrase: 'bonjour', key: 'on', options: ['o', 'on', 'en'] },
  { do: 'says', phrase: 'bonjour', key: 'ou', options: ['english', 'u', 'ou'] },
  { do: 'missing', phrase: 'sil-vous-plait', key: 'ai', options: ['e-bed', 'a', 'ai'] },
  { do: 'says', phrase: 'comment-allez-vous', key: 'e-ay', options: ['e-ay', 'e-bed', 'e-short'] },
];

/** French as it stands on the screen, with curly apostrophes. */
const shown = (marked) => typeset(plain(marked)).replace(/\u00a0/g, ' ');
const words = (text) => shown(text).replace(/[.,!?]/g, '').trim().split(/\s+/);
const exactly = (name) => ({ name, exact: true });

/** What the app has saved in the browser. */
export const saved = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('learn-french')));

/** The step on the screen, or undefined when the lesson is over. */
export async function currentStep(page) {
  const { session } = await saved(page);
  return session?.steps[session.queue[0]];
}

/** Saves a state in the browser before the app starts. */
export const prepare = (page, state) => page.addInitScript((text) => {
  if (!localStorage.getItem('learn-french')) localStorage.setItem('learn-french', text);
}, JSON.stringify({ version: 1, lessons: {}, log: [], session: null, quiet: false, ...state }));

/** Notes every recording that the browser really plays. */
export const listenIn = (page) => page.addInitScript(() => {
  window.heard = [];
  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () {
    const file = this.src.split('/').at(-1);
    return play.call(this).then(() => { window.heard.push(file); });
  };
});
export const heard = (page) => page.evaluate(() => window.heard);

/** What a screen reader says. French with silent letters is on the page twice, once for the ear and once for the eye. */
export const said = (locator) => locator.evaluate((element) => {
  const copy = element.cloneNode(true);
  for (const drawing of copy.querySelectorAll('[aria-hidden="true"]')) drawing.remove();
  return copy.textContent.replace(/\s+/g, ' ').trim();
});

const button = (page, name) => page.getByRole('button', exactly(name));
export const check = (page) => button(page, 'Check').click();
export const goOn = (page) => button(page, 'Continue').click();
export const verdict = (page) => page.locator('form.lesson-form');
export const without = (page) => button(page, 'Practise without it');

const pick = (page, name) => page.getByRole('radio', exactly(name)).check();
const other = (options, answer) => options.find((option) => option !== answer);

/** What the learner does in one unit. */
export function learnerOf(name) {
  const unit = { ...read(name), letters: read('letters') };
  const french = (id) => shown(entry(unit, id).fr);

  /** The steps of a lesson (1, 2, …), of the phonics quiz ('phonics'), of reading aloud ('aloud'), of the conversation ('conversation') or of the listening part ('watch'). */
  const stepsOf = (part) => (part === 'phonics' ? QUIZ : (unit[part] ?? unit.lessons[part - 1]).steps);

  /** Opens a lesson by its address and waits until it is on the screen. Before a conversation, the app offers the listener. If it is not there, this learner does without it. */
  async function openLesson(page, part) {
    await page.goto(`./#/unit/${unit.id}/${part}`);
    await page.locator('.lesson h1').waitFor();
    if (part === 'conversation' && await without(page).isVisible()) await without(page).click();
  }

  /** A session that stands at one step of a lesson. */
  function sessionAt(part, index) {
    const steps = stepsOf(part);
    return { id: `${unit.id}/${part}`, steps, began: 0, queue: steps.map((_, i) => i).slice(index), tries: steps.map((_, i) => Number(i < index)), first: 0 };
  }

  /** Where a lesson has a certain step. */
  const stepAt = (part, kind, phrase) => stepsOf(part).findIndex((step) => step.do === kind && (!phrase || step.phrase === phrase));

  /** Opens a lesson at one of its steps. */
  async function startAt(page, part, index, state = {}) {
    await prepare(page, { session: sessionAt(part, index), ...state });
    await openLesson(page, part);
  }

  /** Fill in an answer, right or wrong, up to the moment the app says how it was. A conversation stops at its last reply. This learner never speaks: every spoken reply is skipped. look: is called before that. */
  async function answer(page, step, right = true, look = () => {}) {
    switch (step.do) {
      case 'hear': case 'choose': {
        const answerId = step.answer ?? step.phrase ?? step.line;
        await pick(page, french(right ? answerId : other(step.options, answerId)));
        return check(page);
      }
      case 'mean': {
        const id = step.phrase ?? step.line;
        await pick(page, entry(unit, right ? id : other(step.options, id)).en);
        return check(page);
      }
      case 'grasp':
        await pick(page, right ? step.answer : other(step.options, step.answer));
        return check(page);
      case 'gap':
        await pick(page, shown(right ? step.hide : other(step.options, step.hide)));
        return check(page);
      case 'missing':
        await pick(page, unit.letters[right ? step.key : other(step.options, step.key)].write);
        return check(page);
      case 'says':
        await pick(page, soundLike(unit.letters, step.key, right ? step.key : other(step.options, step.key)));
        return check(page);
      case 'match': {
        const tile = (list, name) => page.getByRole('list', { name: list }).getByRole('button', exactly(name));
        const pair = async (one, two) => { await tile('French', french(one)).click(); await tile('Meanings', entry(unit, two).en).click(); };
        if (!right) await pair(step.phrases[0], step.phrases[1]);
        for (const id of step.phrases) await pair(id, id);
        return undefined;
      }
      case 'silent': {
        if (!right) await page.locator('.letter').first().click();
        const inOrder = unit.phrases[step.phrase].fr.split(/[\s-]+/).filter((word) => /\p{L}/u.test(word));
        for (const [place, word] of inOrder.entries()) {
          const ending = segments(word).filter((piece) => piece.silent).flatMap((piece) => [...piece.text]);
          for (const letter of right ? ending : []) await page.locator('.word').nth(place).getByRole('button', exactly(letter)).last().click();
        }
        return check(page);
      }
      case 'boxes': {
        const letters = boxesOf(unit, step.phrase).flat().map((box) => box.letters);
        for (const one of right ? letters : letters.toReversed()) await page.getByRole('group', { name: 'Letters' }).getByRole('button', { ...exactly(one), disabled: false }).first().click();
        return check(page);
      }
      case 'build': {
        const order = words(entry(unit, step.line).fr);
        order[0] = order[0].toLowerCase();
        for (const word of right ? order : order.toReversed()) await page.getByRole('group', { name: 'Words' }).getByRole('button', { ...exactly(word), disabled: false }).first().click();
        return check(page);
      }
      case 'sort':
        for (const [id, box] of Object.entries(step.items)) {
          await page.getByRole('group', { name: french(id) }).getByRole('radio', exactly((right ? box : other(step.boxes, box)).replace(/\*([^*]+)\*/g, (_, marked) => shown(marked)))).check();
        }
        return check(page);
      case 'write': case 'recall': case 'form':
        await page.getByRole('textbox').fill(right ? (step.hide ? shown(step.hide) : french(step.phrase)) : 'xyz');
        return page.keyboard.press('Enter');
      case 'talk': {
        const replies = step.lines.filter((line) => line.choices);
        for (const [turn, reply] of replies.entries()) {
          await pick(page, french(right ? reply.answer : other(reply.choices, reply.answer)));
          await check(page);
          if (turn === replies.length - 1) break;
          await expect(verdict(page)).toHaveAttribute('data-verdict', right ? 'right' : 'wrong');
          await goOn(page);
        }
        return undefined;
      }
      case 'reply':
        await button(page, 'Start').click();
        for (const { say } of unit.conversation.talks[step.talk].turns) {
          if (!say) continue;
          await expect(page.getByRole('heading', exactly('Your turn'))).toBeVisible();
          await look();
          await button(page, 'Skip').click();
        }
        return expect(page.getByRole('heading', exactly('The whole conversation'))).toBeVisible();
      default: throw new Error(`The learner does not know the exercise "${step.do}"`);
    }
  }

  return { unit, stepsOf, openLesson, sessionAt, stepAt, startAt, answer };
}

/** In a vowel training, the words are those of units/vowels.json. */
export const trainee = learnerOf('vowels');

/** Most tests use Unit 1: it has every kind of part. */
export const { unit, stepsOf, openLesson, sessionAt, stepAt, startAt, answer } = learnerOf('01-bonjour');

/** For tests that walk through a whole conversation: its films play four times as fast. That they are right at their own speed is tested in conversation.spec.js. */
export const hurryFilms = (page) => page.addInitScript(() => {
  const { get, set } = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'playbackRate');
  Object.defineProperty(HTMLMediaElement.prototype, 'playbackRate', { get, set(rate) { set.call(this, this.localName === 'video' ? 4 * rate : rate); } });
});

export const isCard = (step) => ['meet', 'rule', 'sounds', 'watch', 'follow', 'mouth', 'trap'].includes(step.do);
export const exercisesIn = (steps) => steps.filter((step) => !isCard(step)).length;
