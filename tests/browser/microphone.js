// A pretend microphone: it plays a recording into the app, in a quiet room, as if somebody read aloud.
import { fileURLToPath } from 'node:url';
import { unit } from './learner.js';

/**
 * Put it in the place of the real one, before the app starts. state, which a test can change later:
 *   says        what will be heard next, or null for nobody
 *   noise       how loud the room is: 0.001 is quiet
 *   dead        true: only zeros arrive, as when the phone's own switch is off
 *   error       the name of the error with which the browser refuses
 *   permission  'granted', 'denied' or 'prompt'
 */
export async function pretendMicrophone(page, state = {}) {
  await page.route('**/mistakes/*', (route) => route.fulfill({ path: fileURLToPath(new URL(`./mistakes/${route.request().url().split('/').at(-1)}`, import.meta.url)) }));
  await page.addInitScript((given) => {
    if (!navigator.mediaDevices) return; // an empty page
    const microphone = { says: null, noise: 0.001, dead: false, error: null, permission: 'granted', streams: [], ...given };
    window.microphone = microphone;
    // on the prototypes, because Safari's engine may make navigator.mediaDevices anew, and forget what was attached to it
    Permissions.prototype.query = async () => ({ state: microphone.permission });
    MediaDevices.prototype.getUserMedia = async () => {
      if (microphone.error) throw new DOMException('pretended', microphone.error);
      const context = new AudioContext();
      const out = context.createMediaStreamDestination();
      const play = (buffer, when, loop) => {
        const source = context.createBufferSource();
        source.buffer = buffer;
        source.loop = loop;
        source.connect(out);
        source.start(when);
      };
      if (!microphone.dead) {
        const room = context.createBuffer(1, 2 * context.sampleRate, context.sampleRate);
        let seed = 1; // the same noise every time, so that a test does not depend on luck
        const chance = () => { seed = (seed * 16_807) % 2_147_483_647; return seed / 2_147_483_647; };
        room.copyToChannel(Float32Array.from({ length: room.length }, () => (chance() - 0.5) * microphone.noise), 0);
        play(room, 0, true);
      }
      if (microphone.says) {
        const sound = await context.decodeAudioData(await (await fetch(microphone.says)).arrayBuffer());
        play(sound, context.currentTime + 0.4, false);
      }
      await context.resume();
      microphone.streams.push(out.stream);
      return out.stream;
    };
  }, state);
}

/**
 * Who reads aloud next: a phrase by its name ("salut", or "salut-slow"), in the app's own voice, or a file from "mistakes".
 * Those were made with the same voice from these sounds: bɔnʒuʁ (bonjour-n), salu (salut-oo) and kɔmɑ̃talevus (vous-s).
 */
export const recording = (name) => (`${name.replace(/-slow$/, '')}` in { ...unit.phrases, ...unit.lines } ? `audio/${unit.id}/${name}.mp3` : `mistakes/${name}.mp3`);
export const set = (page, state) => page.evaluate((changes) => { Object.assign(window.microphone, changes); }, state);

/** Tap a button that starts the recording, and read. */
export async function read(page, name, button = 'Read aloud') {
  await set(page, { says: name && recording(name) });
  await page.getByRole('button', { name: button, exact: true }).click();
}
