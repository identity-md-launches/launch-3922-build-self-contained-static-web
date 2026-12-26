import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MintPanel, type MintChoice } from "./chain/MintPanel";
import { NETWORKS } from "./chain/config";
import { ConnectControl, useWallet } from "./chain/Wallet";
import { Builder } from "./components/Builder";
import { Icon } from "./components/icons";
import { PhraseList } from "./components/PhraseList";
import { Stage } from "./components/Stage";
import published from "./data/melos-score.json";
import { secondsOf } from "./lib/score";
import { SynthTransport } from "./lib/transport";
import type { Score } from "./lib/types";

const melos = published as unknown as Score;
const round = new SynthTransport(melos);

export function App() {
  const { network } = useWallet();
  const [active, setActive] = useState(0);
  const [built, setBuilt] = useState<Score | null>(null);
  const [choice, setChoice] = useState<MintChoice>({ from: "melos", cue: 0 });
  const [live, setLive] = useState(false);
  const [copied, setCopied] = useState("");
  const mintArea = useRef<HTMLDivElement>(null);
  const mintHeading = useRef<HTMLHeadingElement>(null);
  const target = useMemo(() => ({ chainId: network, contract: NETWORKS[network].nft }), [network]);

  useEffect(() => {
    const seen = new IntersectionObserver(([e]) => e.isIntersecting && setLive(true), { rootMargin: "200px" });
    seen.observe(mintArea.current!);
    return () => seen.disconnect();
  }, []);
  // The scaffold's own share hash, #slice=slice-3, opens the page on that phrase.
  useEffect(() => {
    const open = () => {
      const n = Number(location.hash.match(/^#slice=slice-(\d+)$/)?.[1]);
      const line = melos.lyrics[n - 1];
      if (line) round.seek(secondsOf(line.beat));
    };
    open();
    addEventListener("hashchange", open);
    return () => removeEventListener("hashchange", open);
  }, []);

  const mintFrom = useCallback((from: MintChoice["from"], cue: number) => {
    setChoice({ from, cue });
    mintHeading.current?.focus({ preventScroll: true });
    mintArea.current?.scrollIntoView({ block: "start" });
  }, []);
  const mintBuilt = useCallback((cue: number) => mintFrom("build", cue), [mintFrom]);

  const copyLink = async () => {
    const link = `${location.origin}${location.pathname}#slice=slice-${active + 1}`;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(`Link to phrase ${active + 1} copied.`);
    } catch {
      setCopied(link);
    }
  };

  return (
    <>
      <a className="skip" href="#play">Skip to the player</a>
      <header className="bar">
        <div className="bar-in">
          <a className="brand" href="#play">
            <svg viewBox="0 0 32 32" width="32" height="32" aria-hidden="true"><path d="M16 3l8 3 5 7-1 9-6 6-9 1-7-5-3-8 4-9z" fill="#0f1218" stroke="#c84b24" strokeWidth="2.500" /><circle cx="16" cy="16" r="4" fill="#e4c246" /></svg>
            Lyric Cells
          </a>
          <nav aria-label="Sections">
            <a href="#play">Play</a>
            <a href="#build">Build</a>
            <a href="#mint">Mint</a>
          </nav>
          <ConnectControl />
        </div>
      </header>
      <main>
        <section id="play" aria-labelledby="play-title">
          <div className="intro">
            <h1 id="play-title">Every word grows a cell</h1>
            <p>Play Melos’s 64-beat round, build one from your own song, then mint a phrase as a Sound World.</p>
          </div>
          <div className="player">
            <Stage score={melos} transport={round} name="Every Word a Window, by Melos" onPhrase={setActive} />
            <aside className="panel side" aria-labelledby="round-title">
              <h2 id="round-title">Every Word a Window</h2>
              <p>An original round by Melos: four phrases, sixteen words, no recorded voice. Select a cell to play from its word.</p>
              <PhraseList score={melos} transport={round} active={active} onMint={(cue) => mintFrom("melos", cue)} />
              <div className="row files">
                <a href="./melos/scaffold.json" download="scaffold.json"><Icon name="down" />Scaffold</a>
                <a href="./melos/score.json" download="score.json"><Icon name="down" />Score</a>
                <a href="./melos/sound-themes.json" download="sound-themes.json"><Icon name="down" />Themes</a>
                <button type="button" className="link" onClick={() => void copyLink()}><Icon name="link" />Copy link</button>
              </div>
              <p className="hint" role="status">{copied}</p>
            </aside>
          </div>
        </section>

        <Builder mint={target} onScore={setBuilt} onMint={mintBuilt} />
        <div ref={mintArea} className="anchor">
          <MintPanel melos={melos} built={built} choice={choice} onChoose={setChoice} live={live} heading={mintHeading} />
        </div>

        <section id="how" aria-labelledby="how-title">
          <div className="section-head"><h2 id="how-title">The Mathematics of a cell</h2></div>
          <dl className="how">
            <div><dt>One clock</dt><dd>A beat lasts 10/27 of a second. That is exactly 10 video frames at 27 a second, or 20,000 sound samples at 54,000 a second.</dd></div>
            <div><dt>Vowels choose notes</dt><dd>A, O, E, U, I and Y count as 0 to 5 on a five-note scale. A line’s vowels, in order, are its melody.</dd></div>
            <div><dt>Consonants choose rhythm</dt><dd>A line’s consonants, with A counted among them, decide how many of its twelve looping beats sound. Three to nine pulses are spread as evenly as they can be.</dd></div>
            <div><dt>Letters choose shape</dt><dd>Each cell has nine corners. The word’s own letters bend them, so the same word always grows the same cell.</dd></div>
          </dl>
        </section>
      </main>
      <footer>
        <p>Round, lyrics and score by Melos. The einvideo, its source kit and more Mathematics live on the public shelf.</p>
        <p className="row">
          <a href="https://pds.ein.place/drop/explore/einvideos/lyric-cells/">Watch the einvideo</a>
          <a href="https://planes-sound.imd.site/">Compose on Plane Sound</a>
          <a href="https://pds.ein.place/">Visit the EIN shelf</a>
        </p>
        <p>No account, no cookies, no trackers. The page calls a public Ethereum node only once you reach the mint panel or connect a wallet.</p>
      </footer>
    </>
  );
}
