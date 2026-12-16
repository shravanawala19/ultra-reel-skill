import fs from 'node:fs';
import path from 'node:path';

const SAMPLE_RATE = 44100;
const DURATION = Number(process.env.DURATION || 29.0);
const NUM_SAMPLES = Math.floor(SAMPLE_RATE * DURATION);
const left = new Float32Array(NUM_SAMPLES);
const right = new Float32Array(NUM_SAMPLES);

export function addSample(idx, l, r) {
  if (idx >= 0 && idx < NUM_SAMPLES) {
    left[idx] += l;
    right[idx] += r;
  }
}

export function addKick(t, amp = 0.55) {
  const start = Math.floor(t * SAMPLE_RATE);
  const len = Math.floor(0.22 * SAMPLE_RATE);
  let phase = 0;
  for (let i = 0; i < len; i++) {
    const dt = i / SAMPLE_RATE;
    const freq = 46 + 115 * Math.exp(-dt * 28);
    phase += (2 * Math.PI * freq) / SAMPLE_RATE;
    const env = Math.exp(-dt * 14) * Math.min(1, dt / 0.003);
    const s = Math.sin(phase) * env * amp;
    addSample(start + i, s, s);
  }
}

export function addHat(t, amp = 0.1) {
  const start = Math.floor(t * SAMPLE_RATE);
  const len = Math.floor(0.055 * SAMPLE_RATE);
  let seed = Math.floor(t * 10000) + 1337;
  for (let i = 0; i < len; i++) {
    const dt = i / SAMPLE_RATE;
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const noise = (seed / 0xffffffff) * 2 - 1;
    const env = Math.exp(-dt * 75);
    const s = noise * env * amp;
    addSample(start + i, s * 0.9, s * 1.1);
  }
}

export function addBass(t, dur, freq, amp = 0.24) {
  const start = Math.floor(t * SAMPLE_RATE);
  const len = Math.floor(dur * SAMPLE_RATE);
  for (let i = 0; i < len; i++) {
    const dt = i / SAMPLE_RATE;
    const attack = Math.min(1, dt / 0.015);
    const release = Math.min(1, (dur - dt) / 0.04);
    const env = attack * Math.max(0, release);
    const s = (Math.sin(2 * Math.PI * freq * dt) * 0.8 + Math.sin(4 * Math.PI * freq * dt) * 0.2) * env * amp;
    addSample(start + i, s, s);
  }
}

export function addChime(t, freq, dur = 0.28, amp = 0.22, pan = 0) {
  const start = Math.floor(t * SAMPLE_RATE);
  const len = Math.floor(dur * SAMPLE_RATE);
  const lGain = 1 - Math.max(0, pan);
  const rGain = 1 + Math.min(0, pan);
  for (let i = 0; i < len; i++) {
    const dt = i / SAMPLE_RATE;
    const env = Math.exp(-dt * 12) * Math.min(1, dt / 0.004);
    const s = (Math.sin(2 * Math.PI * freq * dt) * 0.75 + Math.sin(4 * Math.PI * freq * dt) * 0.25) * env * amp;
    addSample(start + i, s * lGain, s * rGain);
  }
}

export function addWhoosh(t, dur = 0.45, amp = 0.16) {
  const start = Math.floor(t * SAMPLE_RATE);
  const len = Math.floor(dur * SAMPLE_RATE);
  let seed = 98765;
  let lp = 0;
  for (let i = 0; i < len; i++) {
    const dt = i / SAMPLE_RATE;
    const norm = dt / dur;
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const noise = (seed / 0xffffffff) * 2 - 1;
    const cutoff = 0.04 + 0.18 * Math.sin(Math.PI * norm);
    lp += cutoff * (noise - lp);
    const env = Math.sin(Math.PI * norm) * amp;
    addSample(start + i, lp * env, lp * env);
  }
}

export function buildDefaultBgMusicAndSfx(outFile = 'audio.wav') {
  // 120 BPM groove (0.5s/beat) — D minor / F major progression: D2, Bb1, C2
  const bassNotes = [73.42, 73.42, 58.27, 65.41];
  const totalBeats = Math.floor(DURATION / 0.5) - 1;
  for (let beat = 0; beat < totalBeats; beat++) {
    const t = beat * 0.5;
    const inTension = t >= 6.0 && t < 10.0; // Beat 3 fog tension drop
    if (!inTension || beat % 2 === 0) {
      addKick(t, inTension ? 0.3 : 0.52);
    }
    if (!inTension) {
      addHat(t + 0.25, 0.09);
      if (beat % 4 === 3) addHat(t + 0.375, 0.06);
    }
    if (beat % 2 === 0) {
      const note = bassNotes[Math.floor(beat / 4) % bassNotes.length];
      addBass(t, 0.92, note, inTension ? 0.16 : 0.24);
    }
  }

  // Beat-synced SFX cues (customize timestamps to your beat table)
  addWhoosh(1.75, 0.45, 0.2);
  addKick(2.0, 0.65);
  addChime(4.1, 880, 0.32, 0.24);
  addChime(4.2, 1318.5, 0.35, 0.18);
  addWhoosh(5.8, 0.5, 0.15);
  addWhoosh(9.85, 0.4, 0.18);
  addChime(11.1, 520, 0.09, 0.25);
  addChime(12.9, 659.25, 0.22, 0.2);
  addChime(13.0, 987.77, 0.25, 0.16);
  addChime(16.2, 587.33, 0.3, 0.2);
  addChime(17.3, 783.99, 0.26, 0.2, 0.2);
  addChime(21.4, 659.25, 0.22, 0.22, -0.2);
  addChime(21.52, 987.77, 0.28, 0.22, 0.2);

  // Beat 7 warm Dm7 chord swell (D4, F4, A4, C5)
  for (const f of [293.66, 349.23, 440.0, 523.25]) {
    addChime(Math.max(0, DURATION - 3.8), f, 2.8, 0.09);
  }

  // Soft limiter + clean fade in/out for seamless loop
  const fadeInSamples = Math.floor(0.05 * SAMPLE_RATE);
  const fadeOutSamples = Math.floor(0.2 * SAMPLE_RATE);
  const pcm = Buffer.alloc(NUM_SAMPLES * 4);
  for (let i = 0; i < NUM_SAMPLES; i++) {
    let gain = 1.0;
    if (i < fadeInSamples) gain = i / fadeInSamples;
    if (i > NUM_SAMPLES - fadeOutSamples) gain = (NUM_SAMPLES - i) / fadeOutSamples;
    const l = Math.tanh(left[i] * gain * 0.85);
    const r = Math.tanh(right[i] * gain * 0.85);
    pcm.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(l * 32767))), i * 4);
    pcm.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(r * 32767))), i * 4 + 2);
  }

  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(2, 22);
  header.writeUInt32LE(SAMPLE_RATE, 24);
  header.writeUInt32LE(SAMPLE_RATE * 4, 28);
  header.writeUInt16LE(4, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(pcm.length, 40);

  const outPath = path.resolve(outFile);
  fs.writeFileSync(outPath, Buffer.concat([header, pcm]));
  console.log(`Wrote ${outPath} (${DURATION}s, ${((header.length + pcm.length) / 1024) | 0} KB)`);
}

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}`) {
  buildDefaultBgMusicAndSfx(process.env.OUT_AUDIO || 'audio.wav');
}
