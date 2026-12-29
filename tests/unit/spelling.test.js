import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkSpelling } from '../../site/app/spelling.js';

const groups = {
  ou: 'the “oo” sound', on: 'the nasal “o” sound', oi: 'the “wa” sound', au: 'the “o” sound', ci: 'the “see” sound',
};
const variants = { plait: { word: 'plaît', note: '*plait* is accepted too.' } };
const verdict = (typed, right) => checkSpelling(typed, right, { groups }).verdict;
const notes = (typed, right) => checkSpelling(typed, right, { groups }).notes;

test('right answers are accepted however they are typed', () => {
  const same = [
    ['Salut !', 'Salu[t] !'], ['salut', 'Salu[t] !'], ['SALUT!', 'Salu[t] !'], ['  Et   toi ? ', 'E[t] toi ?'],
    ["s'il vous plaît", "S'il vou[s] plaî[t]."], ['s’il vous plaît.', "S'il vou[s] plaî[t]."], // straight and curly apostrophe
    ['plai\u0302t', 'plaî[t]'], ['c\u0327a va', 'Ça va ?'], // accents typed as separate characters, as some keyboards do
    ['Comment allez‑vous\u00a0?', 'Comment alle[z]-vou[s] ?'], // non-breaking hyphen and space
  ];
  for (const [typed, right] of same) assert.equal(verdict(typed, right), 'right', `${typed} / ${right}`);
});

test('a missing, extra or different accent is told apart from a wrong letter', () => {
  assert.equal(verdict('ca va', 'Ça va ?'), 'nearly');
  assert.deepEqual(notes('ca va', 'Ça va ?'), ['Write *ça* with ç: the small tail makes the c sound like s.']);
  assert.deepEqual(notes('plait', 'plaî[t]'), ['Write *plaît* with î: the accent is a small roof.']);
  assert.deepEqual(notes('mérci', 'Merci.'), ['The e in *merci* has no accent.']);
  assert.deepEqual(notes('cafè', 'café'), ['Write *café* with é, not è: the accent rises to the right.']);
  assert.equal(verdict('za va', 'Ça va ?'), 'wrong');
});

test('a short word that keeps its vowel before another vowel gets the rule', () => {
  assert.deepEqual(checkSpelling('le hôtel', "L'[h]ôtel").notes, ["Before a vowel or a silent h, *le* becomes *l'*."]);
  assert.deepEqual(checkSpelling('je ai faim', "J'ai faim.").notes, ["Before a vowel or a silent h, *je* becomes *j'*."]);
  assert.deepEqual(checkSpelling('que est-ce que c’est', "Qu'e[st]-c[e] que c'e[st] ?").notes, ["Before a vowel or a silent h, *que* becomes *qu'*."]);
  assert.equal(checkSpelling('le hôtel', "L'[h]ôtel").verdict, 'wrong');
  assert.deepEqual(checkSpelling('lhôtel', "L'[h]ôtel").notes, ["*l'hôtel* needs its apostrophe."]);
});

test('a missed apostrophe, hyphen or space is a small slip', () => {
  assert.deepEqual(checkSpelling('sil te plaît', "S'il te plaî[t].").notes, ["*s'il* needs its apostrophe."]);
  assert.deepEqual(notes('comment allez vous', 'Comment alle[z]-vou[s] ?'), ['*allez-vous* takes a hyphen.']);
  assert.deepEqual(notes('aurevoir', 'Au revoir !'), ['Leave a space between the words.']);
  assert.deepEqual(notes('bon jour', 'Bonjour !'), ['There is no space in *bonjour*.']);
  for (const [typed, right] of [['sil te plaît', "S'il te plaî[t]."], ['comment allez vous', 'Comment alle[z]-vou[s] ?'], ['aurevoir', 'Au revoir !']]) {
    assert.equal(verdict(typed, right), 'nearly');
  }
});

test('a missed silent letter is explained as one', () => {
  assert.equal(verdict('salu', 'Salu[t] !'), 'wrong');
  assert.deepEqual(notes('salu', 'Salu[t] !'), ['You cannot hear the t in *salut*, but it is written.']);
  assert.deepEqual(notes('madam', 'madam[e]'), ['You cannot hear the e in *madame*, but it is written.']);
  assert.deepEqual(notes("s'il vou plaît", "S'il vou[s] plaî[t]."), ['You cannot hear the s in *vous*, but it is written.']);
});

test('a mistake inside a letter group names the sound it stands for', () => {
  assert.deepEqual(notes('bonjor', 'Bonjour !'), ['In *bonjour*, the “oo” sound is written *ou*.']);
  assert.deepEqual(notes('bonsior', 'Bonsoir !'), ['In *bonsoir*, the “wa” sound is written *oi*.']);
  assert.deepEqual(notes('mersi', 'Merci.'), ['In *merci*, the “see” sound is written *ci*.']);
  assert.deepEqual(notes('o revoir', 'Au revoir !'), ['Here, the “o” sound is written *au*.']);
});

test('the longest letter group explains the mistake', () => {
  const both = { en: 'the nasal “a” sound', ien: 'the “yen” sound' };
  assert.deepEqual(checkSpelling('ca va bein', 'Ça va bien.', { groups: both }).notes.at(-1), 'In *bien*, the “yen” sound is written *ien*.');
});

test('other wrong letters are named, in the word they belong to', () => {
  assert.deepEqual(notes('comment alez-vous', 'Comment alle[z]-vou[s] ?'), ['*allez* has a double l.']);
  assert.deepEqual(notes('au revoire', 'Au revoir !'), ['*revoir* ends with r.']);
  assert.deepEqual(notes('et ttoi', 'E[t] toi ?'), ['There is one t too many in *toi*.']);
  assert.deepEqual(notes('et htoi', 'E[t] toi ?'), ['There is no h in *toi*.']);
  assert.deepEqual(notes('pardom', 'Pardon.'), ['In *pardon*, the nasal “o” sound is written *on*.']);
  assert.deepEqual(notes('partdon', 'Pardon.'), ['There is no t in *pardon*.']);
  assert.deepEqual(notes('padron', 'Pardon.'), ['Two letters in *pardon* have changed places.']);
  assert.deepEqual(notes('tarbon', 'Pardon.'), ['*pardon* has p, not t.', '*pardon* has d, not b.']);
  assert.deepEqual(notes('pardn', 'Pardon.'), ['In *pardon*, the nasal “o” sound is written *on*.']);
});

test('another accepted spelling is right, and is explained', () => {
  const answer = (typed, right) => { const { verdict: result, notes: said } = checkSpelling(typed, right, { groups, variants }); return [result, said]; };
  assert.deepEqual(answer("s'il vous plait", "S'il vou[s] plaî[t]."), ['right', ['*plait* is accepted too.']]);
  assert.deepEqual(answer("s'il vou plait", "S'il vou[s] plaî[t]."), ['wrong', ['You cannot hear the s in *vous*, but it is written.', '*plait* is accepted too.']]);
  assert.deepEqual(answer("s'il vous plaît", "S'il vou[s] plaî[t]."), ['right', []]);
  assert.deepEqual(answer('comment allez-vous plait', 'Comment alle[z]-vou[s] ?')[1].includes('*plait* is accepted too.'), false, 'only where that word is the answer');
});

test('what a woman writes about herself is right, but not where the sentence is about a man', () => {
  const forWomen = { 'je suis allée': { word: 'je suis allé', note: 'That is how a woman writes it.' } };
  const answer = (typed, right) => { const { verdict: result, notes: said } = checkSpelling(typed, right, { groups, variants: forWomen }); return [result, said]; };
  assert.deepEqual(answer('Je suis allée au marché', 'Je suis allé au marché.'), ['right', ['That is how a woman writes it.']]);
  assert.deepEqual(answer('Je suis allé au marché', 'Je suis allé au marché.'), ['right', []]);
  assert.deepEqual(answer('Il est allée au marché', 'Il e[s]t allé au marché.'), ['wrong', ['*allé* ends with é.']]);
  assert.deepEqual(answer('je suis allée', 'Je suis allé[e].'), ['right', []], 'where the sentence itself is about a woman, there is nothing to add');
});

test('a completely different answer is not picked apart letter by letter', () => {
  const answer = checkSpelling('hello', 'Bonjour !', { groups });
  assert.equal(answer.verdict, 'wrong');
  assert.equal(answer.far, true);
  assert.deepEqual(answer.notes, []);
  assert.equal(checkSpelling('', 'Oui.').far, true);
});

test('the marks rebuild both what was typed and the right answer', () => {
  const rights = ['Salu[t] !', "S'il vou[s] plaî[t].", 'Comment alle[z]-vou[s] ?', 'Au revoir, monsieu[r] !', 'Ça va bien, merci.'];
  const typed = ['', 'x', 'slaut', 'sil vou plait', 'coment ale vou', 'orevoir mesieur', 'ca va bein mersi', "s'il vous plaît", 'aaaaaaaaaaaaaaaaaaaa'];
  const letters = (text) => text.toLowerCase().replace(/[[\]]/g, '').replace(/[.,!?]/g, ' ').replace(/ +/g, ' ').trim();
  for (const right of rights) for (const answer of typed) {
    const { marks } = checkSpelling(answer, right, { groups });
    assert.equal(marks.map((mark) => mark.typed).join(''), letters(answer));
    assert.equal(marks.map((mark) => mark.right).join(''), letters(right));
  }
});
