// Verb forms: what to say about one that does not fit.
const PERSONS = { je: ['*je*'], tu: ['*tu*'], il: ['*il*', '*ell[e]*'], nous: ['*nou[s]*'], vous: ['*vou[s]*'], ils: ['*il[s]*', '*ell[es]*'] };
const TENSES = { P: 'the present', I: 'the imperfect', F: 'the simple future', K: 'the past participle' };

/** ["*je*", "*il*", "*ell[e]*"] -> "*je*, *il* and *ell[e]*" */
const listed = (words) => words.join(', ').replace(/, ([^,]*)$/, ' and $1');

/**
 * What to say about a form of the right verb that does not fit: "*parle* goes with *je*, *il* and *ell[e]*."
 * unit.verbs has all forms that a unit teaches: { parle: ['parler', 'je il'], mangé: ['manger', '', 'K'] }: the verb, its persons, and its tense if it is not the present.
 * Returns undefined for any other word.
 */
export function otherForm({ verbs }, typed, right) {
  const word = typed.normalize('NFC').toLowerCase();
  const known = (form) => (Object.hasOwn(verbs, form) ? verbs[form] : []);
  const [verb, , tense = 'P'] = known(right);
  if (!verb || word === right) return undefined;
  if (word === verb) return `*${word}* is the infinitive, the form that you find in a dictionary.`;
  const [same, persons, mine = 'P'] = known(word);
  if (same !== verb) return undefined;
  return mine === tense && persons ? `*${word}* goes with ${listed(persons.split(' ').flatMap((person) => PERSONS[person]))}.` : `*${word}* is ${TENSES[mine]}.`;
}
