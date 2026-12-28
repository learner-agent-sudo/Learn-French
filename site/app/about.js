// What the app does with your data, what it cannot do, and who made the parts it uses.
import { announce, h } from './dom.js';
import { forgetEverything } from './store.js';

const link = (href, text) => h('a', { href }, text);

/** A button that empties the learner's notebook, after asking. */
function deleteProgress() {
  const status = h('p', {});
  return h('div', {}, h('button', { type: 'button', class: 'button quiet', onclick: () => {
    if (!confirm('Delete all your progress in this browser? This cannot be undone.')) return;
    forgetEverything();
    status.textContent = 'Your progress is deleted.';
    announce(status.textContent);
  } }, 'Delete my progress'), status);
}

export async function about() {
  return {
    title: 'About this app',
    page: h('article', { class: 'sheet' },
      h('a', { href: '#/' }, 'Back to your units'),
      h('h1', {}, 'About this app'),
      h('h2', {}, 'Your privacy'),
      h('ul', { class: 'points' },
        h('li', {}, 'There is no account. The app itself has no tracking and no advertising.'),
        h('li', {}, 'Your answers and your progress are kept in this browser only. Another device or browser starts from the beginning.'),
        h('li', {}, 'The page can only load its own files. Your browser blocks everything else, with one exception: YouTube’s player.'),
        h('li', {}, 'The app uses the YouTube API Services to show videos. YouTube belongs to Google. Nothing is loaded from there until you ask for a video. Google then receives your IP address, may store data in your browser and may show ads. ',
          link('https://www.youtube.com/t/terms', 'YouTube’s terms'), ' and ', link('https://policies.google.com/privacy', 'Google’s privacy policy'), ' apply.'),
        h('li', {}, 'Videos are shown in YouTube’s ', link('https://support.google.com/youtube/answer/171780', 'privacy-enhanced mode'),
          '. Google says that it does not use what you watch there to personalise YouTube or ads.'),
        h('li', {}, 'The site is hosted by GitHub, which ',
          link('https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages', 'logs visitors’ IP addresses'),
          ' for security.')),
      deleteProgress(),
      h('h2', {}, 'Known limits'),
      h('ul', { class: 'points' },
        h('li', {}, 'The app cannot hear you yet, so it does not correct your pronunciation. That part is being built.'),
        h('li', {}, 'Safari ', link('https://webkit.org/tracking-prevention/', 'deletes a site’s data'),
          ' after seven days of use without a visit to that site. ', link('#/phone', 'Putting this app on your Home Screen'), ' avoids that. A backup file is being built.'),
        h('li', {}, 'No French speaker has checked the lessons. An AI wrote them, and automatic tests compare them with independent French reference data.'),
        h('li', {}, 'The voice is synthetic. A French sound-recognition model has checked that every recording says the right sounds.'),
        h('li', {}, 'The questions about a video rest on the transcript that its maker publishes. The maker can remove a video at any time.')),
      h('h2', {}, 'Credits'),
      h('ul', { class: 'points' },
        h('li', {}, 'Video in unit 1: ', link('https://www.youtube.com/@FrancaisavecPierre', 'Français avec Pierre'), ', on YouTube. The app only shows it; it is not part of the app.'),
        h('li', {}, 'Voice: made with ', link('https://github.com/OHF-Voice/piper1-gpl', 'Piper'), ' and its “siwis” voice, which was trained on ',
          link('https://doi.org/10.7488/ds/1705', 'The SIWIS French Speech Synthesis Database'),
          ' by Junichi Yamagishi, Pierre-Edouard Honnet, Philip Garner and Alexandros Lazaridis, University of Edinburgh (2017), ',
          link('https://creativecommons.org/licenses/by/4.0/', 'CC BY 4.0'), '. The phrases here are new synthetic speech, trimmed and set to one loudness.'),
        h('li', {}, 'Lettering: ', link('https://software.sil.org/andika/', 'Andika'), ' by SIL International, designed for people learning to read, and ',
          link('https://github.com/TypeTogether/Playwrite', 'Playwrite France'), ' by TypeTogether, modelled on French school handwriting. Both are free under the SIL Open Font License (',
          link('fonts/ANDIKA-LICENCE.txt', 'Andika licence'), ', ', link('fonts/PLAYWRITE-LICENCE.txt', 'Playwrite licence'), ').'))),
  };
}
