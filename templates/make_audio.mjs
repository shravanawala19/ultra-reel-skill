import fs from 'node:fs';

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

export function writeWav(outPath = 'audio.wav') {
  const dataBytes = NUM_SAMPLES * 4;
  const buf = Buffer.alloc(44 + dataBytes);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataBytes, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(SAMPLE_RATE, 24);
  buf.writeUInt32LE(SAMPLE_RATE * 4, 28);
  buf.writeUInt16LE(4, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(dataBytes, 40);

  let offset = 44;
  for (let i = 0; i < NUM_SAMPLES; i++) {
    const l = Math.max(-1, Math.min(1, Math.tanh(left[i])));
    const r = Math.max(-1, Math.min(1, Math.tanh(right[i])));
    buf.writeInt16LE(Math.round(l * 32767), offset);
    buf.writeInt16LE(Math.round(r * 32767), offset + 2);
    offset += 4;
  }
  fs.writeFileSync(outPath, buf);
}
