// A pretend microphone: it plays a recording into the app, in a quiet room, as if somebody read aloud.
import { fileURLToPath } from 'node:url';
import { unit } from './learner.js';

/**
 * Put it in the place of the real one, before the app starts. state, which a test can change later:
 *   says        what will be heard next, or null for nobody
 *   after       how many seconds later it begins. Below zero, its beginning is lost, as when somebody speaks too early
 *   noise       how loud the room is: 0.001 is quiet
 *   dead        true: only zeros arrive, as when the phone's own switch is off
 *   error       the name of the error with which the browser refuses
 *   permission  'granted', 'denied' or 'prompt'
 *   travels     true: the sound comes in a stream, as from a real microphone. On a busy computer, it stutters on the way, and
 *               the listener may doubt any sound. So everywhere else, the app's own sound system plays it, where nothing is lost.
 */
export async function pretendMicrophone(page, state = {}) {
  await page.route('**/mistakes/*', (route) => route.fulfill({ path: fileURLToPath(new URL(`./mistakes/${route.request().url().split('/').at(-1)}`, import.meta.url)) }));
  await page.addInitScript((given) => {
    if (!navigator.mediaDevices) return; // an empty page
    const microphone = { says: null, after: 0.4, noise: 0.001, dead: false, error: null, permission: 'granted', travels: false, streams: [], ...given };
    window.microphone = microphone;
    const LENGTH = 14; // seconds: longer than any recording
    let heard; // the room, and the voice in it, as one piece of sound
    const kept = []; // where the streams come from: without this, the browser could clear them away
    const play = (context) => {
      const source = context.createBufferSource();
      source.buffer = heard;
      source.loop = true;
      source.start();
      return source;
    };
    // on the prototypes, because Safari's engine may make navigator.mediaDevices anew, and forget what was attached to it
    Permissions.prototype.query = async () => ({ state: microphone.permission });
    MediaDevices.prototype.getUserMedia = async () => {
      if (microphone.error) throw new DOMException('pretended', microphone.error);
      const context = new AudioContext();
      heard = context.createBuffer(1, LENGTH * context.sampleRate, context.sampleRate);
      const samples = heard.getChannelData(0);
      let seed = 1; // the same noise every time, so that a test does not depend on luck
      const chance = () => { seed = (seed * 16_807) % 2_147_483_647; return seed / 2_147_483_647; };
      if (!microphone.dead) samples.forEach((_, i) => { samples[i] = (chance() - 0.5) * microphone.noise; });
      if (microphone.says) {
        const voice = await context.decodeAudioData(await (await fetch(microphone.says)).arrayBuffer());
        const start = Math.round(microphone.after * context.sampleRate);
        voice.getChannelData(0).forEach((value, i) => { if (start + i >= 0) samples[start + i] += value; });
      }
      const out = context.createMediaStreamDestination();
      kept.push(out);
      if (microphone.travels) {
        play(context).connect(out);
        await context.resume();
      }
      microphone.streams.push(out.stream);
      return out.stream;
    };
    const { createMediaStreamSource } = AudioContext.prototype;
    AudioContext.prototype.createMediaStreamSource = function pretended(stream) {
      return microphone.travels ? createMediaStreamSource.call(this, stream) : play(this);
    };
  }, state);
}

/**
 * Who reads aloud next: a phrase by its name ("salut", or "salut-slow"), in the app's own voice, or a file from "mistakes".
 * Those were made with the same voice from these sounds: bɔnʒuʁ (bonjour-n), salu (salut-oo), kɔmɑ̃talevus (vous-s) and
 * bɔ̃ʒuʁ mədam (bonjour-muh-dam).
 */
export const recording = (name) => (`${name.replace(/-slow$/, '')}` in { ...unit.phrases, ...unit.lines } ? `audio/${unit.id}/${name}.mp3` : `mistakes/${name}.mp3`);
export const set = (page, state) => page.evaluate((changes) => { Object.assign(window.microphone, changes); }, state);

/** Tap a button that starts the recording, and read. */
export async function read(page, name, button = 'Read aloud') {
  await set(page, { says: name && recording(name) });
  await page.getByRole('button', { name: button, exact: true }).click();
}
