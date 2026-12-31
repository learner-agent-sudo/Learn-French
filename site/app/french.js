// French text in the lesson files marks letters that are written but not spoken with square brackets: "Salu[t] !"

/** "Salu[t] !" -> [{ text: 'Salu', silent: false }, { text: 't', silent: true }, { text: ' !', silent: false }] */
export function segments(marked) {
  return marked.split(/(\[[^\]]*\])/).filter(Boolean).map((piece) => (
    piece.startsWith('[') ? { text: piece.slice(1, -1), silent: true } : { text: piece, silent: false }
  ));
}

/** "Salu[t] !" -> "Salut !" */
export const plain = (marked) => marked.replace(/[[\]]/g, '');

/**
 * English explanations put French between asterisks: "Say *Salu[t]* to a friend."
 * -> [{ text: 'Say ' }, { french: 'Salu[t]' }, { text: ' to a friend.' }]
 */
export function phrases(explanation) {
  return explanation.split(/(\*[^*]+\*)/).filter(Boolean).map((piece) => (
    piece.startsWith('*') ? { french: piece.slice(1, -1) } : { text: piece }
  ));
}

/** French typography: curly apostrophes, and a space that never breaks before ! ? : and ; */
export const typeset = (text) => text.replace(/'/g, '’').replace(/ ([!?:;])/g, '\u00a0$1');

/** The words of a caption, each with the signs that belong to it: "E[t] vous êt[es] d'où ?" -> ["E[t]", "vous", "êt[es]", "d’où\u00a0?"] */
export const tokens = (marked) => typeset(marked).split(' ');

/** The first letter as a capital: "[h]ier" -> "[H]ier" */
export const capital = (text) => text.replace(/\p{L}/u, (letter) => letter.toUpperCase());

/** A phrase with the first letter of each word, and a line for every other one: "J'ai fai[m]." -> "J’a_ f___." */
export const firstLetters = (marked) => typeset(plain(marked)).replace(/(\p{L})(\p{L}*)/gu, (_, first, rest) => first + '_'.repeat(rest.length));

const wordsOf = (marked) => plain(marked).toLowerCase().split(/[^\p{L}]+/u).filter(Boolean);

/** A phrase or a line of a unit, by its name. */
export const entry = (unit, id) => unit.phrases[id] ?? unit.lines[id];

/** The phrases of a unit that a line contains: "Au revoir, madame !" uses "Au revoir !" and "Madame !" */
export function phrasesIn(unit, id) {
  if (unit.phrases[id]) return [id];
  const line = ` ${wordsOf(unit.lines[id].fr).join(' ')} `;
  return Object.keys(unit.phrases).filter((phrase) => line.includes(` ${wordsOf(unit.phrases[phrase].fr).join(' ')} `));
}
