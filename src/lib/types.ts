export type VoiceName = "glass" | "bell" | "kalimba" | "marimba" | "musicbox" | "pad" | "knock";
export type ScaleName = "major" | "minor" | "pentatonic" | "whole" | "chromatic";
export type DirectionName = "forward" | "reverse" | "pingpong" | "orbit";

export interface ThemeLayer {
  id: string;
  name: string;
  voice: VoiceName;
  gain: number;
  pan: number;
  octave: number;
  detuneCents: number;
  pulses: number;
  rotation: number;
  melody: number[];
  direction: DirectionName;
  durationBeats: number;
  respond: boolean;
  muted: boolean;
}

/** ein-sound-theme/1 */
export interface SoundTheme {
  schema: "ein-sound-theme/1";
  name: string;
  clock: { schema: "ein-clock/1"; numerator: 10; denominator: 27; loopBeats: 12; speed: number };
  rootCents: number;
  scale: ScaleName;
  epoch: number;
  boardEnabled: boolean;
  layers: ThemeLayer[];
}

export interface Cell {
  id: string;
  cue: number;
  word: string;
  wordIndex: number;
  appearBeat: number;
  seed: number;
  letters: number;
  vowel: string;
  colour: number;
}

export interface ScoreEvent {
  cue: number;
  word: string | null;
  kind: "theme" | "word" | "bed";
  voice: VoiceName;
  cents: number;
  detuneCents: number;
  gain: number;
  pan: number;
  hand: boolean;
  startBeat: number;
  startFrame: number;
  startSample: number;
  durationSamples: number;
  frequency: number;
}

/** ein-lyric-cell-score/1: the shape of Melos's published score.json. */
export interface Score {
  schema: "ein-lyric-cell-score/1";
  title: string;
  credit: string;
  rights: { lyrics: string; audio: string; evidence?: string };
  fps: 27;
  sampleRate: 54000;
  frames: number;
  samples: number;
  totalBeats: number;
  lyrics: { beat: number; text: string }[];
  themes: { cue: number; beat: number; text: string; theme: SoundTheme }[];
  cells: Cell[];
  events: ScoreEvent[];
}

/** One phrase, before it is scored. Beats run at 27/10 per second. */
export interface Cue {
  text: string;
  startBeat: number;
  endBeat: number;
  /** Cell labels, when they are not simply the words of the text. */
  labels?: string[];
  /** Measured from audio when there are no lyrics to read. */
  measured?: { melody: number[]; pulses: number; colours: number[] };
}
