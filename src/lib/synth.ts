import { secondsOf } from "./score";
import type { Score, ScoreEvent, VoiceName } from "./types";

/** Voice tables and envelope from the render.py published with the einvideo: [partial, level], attack, decay. */
const VOICES: Record<VoiceName, { partials: [number, number][]; attack: number; decay: number }> = {
  glass: { partials: [[1, 0.9], [2, 0.08], [3, 0.02]], attack: 0.005, decay: 2.8 },
  bell: { partials: [[1, 0.7], [2.76, 0.5], [5.4, 0.35], [8.93, 0.15]], attack: 0.003, decay: 3.8 },
  kalimba: { partials: [[1, 0.9], [4, 0.12], [10, 0.04]], attack: 0.003, decay: 3.6 },
  marimba: { partials: [[1, 0.9], [4, 0.08], [10, 0.02]], attack: 0.003, decay: 4 },
  musicbox: { partials: [[1, 0.7], [2, 0.25]], attack: 0.002, decay: 3.2 },
  pad: { partials: [[1, 0.5], [1.003, 0.3], [2, 0.15]], attack: 0.08, decay: 1.5 },
  knock: { partials: [[1, 0.9], [1.7, 0.1]], attack: 0.001, decay: 5 },
};

function addEvent(left: Float32Array, right: Float32Array, e: ScoreEvent, rate: number) {
  const start = Math.round((e.startBeat * 10 * rate) / 27);
  const count = Math.min(Math.round((e.durationSamples * rate) / 54000), left.length - start);
  if (count <= 0) return;
  const seconds = count / rate; // A note cut off by the end decays over what is left of it, as in the original.
  const { partials, attack, decay } = VOICES[e.voice];
  const angle = ((Math.max(-1, Math.min(1, e.pan)) + 1) * Math.PI) / 4;
  const l = Math.cos(angle) * e.gain;
  const r = Math.sin(angle) * e.gain;
  const usable = partials.filter(([p]) => e.frequency * p < rate / 2);
  for (let i = 0; i < count; i++) {
    const t = i / rate;
    let v = 0;
    for (const [p, level] of usable) v += level * Math.sin(2 * Math.PI * e.frequency * p * t);
    v *= Math.min(1, t / attack) * Math.exp((-decay * t) / Math.max(seconds, 0.05)) * Math.min(1, Math.max(0, seconds - t) / 0.06);
    left[start + i] += v * l;
    right[start + i] += v * r;
  }
}

/** A round up to a minute renders at Melos's 54 kHz; longer ones at 24 kHz, to keep memory modest. */
export const renderRate = (score: Score) => (secondsOf(score.totalBeats) <= 60 ? 54000 : 24000);
export const MAX_SYNTH_SECONDS = 600;

export async function renderScore(score: Score, rate = renderRate(score), cancelled = () => false) {
  const length = Math.ceil(Math.min(secondsOf(score.totalBeats), MAX_SYNTH_SECONDS) * rate);
  const left = new Float32Array(length);
  const right = new Float32Array(length);
  let mark = performance.now();
  for (const e of score.events) {
    addEvent(left, right, e, rate);
    if (performance.now() - mark > 24) {
      await new Promise((done) => setTimeout(done));
      if (cancelled()) return null;
      mark = performance.now();
    }
  }
  let peak = 1e-9;
  for (let i = 0; i < length; i++) peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
  const scale = 0.72 / peak;
  for (let i = 0; i < length; i++) {
    left[i] = Math.tanh(left[i] * scale);
    right[i] = Math.tanh(right[i] * scale);
  }
  return { left, right, rate };
}
