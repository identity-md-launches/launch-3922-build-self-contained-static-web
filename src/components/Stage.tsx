import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent } from "react";
import { drawStage, focusAt, layout } from "../lib/draw";
import { BEATS_PER_SECOND, PHRASES_PER_PAGE, secondsOf } from "../lib/score";
import type { Transport } from "../lib/transport";
import type { Score } from "../lib/types";
import { Icon } from "./icons";

const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const STRIP = 64;

/** Row and column of a cell in the 4 by 4 picture; phrases run clockwise, cells left to right. */
const gridOf = (slot: number, index: number) => ({
  row: (slot >= 2 ? 2 : 0) + (index >> 1),
  col: (slot === 1 || slot === 2 ? 2 : 0) + (index & 1),
});

/** A long word is drawn smaller, then cut with an ellipsis. The caption and the button's name keep it whole. */
function CellLabel({ text, room }: { text: string; room: number }) {
  const words = text.split(" ");
  const scale = Math.max(0.72, Math.min(1, room / (9 * Math.max(...words.map((w) => w.length)))));
  return <span style={{ width: room / scale, scale: String(scale) }}>{words.length > 3 ? `${words.slice(0, 3).join(" ")}…` : text}</span>;
}

export function Stage({ score, transport, onPhrase, name }: {
  score: Score;
  transport: Transport;
  name: string;
  onPhrase?: (cue: number) => void;
}) {
  const snap = useSyncExternalStore(transport.subscribe, transport.snapshot);
  const root = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [at, setAt] = useState({ beat: 0, cue: 0, page: 0, cell: null as string | null });
  const [full, setFull] = useState(false);
  const [roving, setRoving] = useState(0);

  const scoreSeconds = secondsOf(score.totalBeats);
  const total = Number.isFinite(snap.duration) ? Math.max(snap.duration, 0) || scoreSeconds : scoreSeconds;
  const totalBeats = Math.max(1, Math.round(total * BEATS_PER_SECOND));
  const complete = !snap.started;

  const paint = useCallback(() => {
    const beat = transport.time * BEATS_PER_SECOND;
    const focus = focusAt(score, beat);
    setAt((old) =>
      old.beat === Math.floor(beat) && old.cue === focus.cue && old.cell === focus.cell ? old : { ...focus, beat: Math.floor(beat) },
    );
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx || !size.w) return;
    const dpr = Math.min(3, devicePixelRatio || 1);
    if (el.width !== Math.round(size.w * dpr) || el.height !== Math.round(size.h * dpr)) {
      el.width = Math.round(size.w * dpr);
      el.height = Math.round(size.h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawStage(ctx, size.w, size.h, { score, beat, complete, level: transport.level(), still: reduced.matches });
  }, [score, transport, size, complete]);

  useEffect(() => {
    const el = field.current!;
    const watch = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  useEffect(() => {
    paint();
    if (!snap.playing) return;
    let raf = requestAnimationFrame(function tick() {
      paint();
      raf = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(raf);
  }, [paint, snap]);
  useEffect(() => onPhrase?.(at.cue), [at.cue, onPhrase]);
  useEffect(() => {
    const on = () => setFull(document.fullscreenElement === root.current);
    document.addEventListener("fullscreenchange", on);
    return () => document.removeEventListener("fullscreenchange", on);
  }, []);

  const place = layout(size.w, size.h);
  const cells = useMemo(() => {
    const first = at.page * PHRASES_PER_PAGE;
    return score.cells
      .filter((c) => c.cue >= first && c.cue < first + PHRASES_PER_PAGE && c.wordIndex < 4)
      .map((c) => ({ ...c, slot: c.cue - first, ...gridOf(c.cue - first, c.wordIndex) }));
  }, [score, at.page]);

  const move = (e: KeyboardEvent, i: number) => {
    const by = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[e.key];
    if (!by) return;
    e.preventDefault();
    let { row, col } = cells[i];
    for (let step = 0; step < 4; step++) {
      row = (row + by[0] + 4) % 4;
      col = (col + by[1] + 4) % 4;
      const next = cells.findIndex((c) => c.row === row && c.col === col);
      if (next >= 0) {
        setRoving(next);
        field.current!.querySelectorAll<HTMLElement>(".cell")[next]?.focus();
        return;
      }
    }
  };

  const line = score.lyrics[at.cue]?.text ?? "";
  const phraseCells = score.cells.filter((c) => c.cue === at.cue);
  const spelled = phraseCells.map((c) => c.word).join(" ") === line.trim().replace(/\s+/g, " ");
  const lit = Math.min(STRIP - 1, Math.floor((at.beat / totalBeats) * STRIP));
  const phraseFrom = (score.lyrics[at.cue]?.beat ?? 0) / totalBeats;
  const phraseTo = (score.lyrics[at.cue + 1]?.beat ?? score.totalBeats) / totalBeats;

  return (
    <div className="stage" ref={root} role="group" aria-label={`Lyric cell player: ${name}`}>
      <div className="field" ref={field} role="group" aria-label="Lyric cells. Use the arrow keys to move between cells.">
        <canvas ref={canvas} aria-hidden="true" />
        {size.w > 0 && cells.map((c, i) => {
          const p = place.cell(c.slot, c.wordIndex);
          const grown = complete || c.appearBeat <= at.beat || c.id === at.cell;
          return (
            <button
              key={c.id}
              type="button"
              className="cell"
              data-grown={grown || undefined}
              data-active={(!complete && c.id === at.cell) || undefined}
              aria-current={!complete && c.id === at.cell ? "true" : undefined}
              tabIndex={i === Math.min(roving, cells.length - 1) ? 0 : -1}
              onKeyDown={(e) => move(e, i)}
              onClick={() => { setRoving(i); void transport.play(secondsOf(c.appearBeat)); }}
              title={c.word}
              aria-label={`${c.word}, play phrase ${c.cue + 1} from here`}
              style={{ left: p.x, top: p.y, width: place.unit * 0.98, height: place.unit * 0.98 }}
            >
              <CellLabel text={c.word} room={place.unit * 0.96} />
            </button>
          );
        })}
      </div>

      <p className="caption" data-testid="caption">
        <span>
          {spelled
            ? phraseCells.map((c) => (
                <span key={c.id} data-active={(!complete && c.id === at.cell) || undefined} data-colour={c.colour}>{c.word} </span>
              ))
            : line}
        </span>
      </p>

      <div className="controls" data-testid="controls">
        <div className="seek">
          <div className="strip" aria-hidden="true">
            {Array.from({ length: STRIP }, (_, i) => (
              <i
                key={i}
                data-phrase={(i / STRIP >= phraseFrom - 1e-6 && i / STRIP < phraseTo - 1e-6) || undefined}
                data-lit={(!complete && i === lit) || undefined}
              />
            ))}
          </div>
          <input
            type="range"
            min={0}
            max={totalBeats - 1}
            step={1}
            value={Math.min(totalBeats - 1, at.beat)}
            onChange={(e) => transport.seek(secondsOf(Number(e.target.value)))}
            aria-label="Position"
            aria-valuetext={`Beat ${at.beat} of ${totalBeats}`}
          />
        </div>
        <div className="buttons">
          <button type="button" className="btn primary play" onClick={transport.toggle} aria-busy={snap.loading}>
            <Icon name={snap.playing || snap.loading ? "pause" : "play"} />
            {snap.loading ? "Preparing" : snap.playing ? "Pause" : "Play"}
          </button>
          <p className="readout">
            <b>Beat {String(at.beat).padStart(2, "0")}</b> / {totalBeats}
            <span>{clock(at.beat / BEATS_PER_SECOND)} / {clock(total)}</span>
          </p>
          <button type="button" className="tool" aria-pressed={snap.loop} aria-label="Loop" title="Loop" onClick={() => transport.setLoop(!snap.loop)}>
            <Icon name="loop" />
          </button>
          <button type="button" className="tool" aria-pressed={snap.muted} aria-label="Mute" title="Mute" onClick={() => transport.setMuted(!snap.muted)}>
            <Icon name={snap.muted ? "muted" : "sound"} />
          </button>
          {document.fullscreenEnabled && (
            <button
              type="button"
              className="tool"
              aria-label={full ? "Leave full screen" : "Full screen"}
              title={full ? "Leave full screen" : "Full screen"}
              onClick={() => void (full ? document.exitFullscreen() : root.current!.requestFullscreen().catch(() => {}))}
            >
              <Icon name={full ? "shrink" : "expand"} />
            </button>
          )}
        </div>
        {snap.error && <p className="stage-error" role="alert">{snap.error}</p>}
      </div>
    </div>
  );
}
