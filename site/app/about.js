// What the app does with your data, what it cannot do, and who made the parts it uses.
import { h } from './dom.js';

const link = (href, text) => h('a', { href }, text);

export async function about() {
  return {
    title: 'About this app',
    page: h('article', { class: 'sheet' },
      h('a', { href: '#/' }, 'Back to your units'),
      h('h1', {}, 'About this app'),
      h('h2', {}, 'Your privacy'),
      h('ul', { class: 'points' },
        h('li', {}, 'There is no account, no tracking and no advertising.'),
        h('li', {}, 'The page can only load its own files. Your browser blocks anything else, so your answers cannot be sent anywhere.'),
        h('li', {}, 'The site is hosted by GitHub, which ',
          link('https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages', 'logs visitors’ IP addresses'),
          ' for security.')),
      h('h2', {}, 'Known limits'),
      h('ul', { class: 'points' },
        h('li', {}, 'No French speaker has checked the lessons. An AI wrote them, and automatic tests compare them with independent French reference data.'),
        h('li', {}, 'The voice is synthetic. A French sound-recognition model has checked that every recording says the right sounds.')),
      h('h2', {}, 'Credits'),
      h('ul', { class: 'points' },
        h('li', {}, 'Voice: made with ', link('https://github.com/OHF-Voice/piper1-gpl', 'Piper'), ' and its “siwis” voice, which was trained on ',
          link('https://doi.org/10.7488/ds/1705', 'The SIWIS French Speech Synthesis Database'),
          ' by Junichi Yamagishi, Pierre-Edouard Honnet, Philip Garner and Alexandros Lazaridis, University of Edinburgh (2017), ',
          link('https://creativecommons.org/licenses/by/4.0/', 'CC BY 4.0'), '. The phrases here are new synthetic speech, trimmed and set to one loudness.'),
        h('li', {}, 'Lettering: ', link('https://software.sil.org/andika/', 'Andika'), ' by SIL International, designed for people learning to read, and ',
          link('https://github.com/TypeTogether/Playwrite', 'Playwrite France'), ' by TypeTogether, modelled on French school handwriting. Both are free under the SIL Open Font License (',
          link('fonts/ANDIKA-LICENCE.txt', 'Andika licence'), ', ', link('fonts/PLAYWRITE-LICENCE.txt', 'Playwrite licence'), ').'))),
  };
}
