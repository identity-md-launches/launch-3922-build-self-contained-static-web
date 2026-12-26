import { MAX_SYNTH_SECONDS, renderScore } from "./synth";
import type { Score } from "./types";

export interface TransportState {
  playing: boolean;
  loading: boolean;
  loop: boolean;
  muted: boolean;
  /** False until the listener first plays or seeks: the stage then shows the finished network. */
  started: boolean;
  /** Seconds; 0 while unknown, Infinity for a live stream. */
  duration: number;
  error: string | null;
}

let context: AudioContext | null = null;
export function audioContext() {
  if (!context) {
    const session = (navigator as { audioSession?: { type: string } }).audioSession;
    if (session) session.type = "playback"; // iOS: play with the ring switch off, as a video would.
    context = new AudioContext();
  }
  return context;
}

let current: Transport | null = null;

/** A phrase's end beat is also the next phrase's first, so a phrase played alone stops this far inside. */
const INSIDE = 0.001;

export abstract class Transport {
  state: TransportState = { playing: false, loading: false, loop: true, muted: false, started: false, duration: 0, error: null };
  protected analyser: AnalyserNode | null = null;
  private samples: Uint8Array<ArrayBuffer> | null = null;
  private listeners = new Set<() => void>();

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => void this.listeners.delete(fn);
  };
  snapshot = () => this.state;
  protected set(next: Partial<TransportState>) {
    this.state = { ...this.state, ...next };
    this.listeners.forEach((fn) => fn());
  }
  protected claim() {
    if (current && current !== this) current.pause();
    current = this;
  }
  /** Loudness of what is sounding now, 0 to about 1.4. */
  level() {
    if (!this.analyser || !this.state.playing) return 0;
    this.samples ??= new Uint8Array(this.analyser.fftSize);
    this.analyser.getByteTimeDomainData(this.samples);
    let sum = 0;
    for (const x of this.samples) sum += ((x - 128) / 128) ** 2;
    return Math.min(1.4, Math.sqrt(sum / this.samples.length) * 4);
  }
  toggle = () => (this.state.playing ? this.pause() : void this.play());

  abstract get time(): number;
  abstract play(from?: number, until?: number): Promise<void>;
  abstract pause(): void;
  abstract seek(seconds: number): void;
  abstract setLoop(on: boolean): void;
  abstract setMuted(on: boolean): void;
  abstract dispose(): void;
}

/** Plays a score through WebAudio: rendered once in this tab, then started sample-accurately. */
export class SynthTransport extends Transport {
  private buffer: AudioBuffer | null = null;
  private node: AudioBufferSourceNode | null = null;
  private out: GainNode | null = null;
  private offset = 0;
  private startedAt = 0;
  private until: number | null = null;
  private ticket = 0;

  constructor(private score: Score) {
    super();
    this.state = { ...this.state, duration: Math.min((score.totalBeats * 10) / 27, MAX_SYNTH_SECONDS) };
  }

  get time() {
    if (!this.state.playing || !this.node) return this.offset;
    const ctx = audioContext();
    const heard = Math.max(0, ctx.currentTime - this.startedAt - (ctx.outputLatency || 0));
    const at = this.offset + heard;
    if (this.until !== null) return Math.min(at, this.until - INSIDE);
    return this.state.loop ? at % this.state.duration : Math.min(at, this.state.duration);
  }

  async play(from = this.time, until?: number) {
    this.claim();
    const ticket = ++this.ticket;
    const ctx = audioContext();
    void ctx.resume(); // Inside the click, before anything is awaited.
    this.stopNode();
    this.offset = from >= this.state.duration - 0.01 ? 0 : Math.max(0, from);
    this.until = until ?? null;
    if (!this.buffer) {
      this.set({ loading: true, started: true, error: null });
      const pcm = await renderScore(this.score, undefined, () => ticket !== this.ticket);
      if (!pcm || ticket !== this.ticket) return;
      this.buffer = ctx.createBuffer(2, pcm.left.length, pcm.rate);
      this.buffer.copyToChannel(pcm.left, 0);
      this.buffer.copyToChannel(pcm.right, 1);
    }
    await ctx.resume();
    if (ticket !== this.ticket) return;
    if (!this.out) {
      this.out = ctx.createGain();
      this.analyser = ctx.createAnalyser();
      this.analyser.fftSize = 512;
      this.out.connect(this.analyser);
      this.analyser.connect(ctx.destination);
    }
    this.out.gain.value = this.state.muted ? 0 : 1;
    const node = ctx.createBufferSource();
    node.buffer = this.buffer;
    node.loop = this.state.loop && this.until === null;
    node.connect(this.out);
    this.startedAt = ctx.currentTime + 0.02;
    if (this.until !== null) node.start(this.startedAt, this.offset, this.until - this.offset);
    else node.start(this.startedAt, this.offset);
    node.onended = () => {
      if (this.node !== node) return;
      const end = this.until;
      this.node = null;
      this.offset = end === null ? 0 : Math.max(0, end - INSIDE);
      this.until = null;
      this.set({ playing: false, started: end !== null });
    };
    this.node = node;
    this.set({ playing: true, loading: false, started: true });
  }

  private stopNode() {
    const node = this.node;
    this.node = null;
    if (node) {
      node.onended = null;
      node.stop();
      node.disconnect();
    }
  }
  pause() {
    this.ticket++;
    this.offset = this.time;
    this.stopNode();
    this.set({ playing: false, loading: false });
  }
  seek(seconds: number) {
    const at = Math.max(0, Math.min(seconds, this.state.duration - 0.001));
    if (this.state.playing || this.state.loading) void this.play(at);
    else {
      this.offset = at;
      this.set({ started: true });
    }
  }
  setLoop(on: boolean) {
    const at = this.time;
    this.set({ loop: on });
    if (this.state.playing && this.until === null) void this.play(at);
  }
  setMuted(on: boolean) {
    this.set({ muted: on });
    if (this.out) this.out.gain.value = on ? 0 : 1;
  }
  dispose() {
    this.pause();
    this.out?.disconnect();
    this.analyser?.disconnect();
    this.out = this.analyser = this.buffer = null;
  }
}

/** Plays the listener's own file or stream through an audio element. Nothing is uploaded. */
export class MediaTransport extends Transport {
  private el = new Audio();
  private until: number | null = null;
  private wired = false;
  /** Whether the browser may read the samples: always for a file, only with CORS for a stream. */
  readable = false;

  constructor(private url: string, private local: boolean) {
    super();
    this.el.preload = "metadata";
    this.el.loop = true;
    this.el.addEventListener("play", () => this.set({ playing: true, started: true, error: null }));
    this.el.addEventListener("pause", () => this.set({ playing: false }));
    this.el.addEventListener("ended", () => (this.until === null ? this.set({ playing: false, started: false }) : this.endPhrase()));
    this.el.addEventListener("durationchange", () => this.set({ duration: this.el.duration || 0 }));
    this.el.addEventListener("timeupdate", () => {
      if (this.until !== null && this.el.currentTime >= this.until) this.endPhrase();
    });
  }

  /** While one phrase plays the element must not loop, or the last phrase would run into the first. */
  private limit(until: number | null) {
    this.until = until;
    this.el.loop = this.state.loop && until === null;
  }
  private endPhrase() {
    this.el.currentTime = Math.max(0, this.until! - 0.05); // Back inside the phrase that was played.
    this.limit(null);
    this.el.pause();
  }

  private attempt(cors: boolean) {
    return new Promise<void>((resolve, reject) => {
      const done = (fn: () => void) => () => {
        clearTimeout(timer);
        this.el.removeEventListener("loadedmetadata", ok);
        this.el.removeEventListener("error", no);
        fn();
      };
      const ok = done(resolve);
      const no = done(() => reject(new Error("unplayable")));
      const timer = setTimeout(no, 15000);
      this.el.addEventListener("loadedmetadata", ok);
      this.el.addEventListener("error", no);
      if (cors) this.el.crossOrigin = "anonymous";
      else this.el.removeAttribute("crossorigin");
      this.el.src = this.url;
      this.el.load();
    });
  }

  async load() {
    if (this.local) {
      await this.attempt(false);
      this.readable = true;
    } else {
      // With CORS the cells can pulse with the sound. Without it the stream still plays, unmeasured.
      try {
        await this.attempt(true);
        this.readable = true;
      } catch {
        await this.attempt(false);
      }
    }
    this.set({ duration: this.el.duration || 0 });
  }

  get time() {
    return this.until === null ? this.el.currentTime : Math.min(this.el.currentTime, this.until - INSIDE);
  }
  async play(from?: number, until?: number) {
    this.claim();
    if (this.readable) {
      const ctx = audioContext();
      void ctx.resume();
      if (!this.wired) {
        this.analyser = ctx.createAnalyser();
        this.analyser.fftSize = 512;
        ctx.createMediaElementSource(this.el).connect(this.analyser);
        this.analyser.connect(ctx.destination);
        this.wired = true;
      }
    }
    this.limit(until ?? null);
    const at = from ?? (this.el.currentTime > this.el.duration - 0.1 ? 0 : undefined);
    if (at !== undefined) this.el.currentTime = at;
    try {
      await this.el.play();
    } catch (e) {
      if ((e as Error).name !== "AbortError") this.set({ playing: false, error: "This source stopped playing. Load it again or choose a local file." });
    }
  }
  pause() {
    this.limit(null);
    this.el.pause();
  }
  seek(seconds: number) {
    this.limit(null);
    this.el.currentTime = seconds;
    this.set({ started: true });
  }
  setLoop(on: boolean) {
    this.set({ loop: on });
    this.limit(this.until);
  }
  setMuted(on: boolean) {
    this.el.muted = on;
    this.set({ muted: on });
  }
  dispose() {
    this.pause();
    this.el.removeAttribute("src");
    this.el.load();
    if (this.local) URL.revokeObjectURL(this.url);
  }
}
