import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { cuesFromAudio, measure } from "../src/lib/audio-cues";
import { parseLyrics } from "../src/lib/lrc";
import { mintableName, toSoundWorldInput } from "../src/lib/recipe";
import { makeScaffold, sliceTheme } from "../src/lib/scaffold";
import { buildScore, groupWords } from "../src/lib/score";
import { renderScore } from "../src/lib/synth";

const read = (name: string) => readFileSync(new URL(`../public/melos/${name}`, import.meta.url), "utf8");
const json = (name: string) => JSON.parse(read(name));
const published = json("score.json");
const SEPOLIA = { chainId: 11155111, contract: "0xE059a4E65541DF3020D3d9b127Bcf96e6cA6C839" };
const rebuild = () =>
  buildScore({ title: published.title, credit: published.credit, rights: published.rights, cues: parseLyrics(read("lyrics.lrc")).cues });

describe("parity with Melos's published files", () => {
  it("rebuilds score.json from lyrics.lrc, all 16 cells and 55 events", () => {
    const score = rebuild();
    expect(score.cells).toHaveLength(16);
    expect(score.events).toHaveLength(55);
    expect(score).toEqual(published);
  });
  it("rebuilds scaffold.json", () => {
    const made = makeScaffold({ score: rebuild(), artist: { name: "Melos", place: "Delta/12461" }, source: { kind: "reference-render", uri: "Lyric-Cells.mp4" }, mint: SEPOLIA });
    expect(made).toEqual(json("scaffold.json"));
  });
  it("points each recipe at the prefixed file the builder saves", () => {
    const made = makeScaffold({ score: rebuild(), artist: { name: "Me", place: null }, source: { kind: "lyric-synthesis", uri: "x" }, mint: SEPOLIA, prefix: "rain-round." });
    expect(made.slices.map((s) => s.mint.recipe)).toEqual([1, 2, 3, 4].map((n) => `rain-round.slice-${n}.sound-theme.json`));
  });
  it("rebuilds sound-themes.json and every slice file", () => {
    const score = rebuild();
    expect(score.themes).toEqual(json("sound-themes.json"));
    for (let i = 0; i < 4; i++) expect(sliceTheme(score, i)).toEqual(json(`slice-${i + 1}.sound-theme.json`));
  });
});

describe("lyrics", () => {
  it("reads tags, offsets, repeated stamps and word stamps", () => {
    const got = parseLyrics("[ti:Song]\n[ar:Me]\n[offset:500]\n[00:10.50][00:02.50]One <00:03.00>two\n[00:05.00]Three\n[00:08.00]");
    expect(got.title).toBe("Song");
    expect(got.artist).toBe("Me");
    expect(got.cues.map((c) => c.text)).toEqual(["One two", "Three", "One two"]);
    expect(got.cues[0].startBeat).toBeCloseTo(5.4);
    expect(got.cues[1].endBeat).toBeCloseTo(20.25);
  });
  it("gives plain lines sixteen beats, or an equal share of known audio", () => {
    expect(parseLyrics("a\nb").cues.map((c) => c.endBeat)).toEqual([16, 32]);
    expect(parseLyrics("a\nb", 100).cues.map((c) => c.endBeat)).toEqual([135, 270]);
    expect(parseLyrics("a\nb", Infinity).cues.map((c) => c.endBeat)).toEqual([16, 32]);
  });
  it("keeps untimed lines after the timed ones, in order", () => {
    const span = (text: string, seconds?: number) => parseLyrics(text, seconds).cues.map((c) => [c.text, c.startBeat, c.endBeat]);
    expect(span("a\n[00:00.00]one\nb\n[00:10.00]two")).toEqual([["one", 0, 27], ["two", 27, 43], ["a", 43, 59], ["b", 59, 75]]);
    // With audio they share what is left of it, so none of them falls after the sound ends.
    expect(span("[00:00.00]one\n[00:10.00]two\nb", 30)).toEqual([["one", 0, 27], ["two", 27, 54], ["b", 54, 81]]);
    // An empty timed line ends the last one, and the rest starts there.
    expect(span("[00:00.00]one\n[00:10.00]\nb\nc", 30)).toEqual([["one", 0, 27], ["b", 27, 54], ["c", 54, 81]]);
  });
  it("shares a long line across four cells without losing a word", () => {
    const line = "I walk the long line home tonight alone again";
    expect(groupWords(line)).toHaveLength(4);
    expect(groupWords(line).join(" ")).toBe(line);
  });
  it("scores lyrics with no Latin vowels", () => {
    const score = buildScore({ title: "歌", cues: parseLyrics("言葉 は 窓\nкрк").cues });
    expect(score.themes[0].theme.layers[0].melody.length).toBeGreaterThan(0);
    expect(sliceTheme(score, 0).name).toBe("Lyric cell");
  });
});

describe("audio with no lyrics", () => {
  it("makes a sixteen-cell network from length alone, or from samples", () => {
    const tone = Float32Array.from({ length: 22050 * 4 }, (_, i) => Math.sin(i * i * 1e-6));
    expect(measure(tone, 16).degrees).toHaveLength(16);
    for (const cues of [cuesFromAudio(80), cuesFromAudio(80, tone), cuesFromAudio(Infinity)]) {
      const score = buildScore({ title: "t", cues });
      expect(score.cells).toHaveLength(16);
      expect(score.themes.every((t) => t.theme.layers[0].pulses >= 0 && t.theme.layers[0].pulses <= 12)).toBe(true);
    }
  });
});

describe("contract recipe", () => {
  it("keeps names inside what PlaneSoundNFT accepts", () => {
    expect(mintableName("Every Word a Window", "Every word a window")).toBe("Every Word a Window - Every word a window");
    const odd = mintableName('Café "Noir" <3', "it's \\ a very long line that runs on and on past the contract limit");
    expect(odd).toMatch(/^[\x20-\x7e]{1,64}$/);
    expect(odd).not.toMatch(/[<>"'\\]/);
  });
  it("encodes fixed-point fields as integers", () => {
    const input = toSoundWorldInput(sliceTheme(rebuild(), 0));
    expect(input).toMatchObject({ scale: 2, speedBps: 1000 });
    expect(input.layers[0]).toMatchObject({ voice: 0, gainBps: 650, panBps: -270, durationCentiBeats: 110, melody: [2, 2, 5, 1, 0, 4, 1] });
  });
});

describe("synthesis", () => {
  it("matches the published WAV's length and headroom", async () => {
    const pcm = await renderScore(rebuild());
    expect(pcm!.left.length).toBe(1280000);
    const peak = pcm!.left.reduce((m, x) => Math.max(m, Math.abs(x)), 0);
    expect(peak).toBeGreaterThan(0.3);
    expect(peak).toBeLessThan(0.72);
  });
});
