// A YouTube video above the exercises about it. Nothing is loaded from YouTube before the learner asks for the video.
// What the box around the button says is what YouTube asks of websites that show its player:
// https://developers.google.com/youtube/terms/developer-policies
import { h } from './dom.js';
import { icon } from './icons.js';
import { stop } from './sound.js';

/** YouTube's "privacy-enhanced" player. This is the only other website that index.html lets the page load. */
const PLAYER = 'https://www.youtube-nocookie.com/embed/';

/** The video's own page, for when it does not play inside the app. */
export const onYouTube = ({ id }) => `https://www.youtube.com/watch?v=${id}`;

/** A link that leaves the app. It opens in a new tab, so that the lesson stays where it is. */
export const away = (address, words) => h('a', { href: address, target: '_blank', rel: 'noopener' }, words);

const player = ({ id, title }) => h('iframe', {
  src: `${PLAYER}${id}?rel=0&playsinline=1&hl=en`, // rel=0: at the end, suggest only videos of the same channel. playsinline: do not fill an iPhone's screen
  title: `Video: ${title}`,
  allow: 'autoplay; encrypted-media; picture-in-picture',
  allowfullscreen: true,
  referrerpolicy: 'strict-origin-when-cross-origin', // YouTube refuses to play if it is not told which website asks
});

/** The place of a video: first an offer to load it, then YouTube's player. It stays on the page from one question to the next. */
export function video(film) {
  const place = h('section', { class: 'video', 'aria-label': 'Video' });
  function load() {
    stop();
    const frame = player(film);
    place.replaceChildren(frame);
    frame.focus();
  }
  place.append(h('div', { class: 'video-offer' },
    h('p', {}, h('b', { lang: 'fr' }, film.title), h('span', {}, `By ${film.by}, ${film.seconds} seconds`)),
    h('button', { type: 'button', class: 'button', onclick: load }, icon('play'), 'Load it from YouTube'),
    h('p', { class: 'aside' }, 'YouTube belongs to Google. Once you load the video, Google receives your IP address, may store data in your browser and may show ads. By loading it, you accept ',
      away('https://www.youtube.com/t/terms', 'YouTube’s terms'), ' and ', away('#/about', 'this app’s privacy notes'), '.')));
  return place;
}
