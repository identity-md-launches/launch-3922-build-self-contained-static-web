import type { Hex } from "viem";
import type { SoundTheme } from "./types";

const VOICES = ["glass", "bell", "kalimba", "marimba", "musicbox", "pad", "knock"];
const SCALES = ["major", "minor", "pentatonic", "whole", "chromatic"];
const DIRECTIONS = ["forward", "reverse", "pingpong", "orbit"];
const ZERO_HASH: Hex = `0x${"0".repeat(64)}`;

/** PlaneSoundNFT stores 1 to 64 printable ASCII characters and rejects < > " ' and \. */
export function mintableName(title: string, line: string) {
  const plain = (s: string) =>
    s.normalize("NFKD").replace(/[‐-―·]/g, "-").replace(/[^\x20-\x7e]/g, "").replace(/[<>"'\\]/g, "").replace(/\s+/g, " ").trim();
  const name = [plain(title), plain(line)].filter(Boolean).join(" - ");
  return name.slice(0, 64).trim() || "Lyric cell";
}

/** ein-sound-theme/1 as the fixed-point struct PlaneSoundNFT.mintSoundWorld takes. */
export function toSoundWorldInput(theme: SoundTheme) {
  return {
    name: theme.name,
    scale: SCALES.indexOf(theme.scale),
    rootCents: theme.rootCents,
    speedBps: Math.round(theme.clock.speed * 1000),
    boardEnabled: theme.boardEnabled,
    epoch: theme.epoch,
    bundleHash: ZERO_HASH,
    bundleCid: "",
    layers: theme.layers.map((l) => ({
      voice: VOICES.indexOf(l.voice),
      gainBps: Math.round(l.gain * 10000),
      panBps: Math.round(l.pan * 1000),
      octave: l.octave,
      detuneCents: l.detuneCents,
      pulses: l.pulses,
      rotation: l.rotation,
      direction: DIRECTIONS.indexOf(l.direction),
      durationCentiBeats: Math.round(l.durationBeats * 100),
      respond: l.respond,
      muted: l.muted,
      melody: l.melody,
    })),
  };
}

export type SoundWorldInput = ReturnType<typeof toSoundWorldInput>;
