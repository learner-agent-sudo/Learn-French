// How to put the app on the Home Screen of a phone, where it opens like any other app.
import { h } from './dom.js';

/** Is the app already running from the Home Screen? */
export const installed = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;

const steps = (title, list, address, source) => [
  h('h2', {}, title),
  h('ol', { class: 'steps' }, list.map((step) => h('li', {}, step))),
  h('p', { class: 'aside' }, 'From ', h('a', { href: address }, source), '.'),
];
const press = (name) => h('b', {}, name);

export async function phone() {
  return {
    title: 'Put this app on your phone',
    page: h('article', { class: 'sheet' },
      h('a', { href: '#/' }, 'Back to your units'),
      h('h1', {}, 'Put this app on your phone'),
      h('p', {}, 'It gets its own icon and opens without the bars of the browser. It is still this website, so there is nothing to download from a shop.'),
      h('p', {}, 'Do this before your first lesson. On an iPhone, the app on the Home Screen keeps its own progress, apart from Safari.'),
      ...steps('iPhone and iPad', [
        ['Open this page in ', press('Safari'), '.'],
        ['Tap ', press('Share'), ', the square with an arrow. If you do not see it, it is in the menu next to the address.'],
        ['Scroll down and tap ', press('Add to Home Screen'), '.'],
        ['If there is a switch called ', press('Open as Web App'), ', turn it on. Then tap ', press('Add'), '.'],
      ], 'https://support.apple.com/guide/iphone/open-as-web-app-iphea86e5236/ios', 'Apple’s iPhone guide'),
      ...steps('Android', [
        ['Open this page in ', press('Chrome'), '.'],
        ['Tap the three dots next to the address.'],
        ['Tap ', press('Add to home screen'), ', then ', press('Install'), '.'],
      ], 'https://support.google.com/chrome/answer/9658361?co=GENIE.Platform%3DAndroid', 'Google’s Chrome guide')),
  };
}
