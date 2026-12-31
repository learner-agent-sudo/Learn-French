// How the letters that are written in ink sound. Used to prove that the right letters are marked as silent.
const SOUNDS = {
  monsieu: ['məsjø'], // the one word in unit 1 whose spelling breaks the rules
  tion: ['sjɔ̃', 'tjɔ̃'], tien: ['sjɑ̃', 'tjɛ̃'], tieu: ['sjø'], ien: ['jɛ̃'], aill: ['aj'], ail: ['aj'], ill: ['ij', 'il'], ex: ['ɛks', 'ɛɡz'], oin: ['wɛ̃'], ain: ['ɛ̃', 'ɛn'], oui: ['wi'], eau: ['o'], ui: ['ɥi'],
  oi: ['wa'], oy: ['waj'], ou: ['u', 'w'], on: ['ɔ̃', 'ɔ̃n', 'ɔn'], om: ['ɔ̃', 'ɔm'], en: ['ɑ̃', 'ɑ̃n', 'ən', 'en', 'ɛn', 'ɛ̃'], em: ['ɑ̃', 'əm', 'ɛm'], emm: ['am', 'ɛm'], am: ['ɑ̃', 'am'], an: ['ɑ̃', 'an'], ann: ['an'], un: ['œ̃', 'œ̃n', 'yn'], au: ['o', 'ɔ'], ai: ['ɛ', 'e', 'ə'], 'aî': ['ɛ'], ei: ['ɛ'], ein: ['ɛ̃'], ey: ['ɛ'], eu: ['ø', 'œ'], 'œu': ['œ'], ee: ['i'], all: ['al', 'ol'], in: ['ɛ̃', 'in'], aim: ['ɛ̃', 'ɛm'], 'où': ['u'],
  ff: ['f'], ll: ['l'], mm: ['m'], omm: ['ɔm'], onn: ['ɔn'], pp: ['p'], rr: ['ʁ'], ss: ['s'], tt: ['t'], dd: ['d'], cc: ['k'], ci: ['si'], cin: ['sɛ̃', 'sin'], ch: ['ʃ'], gn: ['ɲ'], ph: ['f'], th: ['t'], qu: ['k'], gu: ['ɡ'], // gu: before e and i
  a: ['a'], 'à': ['a'], 'â': ['a'], b: ['b'], c: ['k', 's'], 'ç': ['s'], d: ['d'], e: ['ə', 'e', 'ɛ', 'a'], 'é': ['e'], 'è': ['ɛ'], 'ê': ['ɛ'], 'ë': ['ɛ'], f: ['f', 'v'], g: ['ʒ', 'ɡ'], i: ['i', 'j'], j: ['ʒ'], k: ['k'], l: ['l'],
  m: ['m'], n: ['n'], o: ['ɔ', 'o'], 'ô': ['o'], p: ['p'], q: ['k'], r: ['ʁ'], s: ['s', 'z'], t: ['t'], u: ['y'], 'û': ['y'], v: ['v'], w: ['w'], x: ['ks', 's', 'z'], y: ['j', 'i'], z: ['z'],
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
