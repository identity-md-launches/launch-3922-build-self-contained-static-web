import type { Cell, Cue, ScaleName, Score, ScoreEvent, SoundTheme, ThemeLayer, VoiceName } from "./types";

/**
 * The lyric-cell scorer, ported from the source kit published with Melos's einvideo
 * (build_score.cjs and sound-theme-engine.js). Given Melos's four lines it returns the published
 * score.json event for event; tests/score.test.ts holds it to that.
 */

export const BEATS_PER_SECOND = 27 / 10;
export const PHRASE_BEATS = 16;
export const CELLS_PER_PHRASE = 4;
export const PHRASES_PER_PAGE = 4;

export const secondsOf = (beat: number) => (beat * 10) / 27;
export const beatOf = (seconds: number) => {
  const beat = (seconds * 27) / 10;
  // LRC keeps two or three decimals, so a line meant for beat 16 arrives as 16.0002.
  return Math.abs(beat - Math.round(beat)) < 0.014 ? Math.round(beat) : beat;
};

const VOWELS: Record<string, number> = { a: 0, e: 2, i: 4, o: 1, u: 3, y: 5 };
const LINE_VOICES: VoiceName[] = ["glass", "kalimba", "bell", "pad"];
const LINE_ROOTS = [0, 200, 400, 700];

export const SCALES: Record<ScaleName, number[]> = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  pentatonic: [0, 2, 4, 7, 9],
  whole: [0, 2, 4, 6, 8, 10],
  chromatic: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
};

const letters = (text: string) => text.normalize("NFKD").toLowerCase().replace(/[^a-z]/g, "");
const mod = (n: number, m: number) => ((n % m) + m) % m;

export function seedOf(text: string) {
  let n = 17;
  for (const c of text) n = (n * 33 + c.codePointAt(0)!) % 1000003;
  return n;
}

export function scaleCents(scale: ScaleName, degree: number) {
  const steps = SCALES[scale];
  return steps[mod(degree, steps.length)] * 100 + 1200 * Math.floor(degree / steps.length);
}

const gate = (l: ThemeLayer, step: number) =>
  !l.muted && l.pulses > 0 && (mod(step + l.rotation, 12) * l.pulses) % 12 < l.pulses;

function melodyIndex(l: ThemeLayer, step: number) {
  let hits = 0;
  for (let k = 0; k <= step; k++) if (gate(l, k)) hits++;
  const n = l.melody.length;
  const o = Math.max(0, hits - 1);
  if (l.direction === "reverse") return n - 1 - (o % n);
  if (l.direction === "pingpong") {
    const period = Math.max(1, 2 * n - 2);
    const p = o % period;
    return p < n ? p : period - p;
  }
  if (l.direction === "orbit") return mod(o * 3 + l.rotation + 1, n);
  return o % n;
}

const MIX_GAIN = 0.24;

function themeEventsAt(theme: SoundTheme, step: number) {
  const k = mod(step, 12);
  const out = theme.layers.flatMap((l, i) =>
    gate(l, k)
      ? [{
          voice: l.voice,
          cents: theme.rootCents + scaleCents(theme.scale, l.melody[melodyIndex(l, k)]) + l.octave * 1200,
          detuneCents: l.detuneCents,
          gain: l.gain,
          pan: l.pan,
          hand: (k + i) % 2 === 1,
          durationBeats: l.durationBeats,
        }]
      : [],
  );
  const total = out.reduce((n, e) => n + e.gain, 0);
  return total > MIX_GAIN ? out.map((e) => ({ ...e, gain: (e.gain * MIX_GAIN) / total })) : out;
}

/** Up to four cells a phrase: a short line gives one word a cell, a long line shares them out in order. */
export function groupWords(text: string, max = CELLS_PER_PHRASE) {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length <= max) return words;
  const out: string[] = [];
  for (let i = 0; i < max; i++) {
    out.push(words.slice(Math.round((i * words.length) / max), Math.round(((i + 1) * words.length) / max)).join(" "));
  }
  return out;
}

function themeFor(title: string, cue: Cue, i: number): SoundTheme {
  const slot = i % PHRASES_PER_PAGE;
  const clean = letters(cue.text);
  let melody = cue.measured?.melody ?? [...clean].filter((c) => c in VOWELS).map((c) => VOWELS[c]);
  // Scripts without Latin vowels still get a melody of their own, read from their characters.
  if (!melody.length) melody = [...cue.text.replace(/\s/g, "")].map((c) => c.codePointAt(0)! % 6);
  if (!melody.length) melody = [0];
  // The published scorer counts "a" with the consonants (its degree is 0). Kept, so recipes match.
  const consonants = [...clean].filter((c) => !VOWELS[c]).length;
  return {
    schema: "ein-sound-theme/1",
    name: `${title} · ${cue.text}`.slice(0, 96),
    clock: { schema: "ein-clock/1", numerator: 10, denominator: 27, loopBeats: 12, speed: 1 },
    rootCents: LINE_ROOTS[slot],
    scale: "pentatonic",
    epoch: 0,
    boardEnabled: true,
    layers: [{
      id: `line-${i + 1}`,
      name: cue.text.slice(0, 64),
      voice: LINE_VOICES[slot],
      gain: 0.065,
      pan: (slot - 1.5) * 0.18,
      octave: 0,
      detuneCents: 0,
      pulses: cue.measured?.pulses ?? 3 + (consonants % 7),
      rotation: (i * 2) % 12,
      melody: melody.slice(0, 32),
      direction: "forward",
      durationBeats: slot === 3 ? 2.4 : 1.1,
      respond: false,
      muted: false,
    }],
  };
}

type Draft = Omit<ScoreEvent, "startBeat" | "startFrame" | "startSample" | "durationSamples" | "frequency"> & {
  beat: number;
  durationBeats: number;
};

export function buildScore(input: { title: string; credit?: string; cues: Cue[]; rights?: Score["rights"] }): Score {
  const { title, cues } = input;
  if (!cues.length) throw new Error("Add at least one line of lyrics.");
  const themes: Score["themes"] = [];
  const cells: Cell[] = [];
  const drafts: Draft[] = [];

  cues.forEach((cue, i) => {
    const slot = i % PHRASES_PER_PAGE;
    const span = cue.endBeat - cue.startBeat;
    const theme = themeFor(title, cue, i);
    themes.push({ cue: i, beat: cue.startBeat, text: cue.text, theme });
    for (let local = 0; local < span; local++) {
      for (const e of themeEventsAt(theme, local)) {
        drafts.push({ ...e, cue: i, word: null, kind: "theme", beat: cue.startBeat + local });
      }
    }
    const labels = cue.labels ?? groupWords(cue.text);
    labels.forEach((word, w) => {
      const plain = letters(word);
      const vowel = [...plain].find((c) => c in VOWELS) ?? "a";
      const degree = cue.measured?.colours[w] ?? VOWELS[vowel];
      // Four cells over sixteen beats land on 1, 4, 7 and 10, as in the original.
      const beat = cue.startBeat + (span * (1 + (w * 12) / labels.length)) / PHRASE_BEATS;
      cells.push({
        id: `cell-${i + 1}-${w + 1}`,
        cue: i,
        word,
        wordIndex: w,
        appearBeat: beat,
        seed: seedOf(word),
        letters: plain.length,
        vowel,
        colour: degree % 5,
      });
      drafts.push({
        cue: i,
        word,
        kind: "word",
        beat,
        voice: w % 2 ? "musicbox" : "kalimba",
        cents: LINE_ROOTS[slot] + scaleCents(theme.scale, degree) + 1200,
        detuneCents: 0,
        gain: 0.075,
        pan: -0.55 + (w * 1.1) / Math.max(1, labels.length - 1),
        durationBeats: 1.8,
        hand: w % 2 === 1,
      });
    });
    drafts.push({
      cue: i, word: null, kind: "bed", beat: cue.startBeat, voice: "pad", cents: LINE_ROOTS[slot] - 1200,
      detuneCents: 0, gain: 0.035, pan: (slot - 1.5) * 0.15, durationBeats: span, hand: false,
    });
  });

  drafts.sort((a, b) => a.beat - b.beat || a.cue - b.cue || String(a.word).localeCompare(String(b.word)));
  const events = drafts.map(({ beat, durationBeats, ...e }): ScoreEvent => ({
    ...e,
    startBeat: beat,
    startFrame: Math.round(beat * 10),
    startSample: Math.round(beat * 20000),
    durationSamples: Math.round(durationBeats * 20000),
    frequency: 261.6255653005986 * 2 ** ((e.cents + e.detuneCents) / 1200),
  }));
  const totalBeats = cues[cues.length - 1].endBeat;
  return {
    schema: "ein-lyric-cell-score/1",
    title,
    credit: input.credit ?? "",
    rights: input.rights ?? { lyrics: "unstated", audio: "unstated" },
    fps: 27,
    sampleRate: 54000,
    frames: Math.round(totalBeats * 10),
    samples: Math.round(totalBeats * 20000),
    totalBeats,
    lyrics: cues.map((c) => ({ beat: c.startBeat, text: c.text })),
    themes,
    cells,
    events,
  };
}

export const phraseEnd = (score: Score, cue: number) => score.lyrics[cue + 1]?.beat ?? score.totalBeats;

export function phraseAt(score: Score, beat: number) {
  let cue = 0;
  for (let i = 0; i < score.lyrics.length; i++) if (score.lyrics[i].beat <= beat + 1e-6) cue = i;
  return cue;
}
