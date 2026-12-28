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
