import { useDeferredValue, useEffect, useId, useMemo, useRef, useState } from "react";
import { cuesFromAudio, readSamples } from "../lib/audio-cues";
import { downloadJson, slug } from "../lib/download";
import { parseLyrics } from "../lib/lrc";
import { makeScaffold, type MintTarget, type ScaffoldSource } from "../lib/scaffold";
import { buildScore } from "../lib/score";
import { MediaTransport, SynthTransport } from "../lib/transport";
import type { Score } from "../lib/types";
import { Icon } from "./icons";
import { PhraseList } from "./PhraseList";
import { Stage } from "./Stage";

const EXAMPLE = `Rain writes on glass
Glass remembers the light
Light learns our names
Names return as rain`;

type SourceKind = "lyrics" | "file" | "url";
const SOURCES: { id: SourceKind; label: string }[] = [
  { id: "lyrics", label: "Lyrics" },
  { id: "file", label: "Audio file" },
  { id: "url", label: "Stream URL" },
];

interface Media {
  transport: MediaTransport;
  source: ScaffoldSource;
  name: string;
  seconds: number;
  samples?: Float32Array;
}

export function Builder({ mint, onScore, onMint }: {
  mint: MintTarget;
  onScore: (score: Score | null) => void;
  onMint: (cue: number) => void;
}) {
  const id = useId();
  const [title, setTitle] = useState("Rain Round");
  const [artist, setArtist] = useState("");
  const [lyrics, setLyrics] = useState(EXAMPLE);
  const [kind, setKind] = useState<SourceKind>("lyrics");
  const [url, setUrl] = useState("");
  const [media, setMedia] = useState<Media | null>(null);
  const [status, setStatus] = useState<{ text: string; bad?: boolean }>({ text: "" });
  const [busy, setBusy] = useState(false);
  const [active, setActive] = useState(0);
  const [reading, setReading] = useState(false);
  const ticket = useRef(0);
  const calm = useDeferredValue(lyrics);

  const drop = () => {
    ticket.current++;
    setBusy(false);
    media?.transport.dispose();
    setMedia(null);
  };
  const choose = (next: SourceKind) => {
    if (next === kind) return;
    drop();
    setKind(next);
    setStatus({ text: "" });
  };

  const attach = async (transport: MediaTransport, source: ScaffoldSource, name: string, file?: File) => {
    drop();
    const mine = ticket.current;
    setBusy(true);
    setStatus({ text: file ? "Reading the file in this tab." : "Connecting to the stream." });
    try {
      await transport.load();
      const samples = file ? ((await readSamples(file)) ?? undefined) : undefined;
      if (mine !== ticket.current) return transport.dispose();
      const seconds = transport.state.duration;
      // Lyrics left at the example do not belong to this audio.
      if (lyrics === EXAMPLE) setLyrics("");
      if (title === "Rain Round") setTitle(name.replace(/\.[a-z0-9]{2,4}$/i, "").slice(0, 60) || "My lyric cells");
      setMedia({ transport, source, name, seconds, samples });
      setStatus({
        text: file
          ? `${name} is ready. It stays on this device.${samples ? "" : " It could not be measured, so its cells follow time alone."}`
          : transport.readable
            ? "Stream ready. It plays straight from its host to you."
            : "Stream ready. Its host blocks measurement, so the cells follow time alone.",
      });
    } catch {
      transport.dispose();
      if (mine !== ticket.current) return;
      setStatus({
        bad: true,
        text: file
          ? "This browser cannot play that file. Try MP3, M4A, WAV or OGG."
          : "Unable to play that address. Use a direct link to an audio file or stream that anyone can open.",
      });
    }
    setBusy(false);
  };
  const loadUrl = () => {
    let href: URL;
    try {
      href = new URL(url.trim());
      if (!/^https?:$/.test(href.protocol)) throw new Error();
    } catch {
      setStatus({ bad: true, text: "Enter a full address that starts with https://" });
      document.getElementById(`${id}-url`)?.focus();
      return;
    }
    if (location.protocol === "https:" && href.protocol === "http:") {
      setStatus({ bad: true, text: "Use an https:// address. Browsers block http:// audio on this page." });
      return;
    }
    const name = decodeURIComponent(href.pathname.split("/").pop() || href.hostname);
    void attach(new MediaTransport(href.href, false), { kind: "stream", uri: href.href }, name);
  };

  const made = useMemo(() => {
    const parsed = parseLyrics(calm, media?.seconds);
    const measured = !parsed.cues.length && !!media;
    const cues = measured ? cuesFromAudio(media.seconds, media.samples) : parsed.cues;
    if (!cues.length) return null;
    const by = artist.trim() || parsed.artist || "";
    const score = buildScore({ title: title.trim() || parsed.title || "Untitled round", credit: by, cues });
    return { score, measured, by };
  }, [calm, media, title, artist]);

  const synth = useMemo(() => (made && !media ? new SynthTransport(made.score) : null), [made, media]);
  useEffect(() => () => synth?.dispose(), [synth]);
  const last = useRef(media);
  useEffect(() => void (last.current = media), [media]);
  useEffect(() => () => last.current?.transport.dispose(), []);
  useEffect(() => onScore(made?.score ?? null), [made, onScore]);

  const name = slug(made?.score.title ?? "");
  const scaffold = useMemo(
    () =>
      made &&
      makeScaffold({
        score: made.score,
        artist: { name: made.by || "User", place: null },
        source: media?.source ?? { kind: "lyric-synthesis", uri: `${name}.score.json` },
        mint,
        role: made.measured ? "audio-section" : undefined,
        prefix: `${name}.`,
      }),
    [made, media, mint, name],
  );
  const transport = media?.transport ?? synth;

  return (
    <section id="build" aria-labelledby="build-title">
      <div className="section-head">
        <h2 id="build-title">Build your own cells</h2>
        <p>Start from lyrics, an audio file or a stream. Everything runs in this tab and nothing is uploaded.</p>
      </div>
      <div className="build-grid">
        <div className="panel">
          <fieldset className="segments">
            <legend>Sound from</legend>
            {SOURCES.map((s) => (
              <label key={s.id}>
                <input type="radio" name="source" checked={kind === s.id} onChange={() => choose(s.id)} />
                <span>{s.label}</span>
              </label>
            ))}
          </fieldset>

          {kind === "file" && (
            <div className="fieldset">
              <label htmlFor={`${id}-file`}>Audio file</label>
              <input
                id={`${id}-file`}
                type="file"
                accept="audio/*,video/mp4,video/webm"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void attach(new MediaTransport(URL.createObjectURL(file), true), { kind: "local-file", uri: `local-file:${encodeURIComponent(file.name)}` }, file.name, file);
                }}
              />
            </div>
          )}
          {kind === "url" && (
            <form className="fieldset" onSubmit={(e) => { e.preventDefault(); loadUrl(); }} noValidate>
              <label htmlFor={`${id}-url`}>Direct audio address</label>
              <div className="joined">
                <input
                  id={`${id}-url`}
                  type="url"
                  inputMode="url"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="https://example.org/song.ogg"
                  aria-invalid={status.bad || undefined}
                  aria-describedby={`${id}-status`}
                />
                <button type="submit" className="btn" disabled={busy}>Load</button>
              </div>
            </form>
          )}
          <p id={`${id}-status`} className="tx" data-step={status.bad ? "error" : busy ? "pending" : media ? "done" : "idle"} role="status">{status.text}</p>

          <div className="pair">
            <div className="fieldset">
              <label htmlFor={`${id}-title`}>Title</label>
              <input id={`${id}-title`} value={title} maxLength={60} onChange={(e) => setTitle(e.target.value)} />
            </div>
            <div className="fieldset">
              <label htmlFor={`${id}-artist`}>Artist (optional)</label>
              <input id={`${id}-artist`} value={artist} maxLength={60} onChange={(e) => setArtist(e.target.value)} />
            </div>
          </div>
          <div className="fieldset">
            <div className="label-row">
              <label htmlFor={`${id}-lyrics`}>{kind === "lyrics" ? "Lyrics" : "Lyrics (optional)"}</label>
              <label className="link file-link">
                Open LRC file
                <input
                  type="file"
                  accept=".lrc,.txt,text/plain"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    void file?.text().then((text) => {
                      setLyrics(text);
                      const found = parseLyrics(text);
                      if (found.title) setTitle(found.title.slice(0, 60));
                      if (found.artist) setArtist(found.artist.slice(0, 60));
                    });
                    e.target.value = "";
                  }}
                />
              </label>
            </div>
            <textarea id={`${id}-lyrics`} rows={7} value={lyrics} onChange={(e) => setLyrics(e.target.value)} aria-describedby={`${id}-hint`} spellCheck={false} />
            <p className="hint" id={`${id}-hint`}>
              {kind === "lyrics" ? "LRC times are kept. Lines without times follow, 16 beats each." : "LRC times are kept. Lines without times share the rest of the audio equally. Leave this empty to make cells from the sound."}
            </p>
          </div>
        </div>

        {made && transport && scaffold ? (
          <div className="built">
            <Stage key={media ? "media" : "synth"} score={made.score} transport={transport} name={made.score.title} onPhrase={setActive} />
            <div className="exports">
              <button type="button" className="btn primary" onClick={() => downloadJson(`${name}.scaffold.json`, scaffold)}><Icon name="down" />Save scaffold</button>
              <button type="button" className="btn" onClick={() => downloadJson(`${name}.sound-themes.json`, made.score.themes)}><Icon name="down" />Save all themes</button>
              <button type="button" className="btn" onClick={() => downloadJson(`${name}.score.json`, made.score)}><Icon name="down" />Save score</button>
            </div>
            <PhraseList score={made.score} transport={transport} active={active} onMint={onMint} filePrefix={`${name}.`} />
            <details className="json" onToggle={(e) => setReading(e.currentTarget.open)}>
              <summary>Read the scaffold JSON</summary>
              {reading && <pre tabIndex={0} role="region" aria-label="Scaffold JSON"><code>{JSON.stringify(scaffold, null, 2)}</code></pre>}
            </details>
          </div>
        ) : (
          <div className="empty">
            <p><b>No cells yet</b></p>
            <p>Each line of lyrics becomes a phrase of up to four cells. Write one, or start from the example.</p>
            <button type="button" className="btn" onClick={() => { choose("lyrics"); setLyrics(EXAMPLE); }}>Use the example lyrics</button>
          </div>
        )}
      </div>
    </section>
  );
}
