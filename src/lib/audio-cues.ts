import { beatOf, CELLS_PER_PHRASE, PHRASES_PER_PAGE, PHRASE_BEATS } from "./score";
import type { Cue } from "./types";

const PHRASES = PHRASES_PER_PAGE;
const NOTES = 8;
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** Brightness (zero crossings) as a 0 to 5 scale degree, ranked within this one recording. */
export function measure(samples: Float32Array, parts: number) {
  const size = Math.max(1, Math.floor(samples.length / parts));
  const bright: number[] = [];
  const loud: number[] = [];
  for (let p = 0; p < parts; p++) {
    let crossings = 0;
    let sum = 0;
    const from = p * size;
    for (let i = from + 1; i < from + size && i < samples.length; i++) {
      if (samples[i] >= 0 !== samples[i - 1] >= 0) crossings++;
      sum += samples[i] * samples[i];
    }
    bright.push(crossings);
    loud.push(Math.sqrt(sum / size));
  }
  const rank = (xs: number[], levels: number) => {
    const sorted = [...xs].sort((a, b) => a - b);
    return xs.map((x) => Math.min(levels - 1, Math.floor((sorted.indexOf(x) / Math.max(1, xs.length)) * levels)));
  };
  return { degrees: rank(bright, 6), loudness: rank(loud, 5) };
}

/** Audio with no lyrics: four equal sections of four cells, each named by when it starts. */
export function cuesFromAudio(seconds: number, samples?: Float32Array): Cue[] {
  const total = Number.isFinite(seconds) && seconds > 0 ? seconds : (PHRASES * PHRASE_BEATS * 10) / 27;
  const notes = samples && measure(samples, PHRASES * NOTES);
  const colours = samples && measure(samples, PHRASES * CELLS_PER_PHRASE);
  return Array.from({ length: PHRASES }, (_, i) => {
    const from = (total * i) / PHRASES;
    const to = (total * (i + 1)) / PHRASES;
    const melody = notes ? notes.degrees.slice(i * NOTES, (i + 1) * NOTES) : [0, 2, 4, i];
    return {
      text: `Section ${i + 1}, ${clock(from)} to ${clock(to)}`,
      startBeat: beatOf(from),
      endBeat: beatOf(to),
      labels: Array.from({ length: CELLS_PER_PHRASE }, (_, c) => clock(from + ((to - from) * (1 + 3 * c)) / 16)),
      measured: {
        melody,
        pulses: notes ? 3 + notes.loudness.slice(i * NOTES, (i + 1) * NOTES).filter((x) => x >= 2).length % 7 : 4 + i,
        colours: Array.from({ length: CELLS_PER_PHRASE }, (_, c) => (colours ? colours.loudness[i * CELLS_PER_PHRASE + c] : (i + c) % 5)),
      },
    };
  });
}

export const MAX_ANALYSE_BYTES = 80 * 1024 * 1024;

/** Decodes a chosen file inside this tab, to 22 kHz mono. Null when the browser cannot decode it. */
export async function readSamples(file: File) {
  if (file.size > MAX_ANALYSE_BYTES) return null;
  try {
    const buffer = await new OfflineAudioContext(1, 1, 22050).decodeAudioData(await file.arrayBuffer());
    return buffer.getChannelData(0);
  } catch {
    return null;
  }
}
