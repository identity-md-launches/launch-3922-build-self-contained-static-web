# Validation

Run on 2026-12-26 against the final export in `dist/`. This is the builder's own report, not an independent check.

## Commands and results

| Check | Result |
| --- | --- |
| `npm ci` in an empty folder | 86 packages, installed cleanly |
| `npm audit --omit=dev` | 0 vulnerabilities |
| `npm run typecheck` | Passed |
| `npm run build` | Passed; `dist/` is about 1 MB |
| `npm test` | 13 of 13 passed |
| Synthesis against the published `Lyric-Cells.wav` | 0 of 1,280,000 left-channel samples differ by more than 0.002 |
| Revision checks, below | All passed on the final export |
| Player interactions, first round | 31 of 31 passed |
| Builder interactions, first round | 21 of 21 passed |
| Wallet interactions, first round | 25 of 25 passed |
| Phone interactions, emulated, first round | 7 of 7 passed |
| Design probe `taste.mjs`, rerun on the final export | 15 of 16 passed |

`npm test` includes parity: from Melos's `lyrics.lrc` the scorer rebuilds the published `score.json`, `scaffold.json`, `sound-themes.json` and all four slice files exactly.

## Revision after independent review

Seven findings were reported. Each was reproduced on the previous export before anything changed, then checked again on the new one, in headless Chromium (normal multi-process mode) with a scripted test address. The "first round" rows above were not rerun as a whole; the last row of this table repeats the parts next to these changes.

| Finding | Before | After |
| --- | --- | --- |
| Controls pushed through the stage border on phones (`src/styles.css:257`) | At 375, 62px past the border while Preparing, page scrolled to 419 | 0px and no sideways scroll at every third width from 320 to 620, both stages, Preparing label and a 12:34 file, in DejaVu Sans and Roboto |
| A lyric line under the timed example was ignored (`src/lib/lrc.ts:54`) | 5 lines, 4 phrases | 5 phrases; untimed lines follow the timed ones, and share what is left of an audio file |
| "Browser wallet" listed with no wallet (`src/chain/Wallet.tsx:94`) | Raw library error | Row absent, plain instruction shown. An EIP-6963 wallet, a plain `window.ethereum` and one that arrives after load are still listed |
| One phrase ended on the next (`src/lib/transport.ts`) | Caption, row and Copy link moved to phrase 2 | All stay on the phrase played, for the synth and for a file |
| Earnings said "Reading" after a failed read (`src/chain/MintPanel.tsx:305`) | No failure, no retry | "Unable to read" with Read again. With a simulated node back, the amounts appear |
| Scaffold recipe names did not match saved files (`src/lib/scaffold.ts`) | `slice-1.sound-theme.json` | `rain-round.slice-1.sound-theme.json`, the same as the download |
| No emerald on arrival (`src/styles.css:153`) | 0 elements | The active phrase's button in both lists; white on it computes to 5.86 |
| Found while checking: the last phrase of an audio file never stopped, because the file looped past its end | Still playing after 9 s | Stops on its own phrase; whole-file looping still works |
| Nearby behavior | | 16 of 16: seek, arrow key, cell play, pause, slice link, loop on and off, replay, empty lyrics, example reset |

The breakpoint is 480px, not the 430px the review proposed: with a long readout the old layout still overflowed at 422px in Roboto and 452px in DejaVu Sans. WebKit could not run here, because its system libraries are missing, so the review's WebKit cases were not repeated.

## How the first-round browser checks ran

In the first round the build machine's sandbox did not let a process open a local port or run Chromium's normal multi-process mode. The export was loaded in headless Chromium 147 in single-process mode, with requests to a test address answered from `dist/` under a `/preview/` subpath. The probe ran unmodified through its `IMD_PLAYWRIGHT` hook with the same loader. The interaction scripts were temporary and are not in the repository.

- **Player:** play, pause, seek by slider and keys, cell clicks, arrow keys, phrase play, loop, mute, full screen, slice links, theme export, one player pausing the other. Caption clear of controls and no sideways scroll at 320, 360, 390, 600, 820, 1041 and 1440 wide, with very long lyrics below 1440.
- **Builder:** live typing, empty state and recovery, LRC tags, a generated WAV with and without lyrics, streams with and without CORS, a dead stream, bad addresses, every export, hand-off to the mint panel. The only outside requests before the mint panel were GETs to the chosen streams.
- **Wallet:** a mock EIP-6963 wallet. Contract calls went to the real Sepolia and Mainnet contracts through public nodes, as `eth_call` with overridden balances and ownership. Calldata, value and target were decoded and checked for mint on both networks, and for attach and both pulls on Sepolia. Receipts were simulated.
- **Phone:** iPhone user agent, touch, reduced motion.

**No real transaction was sent.** Rehearse one mint on Sepolia with a real wallet before spending on Mainnet.

## Better Interface review

| Domain | Status | Notes |
| --- | --- | --- |
| Accessibility | Checked | Keyboard paths, focus return from the sheet, names, live status, field errors, reduced motion |
| Layout | Checked | Seven widths. Right-to-left and native 200% zoom not verified |
| Writing | Checked | Labels against actions, every error against its fix |
| Typography | Checked | Five sizes, three families, two weights at both probe widths |
| Colors | Checked | Tokens computed; rendered text measured by the probe. Text over the stage canvas was not measured by the probe; its base pairs were computed |
| UI | Checked | Hover, pressed and disabled states by source; focus and active states seen in screenshots |

### Findings fixed

| Severity | Where | Finding | Fix |
| --- | --- | --- | --- |
| High | `src/components/Stage.tsx:167` | Position slider snapped to whole beats with a finer step, so arrow keys could not move it and some seeks were lost | One step is one beat; rechecked by keyboard |
| High | `src/styles.css:257` | At 320 wide the stage was wider than the page | Readout moves below the buttons; no overflow at 320 |
| Medium | `src/components/Stage.tsx:19` | Long words broke mid-word and spilled into other cells | Drawn smaller, then cut with an ellipsis; caption and button name keep the full text |
| Medium | `src/styles.css:115` | Long captions broke between word groups | Caption is one balanced line of text |
| Medium | `src/chain/MintPanel.tsx:36` | Three equal orange buttons competed in the mint section | Only minting is orange |
| Medium | `src/chain/errors.ts:30` | An unlisted contract refusal showed a raw signature | Plain message with a next step |
| Low | `src/lib/synth.ts:19` | Last two beats rang differently from the original | Envelope follows the shortened note |
| Low | `src/styles.css:267` | Text buttons were 32px high on touch screens | 44px on coarse pointers |

### Kept on purpose

The probe's one failure, `chrome`, counts 14 surfaces with both a border and a shadow. The brief requires 2px borders with hard offset shadows, so they stay.

## Limitations

- **Share image.** The default card address resolves only after `dist/` is pinned to IPFS with raw leaves. The method was tested with planes-sound.imd.site's own card, which the same gateway served by its content address; ipfs.io and dweb.link refused with rate limits. This site's card could not be fetched before publication. Building with `SITE_URL` avoids the gateway. No card validator from X or Bluesky was run.
- **Sepolia binder.** Taken from planes-sound.imd.site, not the brief.
- **PlaneLyricCellNFT.** No address or ABI is published, so attaching was tested with the Sepolia mock plane collection.
- **Rabby on phones.** No documented link was found, so there is no "Open in Rabby" row. Its extension connects through EIP-6963.
- **Not checked:** real wallets, Coinbase's sign-in window, physical phones, Safari, Firefox, screen readers, and sound by ear. The sandbox has no audio device and its audio clock ran at about 29% of real time, so first-round playback timing was checked against that clock, not a wall clock.
- **Streams.** A host without CORS still plays, but its cells cannot pulse with the sound. Pages served over HTTPS cannot load `http://` audio.
- **Size limits.** Synthesized playback stops at 10 minutes. Files over 80 MB play but are not measured.
