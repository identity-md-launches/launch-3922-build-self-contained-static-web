import { downloadJson } from "../lib/download";
import { sliceTheme } from "../lib/scaffold";
import { phraseEnd, secondsOf } from "../lib/score";
import type { Transport } from "../lib/transport";
import type { Score } from "../lib/types";
import { Icon } from "./icons";

const tidy = (n: number) => (Number.isInteger(n) ? n : n.toFixed(1));

/** One row a phrase: hear it, save its ein-sound-theme/1 file, or take it to the mint panel. */
export function PhraseList({ score, transport, active, onMint, filePrefix = "" }: {
  score: Score;
  transport: Transport;
  active: number;
  onMint: (cue: number) => void;
  filePrefix?: string;
}) {
  return (
    <ol className="phrases">
      {score.lyrics.map((line, i) => {
        const end = phraseEnd(score, i);
        const voice = score.themes[i].theme.layers[0].voice;
        return (
          <li key={i} id={filePrefix ? undefined : `slice-${i + 1}`} data-active={i === active || undefined}>
            <button
              type="button"
              className="tool light"
              aria-label={`Play phrase ${i + 1}: ${line.text}`}
              onClick={() => void transport.play(secondsOf(line.beat), secondsOf(end))}
            >
              <Icon name="play" />
            </button>
            <div>
              <p className="phrase-text">{line.text}</p>
              <p className="meta">{voice}, beats {tidy(line.beat)} to {tidy(end)}</p>
            </div>
            <div className="phrase-actions">
              <button
                type="button"
                className="link"
                aria-label={`Save theme for phrase ${i + 1}`}
                onClick={() => downloadJson(`${filePrefix}slice-${i + 1}.sound-theme.json`, sliceTheme(score, i))}
              >
                Save theme
              </button>
              <button type="button" className="link" aria-label={`Mint phrase ${i + 1}`} onClick={() => onMint(i)}>Mint</button>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
