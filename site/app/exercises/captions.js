// The captions of a film: what somebody says, word by word, and what it means.
import { h } from '../dom.js';
import { plain, tokens, typeset } from '../french.js';
import { icon } from '../icons.js';
import { inPencil } from '../write.js';

/**
 * One line of a film, for a list. hear: plays it again.
 * -> element, and light(word): the word that is being said has this number, or -1: none just now. Without a number, the line is over.
 */
export function caption({ who, fr, en }, hear) {
  const words = tokens(fr).map((word) => h('span', { class: 'token' }, inPencil(word)));
  const spoken = plain(typeset(fr));
  const element = h('li', {},
    h('button', { type: 'button', class: 'listen-small', 'aria-label': `Listen to “${spoken}”`, onclick: hear }, icon('sound')),
    h('p', {},
      h('b', { class: 'who' }, who), ' ',
      h('span', { class: 'says', lang: 'fr' }, h('span', { class: 'unseen' }, spoken), h('span', { 'aria-hidden': 'true' }, words.flatMap((word) => [word, ' ']))), ' ',
      h('span', { class: 'meaning' }, en)));
  return {
    element,
    light(word) {
      element.toggleAttribute('data-on', word !== undefined);
      words.forEach((one, number) => one.toggleAttribute('data-lit', number === word));
    },
  };
}
