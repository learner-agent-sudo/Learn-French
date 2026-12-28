// How the letters that are written in ink sound. Used to prove that the right letters are marked as silent.
const SOUNDS = {
  monsieu: ['məsjø'], // the one word in unit 1 whose spelling breaks the rules
  ien: ['jɛ̃'], oui: ['wi'],
  oi: ['wa'], ou: ['u'], on: ['ɔ̃'], en: ['ɑ̃'], un: ['œ̃'], au: ['o'], 'aî': ['ɛ'], eu: ['ø'], ll: ['l'], mm: ['m'], ci: ['si'],
  a: ['a'], 'à': ['a'], b: ['b'], c: ['k'], 'ç': ['s'], d: ['d'], e: ['ə', 'e', 'ɛ'], 'é': ['e'], 'è': ['ɛ'], f: ['f'], i: ['i'], j: ['ʒ'], l: ['l'],
  m: ['m'], n: ['n'], o: ['ɔ'], p: ['p'], r: ['ʁ'], s: ['s'], t: ['t'], u: ['y'], v: ['v'],
  ' ': [''],
};
const spellings = Object.keys(SOUNDS).sort((a, b) => b.length - a.length);

/** Can these letters be read aloud as exactly these sounds? */
export function spells(letters, sounds) {
  if (!letters) return !sounds;
  const spelling = spellings.find((candidate) => letters.startsWith(candidate));
  if (!spelling) throw new Error(`No sound is known for "${letters}"; add it to tests/content/sounds.js`);
  return SOUNDS[spelling].some((sound) => {
    const heard = sound.normalize('NFD');
    // a vowel followed by a tilde is a nasal vowel: a different sound
    return sounds.startsWith(heard) && sounds[heard.length] !== '\u0303' && spells(letters.slice(spelling.length), sounds.slice(heard.length));
  });
}
