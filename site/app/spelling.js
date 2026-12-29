// Compares what the learner typed with the right spelling, letter by letter, and explains each difference.
// Capitals and end punctuation are never counted as mistakes.
import { segments } from './french.js';

const SIGNS = [' ', '-', "'"]; // written between letters: a slip here is smaller than a wrong letter
const isSign = (character) => SIGNS.includes(character);
const base = (character) => character.normalize('NFD').replace(/\p{M}/gu, '');
const accent = (character) => character.normalize('NFD').replace(/\P{M}/gu, '');

const ACCENTS = {
  '\u0301': 'the accent rises to the right',
  '\u0300': 'the accent falls to the right',
  '\u0302': 'the accent is a small roof',
  '\u0308': 'it has two dots',
  '\u0327': 'the small tail makes the c sound like s',
};

/** One spelling for everything a keyboard may produce: curly apostrophes, long dashes, capitals, stray spaces. */
function tidy(text) {
  return text.normalize('NFC').toLowerCase().replace(/\p{M}/gu, '')
    .replace(/[\u2018\u2019\u02bc`\u00b4]/g, "'").replace(/[\u2010-\u2014]/g, '-').replace(/[^\p{L}\p{N}'-]/gu, ' ');
}

/** "Salu[t] !" -> the letters s, a, l, u and a silent t, each with the word it belongs to. */
function target(marked) {
  const letters = [];
  for (const { text, silent } of segments(marked)) {
    for (const character of tidy(text)) {
      if (character === ' ' && (letters.at(-1)?.right ?? ' ') === ' ') continue;
      letters.push({ right: character, silent });
    }
  }
  while (letters.at(-1)?.right === ' ') letters.pop();
  let start = 0;
  const line = letters.map((letter) => letter.right).join('');
  for (const joined of line.split(' ')) {
    let at = start;
    for (const word of joined.split(/['-]/)) {
      for (let i = at; i <= Math.min(at + word.length, letters.length - 1); i++) Object.assign(letters[i], { word, joined, at: i - at });
      at += word.length + 1;
    }
    start += joined.length + 1;
  }
  return letters;
}

const cost = {
  pair: (typed, right) => (typed === right ? 0 : isSign(typed) !== isSign(right) ? 3 : base(typed) === base(right) || isSign(typed) ? 0.4 : 1),
  alone: (character) => (isSign(character) ? 0.4 : 1), // a letter or sign that is missing or extra
};
const swapped = (typed, i, letters, j) => i > 1 && j > 1 && typed[i - 1] !== typed[i - 2] && !isSign(typed[i - 1]) && !isSign(typed[i - 2])
  && base(typed[i - 1]) === base(letters[j - 2].right) && base(typed[i - 2]) === base(letters[j - 1].right);

/** The smallest set of differences that turns the typed text into the right spelling (edit distance with swaps). */
function align(typed, letters) {
  const steps = [];
  for (let i = 0; i <= typed.length; i++) {
    steps.push([]);
    for (let j = 0; j <= letters.length; j++) {
      const options = [];
      if (i && j) options.push({ total: steps[i - 1][j - 1].total + cost.pair(typed[i - 1], letters[j - 1].right), i: i - 1, j: j - 1 });
      if (swapped(typed, i, letters, j)) options.push({ total: steps[i - 2][j - 2].total + 1, i: i - 2, j: j - 2 });
      if (j) options.push({ total: steps[i][j - 1].total + cost.alone(letters[j - 1].right), i, j: j - 1 });
      if (i) options.push({ total: steps[i - 1][j].total + cost.alone(typed[i - 1]), i: i - 1, j });
      steps[i].push(options.length ? options.reduce((best, option) => (option.total < best.total - 1e-9 ? option : best)) : { total: 0 });
    }
  }
  const marks = [];
  for (let i = typed.length, j = letters.length; i || j;) {
    const from = steps[i][j];
    if (i - from.i === 2) {
      marks.unshift({ kind: 'swapped', typed: typed[i - 2], ...letters[j - 2] }, { kind: 'swapped', typed: typed[i - 1], ...letters[j - 1] });
    } else if (i === from.i) {
      marks.unshift({ kind: isSign(letters[j - 1].right) ? 'sign' : 'missing', typed: '', ...letters[j - 1] });
    } else if (j === from.j) {
      // an extra letter belongs to the word it touches: the one before it, unless a new word starts here
      const [before, after] = [letters[j - 1], letters[j]];
      const inWord = before && (!isSign(before.right) || !after);
      const { word, joined } = inWord ? before : after;
      const last = Boolean(inWord) && (!after || isSign(after.right));
      marks.unshift({ kind: isSign(typed[i - 1]) ? 'sign' : 'extra', typed: typed[i - 1], right: '', silent: false, word, joined, last });
    } else {
      const [mine, letter] = [typed[i - 1], letters[j - 1]];
      const kind = mine === letter.right ? 'right' : isSign(mine) ? 'sign' : base(mine) === base(letter.right) ? 'accent' : 'wrong';
      marks.unshift({ kind, typed: mine, ...letter });
    }
    [i, j] = [from.i, from.j];
  }
  return marks;
}

/** The letter group a mistake falls in, such as "ou" in "bonjour". Longer groups win: "ien" before "en". */
function groupAt({ word, at }, groups) {
  return Object.keys(groups).sort((a, b) => b.length - a.length).find((group) => {
    for (let start = word.indexOf(group); start >= 0; start = word.indexOf(group, start + 1)) {
      if (at >= start && at < start + group.length) return true;
    }
    return false;
  });
}

/** "le hôtel" for "l'hôtel": a short word has kept the vowel that it loses there. */
const keepsVowel = ({ kind, last, typed, word, joined }) => kind === 'extra' && last && 'ea'.includes(typed) && word.length < 3 && joined.includes(`${word}'`);

function explain(mark, groups) {
  const { kind, typed, right, silent, word, joined, at } = mark;
  if (kind === 'accent') {
    if (!accent(right)) return `The ${right} in *${word}* has no accent.`;
    return `Write *${word}* with ${right}${accent(typed) ? `, not ${typed}` : ''}: ${ACCENTS[accent(right)]}.`;
  }
  if (kind === 'sign') {
    if (right === "'") return `*${joined}* needs its apostrophe.`;
    if (right === '-') return `*${joined}* takes a hyphen.`;
    return right === ' ' ? 'Leave a space between the words.' : `There is no ${{ ' ': 'space', '-': 'hyphen', "'": 'apostrophe' }[typed]} in *${joined}*.`;
  }
  if (kind === 'extra') {
    if (keepsVowel(mark)) return `Before a vowel or a silent h, *${word}${typed}* becomes *${word}'*.`;
    if (mark.last) return `*${word}* ends with ${word.at(-1)}.`;
    return word.includes(typed) ? `There is one ${typed} too many in *${word}*.` : `There is no ${typed} in *${word}*.`;
  }
  if (silent && kind !== 'swapped') return `You cannot hear the ${right} in *${word}*, but it is written.`;
  if (kind === 'missing' && [word[at - 1], word[at + 1]].includes(right)) return `*${word}* has a double ${right}.`;
  const group = groupAt(mark, groups);
  if (group === word) return `Here, ${groups[group]} is written *${group}*.`;
  if (group) return `In *${word}*, ${groups[group]} is written *${group}*.`;
  if (kind === 'swapped') return `Two letters in *${word}* have changed places.`;
  return kind === 'missing' ? `The ${right} is missing in *${word}*.` : `*${word}* has ${right}, not ${typed}.`;
}

/** Replaces accepted other spellings, such as "plait", with the one this course uses, and collects what to say about them. */
function standard(typed, right, variants) {
  const notes = [];
  const whole = (word) => new RegExp(`(?<!\\p{L})${word}(?!\\p{L})`, 'gu'); // "enchanté", but not the beginning of "enchantée"
  for (const [variant, { word, note }] of Object.entries(variants)) {
    if (whole(word).test(right) && whole(variant).test(typed)) {
      typed = typed.replace(whole(variant), word);
      notes.push(note);
    }
  }
  return { typed, notes };
}

/**
 * Check a typed answer.
 * @param {string} typed what the learner wrote
 * @param {string} marked the right answer, silent letters in brackets
 * @param {{ groups?: Object<string, string>, variants?: Object<string, { word: string, note: string }> }} unit
 *   groups: what each letter group stands for, { ou: 'the “oo” sound' }
 *   variants: other spellings that are also right, { plait: { word: 'plaît', note: '…' } }
 * @returns {{ verdict: 'right'|'nearly'|'wrong', marks: object[], notes: string[], far: boolean }}
 *   nearly: every letter is right, only an accent, apostrophe, hyphen or space is not.
 *   far: the answer is so different that comparing letters would not help.
 */
export function checkSpelling(typed, marked, { groups = {}, variants = {} } = {}) {
  const letters = target(marked);
  const answer = standard(tidy(typed).replace(/ +/g, ' ').trim(), letters.map((letter) => letter.right).join(''), variants);
  const marks = align([...answer.typed], letters);
  const slips = marks.filter((mark) => mark.kind !== 'right');
  const wrongLetters = slips.filter((mark) => !['accent', 'sign'].includes(mark.kind));
  const far = wrongLetters.length > letters.length / 2;
  const toExplain = slips.filter((mark) => !(mark.right === "'" && slips.some((other) => keepsVowel(other) && other.joined === mark.joined))); // then the apostrophe goes without saying
  return {
    verdict: !slips.length ? 'right' : wrongLetters.length ? 'wrong' : 'nearly',
    marks,
    notes: far ? [] : [...new Set(toExplain.map((mark) => explain(mark, groups))), ...answer.notes],
    far,
  };
}
