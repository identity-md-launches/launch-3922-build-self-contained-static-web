import { phraseEnd, secondsOf } from "./score";
import { mintableName } from "./recipe";
import type { Score, SoundTheme } from "./types";

export interface ScaffoldSource {
  kind: "reference-render" | "lyric-synthesis" | "local-file" | "stream";
  uri: string;
}

export interface MintTarget {
  chainId: number;
  contract: string;
}

/** ein-output-scaffold/1, ported from the slice-scaffold.js that ships with the reference einvideo. */
export function makeScaffold(input: {
  score: Score;
  artist: { name: string; place: string | null };
  source: ScaffoldSource;
  mint: MintTarget;
  role?: string;
  /** Put before each recipe's file name, to match the names the theme files are saved under. */
  prefix?: string;
}) {
  const { score, artist, source, mint, prefix = "" } = input;
  return {
    schema: "ein-output-scaffold/1" as const,
    title: score.title,
    artist,
    source,
    slices: score.lyrics.map((line, i) => {
      const id = `slice-${i + 1}`;
      const start = line.beat;
      const end = phraseEnd(score, i);
      const startSeconds = secondsOf(start);
      const endSeconds = secondsOf(end);
      const cells = score.cells.filter((c) => c.cue === i).map((c) => c.id);
      const events = score.events.filter((e) => e.cue === i).map((_, n) => `${id}-event-${n + 1}`);
      return {
        id,
        index: i,
        semantic: {
          role: input.role ?? "lyric-cue",
          label: line.text,
          description: `${cells.length} cells · ${events.length} scored events · ${score.themes[i].theme.layers[0].voice}.`,
        },
        ein: {
          beatStart: start,
          beatEnd: end,
          hopStart: start / 6,
          hopEnd: end / 6,
          frameStart: Math.round(start * 10),
          frameEnd: Math.round(end * 10),
          sampleStart: Math.round(start * 20000),
          sampleEnd: Math.round(end * 20000),
        },
        source,
        mesh: { uri: source.uri, mediaFragment: `#t=${startSeconds.toFixed(3)},${endSeconds.toFixed(3)}` },
        cells,
        events,
        controls: [
          { action: "play", target: "media", startSeconds, endSeconds },
          { action: "inspect", target: id },
          { action: "share", hash: `#slice=${id}` },
        ],
        mint: {
          chain: `eip155:${mint.chainId}`,
          contract: mint.contract,
          compose: "https://planes-sound.imd.site/#compose",
          recipe: `${prefix}${id}.sound-theme.json`,
          name: mintableName(score.title, line.text),
          displayName: `${score.title} · ${line.text}`,
        },
      };
    }),
  };
}

/** The per-slice file: the same theme, under the plain name the contract accepts. */
export function sliceTheme(score: Score, cue: number): SoundTheme {
  return { ...score.themes[cue].theme, name: mintableName(score.title, score.lyrics[cue].text) };
}
