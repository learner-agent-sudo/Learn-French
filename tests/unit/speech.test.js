import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PIECE, evenOut, follow, join, loudness, resample, speechIn } from '../../site/app/speech.js';

const RATE = 48_000;
let seed = 11;
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const noise = (seconds, volume) => Float32Array.from({ length: seconds * RATE }, () => (random() * 2 - 1) * volume);
const tone = (seconds, volume, pitch = 200, rate = RATE) => Float32Array.from({ length: seconds * rate }, (_, i) => volume * Math.sin((2 * Math.PI * pitch * i) / rate));
/** Something like a voice: a tone whose loudness goes up and down with every syllable. */
const voice = (seconds, volume) => tone(seconds, volume).map((value, i) => value * (0.25 + 0.75 * Math.abs(Math.sin((Math.PI * 4 * i) / RATE))));
const mix = (length, ...sounds) => { const all = noise(length, 0.001); for (const [at, sound] of sounds) sound.forEach((value, i) => { all[at * RATE + i] += value; }); return all; };
const levels = (sound) => { const size = PIECE * RATE; return Array.from({ length: Math.floor(sound.length / size) }, (_, i) => loudness(sound.subarray(i * size, (i + 1) * size))); };
const found = (sound) => { const speech = speechIn(levels(sound)); return speech && { from: speech.first * PIECE, to: (speech.last + 1) * PIECE, clear: speech.clear }; };
const near = (a, b, most, message) => assert.ok(Math.abs(a - b) <= most, `${message ?? ''} ${a} is not near ${b}`);

test('speech is found in a quiet room', () => {
  const { from, to, clear } = found(mix(3, [1, voice(1, 0.2)]));
  near(from, 1, 0.06, 'start');
  near(to, 2, 0.06, 'end');
  assert.ok(clear > 30);
});

test('speech is found when it begins at once, and when it is soft', () => {
  near(found(mix(2, [0, voice(1, 0.2)])).to, 1, 0.06);
  near(found(mix(3, [1, voice(1, 0.01)])).from, 1, 0.08);
});

test('a pause between two phrases belongs to the speech', () => {
  const { from, to } = found(mix(4, [0.5, voice(0.8, 0.2)], [2, voice(0.7, 0.2)]));
  near(from, 0.5, 0.06);
  near(to, 2.7, 0.06);
});

test('in a noisy place, speech stands out less', () => {
  const street = mix(3, [0, noise(3, 0.05)], [1, voice(1, 0.2)]);
  const { from, to, clear } = found(street);
  near(from, 1, 0.1);
  near(to, 2, 0.1);
  assert.ok(clear < 18, `${clear}`);
});

test('silence, noise and a tap on the screen are not speech', () => {
  assert.equal(found(mix(3)), null, 'a quiet room');
  assert.equal(found(noise(3, 0.1)), null, 'loud noise');
  assert.equal(found(mix(3, [1, noise(0.03, 0.8)])), null, 'a tap');
  assert.equal(found(new Float32Array(3 * RATE)), null, 'a dead microphone');
  assert.equal(speechIn([]), null);
});

test('a microphone that starts late, or is silenced in pauses, changes nothing', () => {
  const late = mix(3, [1, voice(1, 0.2)]);
  late.fill(0, 0, 0.3 * RATE);
  near(found(late).from, 1, 0.06);
  const gated = new Float32Array(3 * RATE);
  gated.set(voice(1, 0.2), RATE);
  near(found(gated).from, 1, 0.06);
  near(found(gated).to, 2, 0.06);
});

test('changing the number of samples keeps low sounds and removes high ones', () => {
  for (const from of [48_000, 44_100]) {
    const low = resample(tone(0.5, 0.5, 1000, from), from, 16_000);
    assert.equal(low.length, 8000);
    const wanted = tone(0.5, 0.5, 1000, 16_000);
    for (let i = 200; i < 7800; i++) near(low[i], wanted[i], 0.003, `sample ${i}`);
    const high = resample(tone(0.5, 0.5, 11_000, from), from, 16_000);
    assert.ok(loudness(high.subarray(200, 7800)) < -60, 'without a filter this would become a false tone at 5,000');
  }
  const same = tone(0.1, 0.5);
  assert.equal(resample(same, RATE, RATE), same);
});

test('pieces are joined without a click, and evened out without distortion', () => {
  const whole = join([new Float32Array(480).fill(0.5), new Float32Array(960).fill(0.5)], RATE);
  assert.equal(whole.length, 1440);
  assert.equal(whole[0], 0);
  assert.equal(whole.at(-1), 0);
  assert.equal(whole[720], 0.5);
  near(loudness(evenOut(tone(1, 0.01))), -20, 0.5, 'a soft voice becomes louder');
  const clap = tone(1, 0.01);
  clap[24_000] = 0.9;
  assert.ok(evenOut(clap).every((value) => Math.abs(value) <= 0.951), 'one loud moment limits it');
});

/** Gives a recording to follow() piece by piece, as the microphone does. */
function play(sound, options) {
  const size = PIECE * RATE;
  const take = follow(RATE, options);
  const states = [];
  let at = 0;
  for (; at + size <= sound.length; at += size) {
    const state = take.add(sound.subarray(at, at + size));
    if (state !== states.at(-1)) states.push(state);
    if (state === 'over') break;
  }
  return { states, seconds: at / RATE, ...take.result() };
}

test('a recording ends by itself after the last word, and keeps a little silence around it', () => {
  const { states, seconds, sound, clear, dead } = play(mix(6, [1, voice(1, 0.2)]));
  assert.deepEqual(states, ['waiting', 'speaking', 'over']);
  near(seconds, 3.15, 0.15, 'about one second after the end');
  near(sound.length / RATE, 1.8, 0.1, 'length');
  assert.ok(clear > 30);
  assert.equal(dead, undefined);
});

test('it is known whether somebody was speaking before the microphone was on', () => {
  assert.equal(play(mix(6, [1, voice(1, 0.2)])).early, false);
  assert.equal(play(mix(6, [0.2, voice(1, 0.2)])).early, false, 'a quick answer');
  assert.equal(play(mix(6, [0, voice(1, 0.2)])).early, true);
  assert.equal(play(mix(6, [0, noise(0.2, 0.012)], [0.2, voice(1, 0.2)])).early, true, 'a soft s, then the vowel');
  assert.equal(play(mix(6, [0.4, noise(0.2, 0.012)], [0.6, voice(1, 0.2)])).early, false);
  assert.equal(play(mix(6, [0, noise(0.03, 0.5)], [0.8, voice(1, 0.2)])).early, false, 'the tap on the button');
  const late = mix(6, [0, voice(1.5, 0.2)]);
  late.fill(0, 0, 0.3 * RATE);
  assert.equal(play(late).early, true, 'the microphone started in the middle of a word');
  const patient = mix(6, [1, voice(1, 0.2)]);
  patient.fill(0, 0, 0.3 * RATE);
  assert.equal(play(patient).early, false);
});

test('a pause between two sentences does not end a recording that expects one', () => {
  const two = mix(8, [0.5, voice(0.8, 0.2)], [2.8, voice(0.7, 0.2)]);
  near(play(two).sound.length / RATE, 1.6, 0.1);
  near(play(two, { pause: 1.9 }).sound.length / RATE, 3.8, 0.1);
});

test('a recording without speech ends too, and says why', () => {
  const quiet = play(mix(9));
  assert.deepEqual(quiet.states, ['waiting', 'over']);
  assert.equal(quiet.sound, undefined);
  assert.ok(quiet.room < -60, 'a quiet room');
  near(quiet.seconds, 7, 0.1);
  const loud = play(mix(9, [1, voice(1, 0.02)]).map((value) => value + 0.1 * (Math.random() - 0.5)));
  assert.equal(loud.sound, undefined);
  assert.ok(loud.room > -40, 'a voice that is lost in the noise');
  const dead = play(new Float32Array(6 * RATE));
  assert.deepEqual(dead.states, ['starting', 'over']);
  assert.equal(dead.dead, true);
  near(dead.seconds, 4, 0.1);
  near(play(mix(15, [0.5, voice(14, 0.2)])).seconds, 12, 0.1, 'whoever never stops');
});
