import { CELLS_PER_PHRASE, phraseAt, PHRASES_PER_PAGE } from "./score";
import type { Score } from "./types";

export const CELL_COLOURS = ["#e4c246", "#63d9ef", "#ff7c75", "#77d99a", "#b9a3ff"];
/** Phrase positions run clockwise from the top left, as in the einvideo. */
const CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
const PLACES = [[-1, -1], [1, -1], [-1, 1], [1, 1]];

export function layout(w: number, h: number) {
  const unit = Math.min(w, h) / 4.4;
  const reach = Math.max(unit * 1.06, Math.min(w * 0.235, unit * 1.9));
  const rise = unit * 1.06;
  const phrase = (slot: number) => ({ x: w / 2 + CORNERS[slot][0] * reach, y: h / 2 + CORNERS[slot][1] * rise });
  const cell = (slot: number, index: number) => {
    const c = phrase(slot);
    return { x: c.x + PLACES[index][0] * unit * 0.5, y: c.y + PLACES[index][1] * unit * 0.5 };
  };
  return { unit, phrase, cell };
}

export interface Frame {
  score: Score;
  beat: number;
  /** Everything grown: the resting view, before the first play. */
  complete: boolean;
  level: number;
  still: boolean;
}

/** What is lit at this beat: the page of four phrases, the phrase, and the cell that arrived last. */
export function focusAt(score: Score, beat: number) {
  const cue = phraseAt(score, beat);
  const cells = score.cells.filter((c) => c.cue === cue && c.appearBeat <= beat + 1e-6);
  return { cue, page: Math.floor(cue / PHRASES_PER_PAGE), cell: cells[cells.length - 1]?.id ?? null };
}

function membrane(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, seed: number, turn: number) {
  ctx.beginPath();
  for (let k = 0; k < 9; k++) {
    const a = turn + (k * Math.PI * 2) / 9;
    const rr = r * (1 + 0.11 * Math.sin(seed * 0.013 + k * 2.17));
    ctx.lineTo(x + rr * Math.cos(a), y + rr * Math.sin(a));
  }
  ctx.closePath();
}

export function drawStage(ctx: CanvasRenderingContext2D, w: number, h: number, frame: Frame) {
  const { score, beat, complete, still } = frame;
  const level = still ? 0 : frame.level;
  const { unit, phrase, cell } = layout(w, h);
  const focus = focusAt(score, beat);
  ctx.clearRect(0, 0, w, h);

  ctx.strokeStyle = "#171d27";
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = (w / 2) % 48; x < w; x += 48) { ctx.moveTo(x, 0); ctx.lineTo(x, h); }
  for (let y = (h / 2) % 48; y < h; y += 48) { ctx.moveTo(0, y); ctx.lineTo(w, y); }
  ctx.stroke();

  const first = focus.page * PHRASES_PER_PAGE;
  const slots = [0, 1, 2, 3].filter((s) => first + s < score.lyrics.length);
  const closed = slots.length === 4 && (complete || focus.cue === first + 3);
  if (closed) {
    ctx.strokeStyle = "#3a4657";
    ctx.beginPath();
    slots.forEach((s) => ctx.lineTo(phrase(s).x, phrase(s).y));
    ctx.closePath();
    ctx.stroke();
  }

  for (const slot of slots) {
    const cue = first + slot;
    const centre = phrase(slot);
    const colour = CELL_COLOURS[slot];
    const all = score.cells.filter((c) => c.cue === cue).slice(0, CELLS_PER_PHRASE);
    const grown = all.filter((c) => complete || c.appearBeat <= beat + 1e-6);

    if (cue === focus.cue && !complete) {
      ctx.save();
      ctx.shadowColor = colour;
      ctx.shadowBlur = 16 + level * 14;
      ctx.strokeStyle = colour;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(centre.x, centre.y, unit * (1.08 + level * 0.04), unit * (1.04 + level * 0.04), 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    if (grown.length > 1) {
      ctx.strokeStyle = "#566173";
      ctx.lineWidth = 2;
      ctx.beginPath();
      grown.forEach((c) => { const p = cell(slot, c.wordIndex); ctx.lineTo(p.x, p.y); });
      ctx.closePath();
      ctx.stroke();
    }

    for (const c of all) {
      const p = cell(slot, c.wordIndex);
      const own = CELL_COLOURS[c.colour];
      const size = unit * (0.33 + 0.014 * Math.min(8, c.letters));
      if (!grown.includes(c)) {
        ctx.save();
        ctx.setLineDash([3, 5]);
        ctx.strokeStyle = "#465064";
        ctx.lineWidth = 1;
        membrane(ctx, p.x, p.y, size * 0.8, c.seed, c.seed * 0.001);
        ctx.stroke();
        ctx.restore();
        continue;
      }
      const age = complete ? 9 : beat - c.appearBeat;
      const growth = still ? 1 : Math.min(1, 0.25 + age / 0.7);
      const active = !complete && c.id === focus.cell;
      const pulse = 1 + (age < 1.5 ? 0.1 : 0.045) * level;
      ctx.save();
      membrane(ctx, p.x, p.y, size * growth * pulse, c.seed, c.seed * 0.001 + (still ? 0 : beat * 0.008));
      ctx.shadowColor = own;
      ctx.shadowBlur = active ? 26 + level * 16 : 9;
      ctx.fillStyle = active ? "#26384a" : "#192330";
      ctx.fill();
      ctx.strokeStyle = own;
      ctx.lineWidth = active ? 3.5 : 1.5;
      ctx.stroke();
      ctx.restore();
      ctx.fillStyle = own;
      ctx.beginPath();
      ctx.arc(p.x, p.y - size * 0.42, active ? 4.5 : 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
