import { beatOf, PHRASE_BEATS } from "./score";
import type { Cue } from "./types";

export interface ParsedLyrics {
  cues: Cue[];
  title?: string;
  artist?: string;
  timed: boolean;
}

const STAMP = /\[(\d{1,3}):(\d{1,2}(?:[.:]\d{1,3})?)\]/g;

/**
 * Reads LRC or plain lines. Timed lines keep their times. Plain lines get sixteen beats each, or an
 * equal share of the audio when its length is known. When both are present the plain lines follow the
 * last timed one, in order; with audio, those lines share what is left of it.
 */
export function parseLyrics(text: string, audioSeconds?: number): ParsedLyrics {
  const known = audioSeconds && Number.isFinite(audioSeconds) ? audioSeconds : undefined;
  const timed: { at: number; text: string }[] = [];
  const plain: string[] = [];
  const meta: Record<string, string> = {};

  for (const raw of text.split(/\r?\n/)) {
    const row = raw.trim();
    if (!row) continue;
    const tag = row.match(/^\[([a-z]+):(.*)\]$/i);
    if (tag) {
      meta[tag[1].toLowerCase()] = tag[2].trim();
      continue;
    }
    const stamps = [...row.matchAll(STAMP)];
    // Enhanced LRC marks single words with <mm:ss.xx>; the line time is what a phrase needs.
    const words = row.replace(STAMP, "").replace(/<\d+:\d+(?:\.\d+)?>/g, "").replace(/\s+/g, " ").trim();
    if (stamps.length) {
      for (const s of stamps) timed.push({ at: Number(s[1]) * 60 + Number(s[2].replace(":", ".")), text: words });
    } else if (words) plain.push(words);
  }

  const base = { title: meta.ti || undefined, artist: meta.ar || undefined };
  if (timed.length) {
    const shift = (Number(meta.offset) || 0) / 1000;
    const rows = timed.map((r) => ({ ...r, at: Math.max(0, r.at - shift) })).sort((a, b) => a.at - b.at);
    const cues: Cue[] = [];
    rows.forEach((row, i) => {
      if (!row.text) return; // An empty timed line only ends the one before it.
      const startBeat = beatOf(row.at);
      const next = rows.slice(i + 1).find((r) => r.at > row.at);
      let endBeat = next ? beatOf(next.at) : startBeat + PHRASE_BEATS;
      if (!next && known && beatOf(known) > startBeat) endBeat = beatOf(known);
      if (cues.length && cues[cues.length - 1].startBeat === startBeat) return;
      cues.push({ text: row.text, startBeat, endBeat });
    });
    if (plain.length) {
      const last = cues[cues.length - 1];
      const open = last && !rows.some((r) => beatOf(r.at) > last.startBeat); // Nothing times the end of the last line.
      let from = last?.endBeat ?? 0;
      let each = PHRASE_BEATS;
      if (known) {
        const start = open ? last.startBeat : from;
        const share = (beatOf(known) - start) / (plain.length + (open ? 1 : 0));
        if (share > 0) {
          each = share;
          if (open) from = last.endBeat = start + share;
        }
      }
      plain.forEach((t, i) => cues.push({ text: t, startBeat: from + i * each, endBeat: from + (i + 1) * each }));
    }
    return { ...base, cues, timed: true };
  }
  const each = known ? beatOf(known) / Math.max(1, plain.length) : PHRASE_BEATS;
  return { ...base, cues: plain.map((t, i) => ({ text: t, startBeat: i * each, endBeat: (i + 1) * each })), timed: false };
}
