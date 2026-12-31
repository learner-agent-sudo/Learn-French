// What the app does with your data, what it cannot do, and who made the parts it uses.
import { deleting, h } from './dom.js';
import { isHere, megabytes, remove } from './listener.js';

const link = (href, text) => h('a', { href }, text);

export async function about() {
  const hears = await isHere();
  return {
    title: 'About this app',
    page: h('article', { class: 'sheet' },
      h('a', { href: '#/' }, 'Back to your units'),
      h('h1', {}, 'About this app'),
      h('h2', {}, 'Your privacy'),
      h('ul', { class: 'points' },
        h('li', {}, 'There is no account. The app itself has no tracking and no advertising.'),
        h('li', {}, 'Your answers and your progress are kept in this browser only. On the page ', link('#/progress', 'Your progress'), ' you can take them to another phone or browser with a backup file, or delete them.'),
        h('li', {}, 'When you read aloud or practise a vowel, the microphone is on only while you record. Your voice is judged on your own device. It is never saved or sent.'),
        h('li', {}, 'The page can only load its own files. Your browser blocks everything else, with one exception: YouTube’s player.'),
        h('li', {}, 'The app uses the YouTube API Services to show videos. YouTube belongs to Google. Nothing is loaded from there until you ask for a video. Google then receives your IP address, may store data in your browser and may show ads. ',
          link('https://www.youtube.com/t/terms', 'YouTube’s terms'), ' and ', link('https://policies.google.com/privacy', 'Google’s privacy policy'), ' apply.'),
        h('li', {}, 'Videos are shown in YouTube’s ', link('https://support.google.com/youtube/answer/171780', 'privacy-enhanced mode'),
          '. Google says that it does not use what you watch there to personalise YouTube or ads.'),
        h('li', {}, 'The site is hosted by GitHub, which ',
          link('https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages', 'logs visitors’ IP addresses'),
          ' for security.')),
      hears && deleting(`Delete the listener (${await megabytes()} MB)`, 'Delete the listener from this browser? To get feedback when you read aloud, you will have to download it again.', remove, 'The listener is deleted.'),
      h('h2', {}, 'Known limits'),
      h('ul', { class: 'points' },
        h('li', {}, 'The feedback on your pronunciation is guidance, not a verdict. In our tests the app missed about one mistake in four, and marked about one good sound in a hundred as wrong. A vowel training is stricter: there it doubted 4 to 7 good vowels in a hundred. Noise makes it worse, and it cannot judge the r.'),
        h('li', {}, 'Those tests used recordings of French speakers and synthetic voices. We also let the app listen to four British students of French. It corrected about 5 in 100 of their sounds, against 1 in 100 of French speakers. Nobody has checked by ear which of these corrections were right.'),
        h('li', {}, 'Safari ', link('https://webkit.org/tracking-prevention/', 'deletes a site’s data'),
          ' after seven days of use without a visit to that site. ', link('#/phone', 'Putting this app on your Home Screen'), ' avoids that.'),
        h('li', {}, 'The memory review forecasts when you are about to forget something. It goes by your answers, but its settings come from other people’s flash cards, so it is not always right. The app cannot send reminders: you see what is waiting when you open it.'),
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
        h('li', {}, 'The listener, which hears your pronunciation: a model by ', link('https://huggingface.co/Cnam-LMSSC/wav2vec2-french-phonemizer', 'Cnam-LMSSC'),
          ' (Malo Olivier, Julien Hauret and Éric Bavu, 2023), developed from a ', link('https://huggingface.co/facebook/wav2vec2-base-fr-voxpopuli-v2', 'model by Facebook AI'),
          ' that is licensed for non-commercial use only (', link('https://creativecommons.org/licenses/by-nc/4.0/', 'CC BY-NC 4.0'),
          '). This app is therefore free, and must never be sold. ', link('listener/LICENCES.txt', 'All its makers, changes and licences')),
        h('li', {}, 'Lettering: ', link('https://software.sil.org/andika/', 'Andika'), ' by SIL International, designed for people learning to read, and ',
          link('https://github.com/TypeTogether/Playwrite', 'Playwrite France'), ' by TypeTogether, modelled on French school handwriting. Both are free under the SIL Open Font License (',
          link('fonts/ANDIKA-LICENCE.txt', 'Andika licence'), ', ', link('fonts/PLAYWRITE-LICENCE.txt', 'Playwrite licence'), ').'))),
  };
}
