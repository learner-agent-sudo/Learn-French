import assert from 'node:assert/strict';
import { test } from 'node:test';
import { otherForm } from '../../site/app/verbs.js';

const verbs = {
  parle: ['parler', 'je il'], parles: ['parler', 'tu'], parlons: ['parler', 'nous'], parlent: ['parler', 'ils'],
  parlais: ['parler', 'je tu', 'I'], parlé: ['parler', '', 'K'], suis: ['être', 'je'],
};
const say = (typed, right) => otherForm({ verbs }, typed, right);

test('another form of the right verb is explained by its persons or its tense', () => {
  assert.equal(say('parle', 'parlons'), '*parle* goes with *je*, *il* and *ell[e]*.');
  assert.equal(say('Parles', 'parlons'), '*parles* goes with *tu*.');
  assert.equal(say('parlent', 'parle'), '*parlent* goes with *il[s]* and *ell[es]*.');
  assert.equal(say('parlais', 'parles'), '*parlais* is the imperfect.');
  assert.equal(say('parle\u0301', 'parle'), '*parlé* is the past participle.', 'also when the accent is typed as a separate character');
  assert.equal(say('parler', 'parle'), '*parler* is the infinitive, the form that you find in a dictionary.');
});

test('any other word is left to the spelling check', () => {
  assert.equal(say('parle', 'parle'), undefined);
  assert.equal(say('parl', 'parle'), undefined);
  assert.equal(say('suis', 'parle'), undefined, 'a form of another verb');
  assert.equal(say('un', 'une'), undefined, 'the missing word is no verb');
  assert.equal(say('constructor', 'parle'), undefined);
});
