# Validation

Run on 2026-12-26 against the final export in `dist/`. This is the builder's own report, not an independent check.

## Commands and results

| Check | Result |
| --- | --- |
| `npm ci` in an empty folder | 86 packages, installed cleanly |
| `npm audit --omit=dev` | 0 vulnerabilities |
| `npm run typecheck` | Passed |
| `npm run build` | Passed; `dist/` is about 1 MB |
| `npm test` | 11 of 11 passed |
| Synthesis against the published `Lyric-Cells.wav` | 0 of 1,280,000 left-channel samples differ by more than 0.002 |
| Player interactions | 31 of 31 passed |
| Builder interactions | 21 of 21 passed |
| Wallet interactions | 25 of 25 passed |
| Phone interactions, emulated | 7 of 7 passed |
| Design probe `taste.mjs` | 15 of 16 passed |

`npm test` includes parity: from Melos's `lyrics.lrc` the scorer rebuilds the published `score.json`, `scaffold.json`, `sound-themes.json` and all four slice files exactly.

## How the browser checks ran

The build machine's sandbox does not let a process open a local port or run Chromium's normal multi-process mode. The export was loaded in headless Chromium 147 in single-process mode, with requests to a test address answered from `dist/` under a `/preview/` subpath. The probe ran unmodified through its `IMD_PLAYWRIGHT` hook with the same loader. The interaction scripts were temporary and are not in the repository.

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
| High | `src/styles.css:256` | At 320 wide the stage was wider than the page | Readout moves below the buttons; no overflow at 320 |
| Medium | `src/components/Stage.tsx:19` | Long words broke mid-word and spilled into other cells | Drawn smaller, then cut with an ellipsis; caption and button name keep the full text |
| Medium | `src/styles.css:115` | Long captions broke between word groups | Caption is one balanced line of text |
| Medium | `src/chain/MintPanel.tsx:36` | Three equal orange buttons competed in the mint section | Only minting is orange |
| Medium | `src/chain/errors.ts:30` | An unlisted contract refusal showed a raw signature | Plain message with a next step |
| Low | `src/lib/synth.ts:19` | Last two beats rang differently from the original | Envelope follows the shortened note |
| Low | `src/styles.css:266` | Text buttons were 32px high on touch screens | 44px on coarse pointers |

### Kept on purpose

The probe's one failure, `chrome`, counts 14 surfaces with both a border and a shadow. The brief requires 2px borders with hard offset shadows, so they stay.

## Limitations

- **Share image.** The default card address resolves only after `dist/` is pinned to IPFS with raw leaves. The method was tested with planes-sound.imd.site's own card, which the same gateway served by its content address; ipfs.io and dweb.link refused with rate limits. This site's card could not be fetched before publication. Building with `SITE_URL` avoids the gateway. No card validator from X or Bluesky was run.
- **Sepolia binder.** Taken from planes-sound.imd.site, not the brief.
- **PlaneLyricCellNFT.** No address or ABI is published, so attaching was tested with the Sepolia mock plane collection.
- **Rabby on phones.** No documented link was found, so there is no "Open in Rabby" row. Its extension connects through EIP-6963.
- **Not checked:** real wallets, Coinbase's sign-in window, physical phones, Safari, Firefox, screen readers, and sound by ear. The sandbox has no audio device and its audio clock ran at about 29% of real time, so playback timing was checked against that clock, not a wall clock.
- **Streams.** A host without CORS still plays, but its cells cannot pulse with the sound. Pages served over HTTPS cannot load `http://` audio.
- **Size limits.** Synthesized playback stops at 10 minutes. Files over 80 MB play but are not measured.
