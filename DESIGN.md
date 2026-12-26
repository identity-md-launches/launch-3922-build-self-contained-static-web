# Design

## Overview

Lyric Cells Studio is for listeners first, makers second, collectors third, and the page runs in that order: Play, Build, Mint, then the Mathematics. It follows the archival look of pds.ein.place: cream paper, black 2px rules, hard offset shadows, serif headings. Against that, one dark stage holds everything that glows. Light surfaces are for reading and deciding; the dark stage is only for sound.

All tokens and styles are in `src/styles.css`. The stage picture is drawn in `src/lib/draw.ts`.

## Colors

| Token | Value | Job |
| --- | --- | --- |
| `--cream` | `#eceadf` | Page; hover and disabled fill |
| `--paper` | `#f7f5ee` | Header, footer, JSON summary |
| `--card` | `#fffdf7` | Panels, buttons, wallet sheet |
| `--ink` | `#141414` | Text, borders, shadows, selected segment |
| `--ink-2` | `#3a3935` | Supporting paragraphs |
| `--muted` | `#5f5c54` | Labels, hints, placeholders, disabled text |
| `--orange` | `#c84b24` | The main action of a section; the current beat |
| `--orange-deep` | `#a93c1a` | Main action on hover; focus ring on light surfaces |
| `--emerald` | `#0b7350` | Confirmed, or the phrase now active: connected address, finished transaction, loaded source, the active row's play button |
| `--danger` | `#a3210f` | Errors and invalid fields |
| `--stage`, `--stage-band`, `--stage-line` | `#0f1218`, `#121720`, `#3a4657` | Stage picture, caption and control bands, hairlines |
| `--stage-text`, `--stage-muted` | `#f0eadb`, `#a9a9b5` | Stage text; words that have not arrived |
| `--cell-0` to `--cell-4` | `#e4c246` `#63d9ef` `#ff7c75` `#77d99a` `#b9a3ff` | Cell colors, from Melos's renderer. Also `CELL_COLOURS` in `draw.ts`; keep the two equal |

Contrast, computed from these values: white on orange 4.68, white on deep orange 6.27, muted on card 6.56, muted on cream 5.53, emerald on card 5.76, white on emerald 5.86, danger on card 7.42, stage-muted on band 7.72. Orange on cream is too weak for small text, so orange is a fill, never a text color.

## Typography

System fonts only; no font files.

| Role | Family | Size, weight |
| --- | --- | --- |
| h1 | `--serif` (Georgia) | `--t-display`, 32 to 52px, 700, tracking -0.02em |
| h2 | `--serif` | `--t-title` 28px, 700 (20px in the side panel and sheet) |
| h3, definition terms | `--serif` | `--t-lead` 20px, 700 |
| Body, fields, buttons | `--sans` (system-ui) | `--t-body` 16px, 400 or 700, line height 1.5 |
| Hints, metadata, cell words | `--sans` | `--t-small` 14px |
| Hashes, addresses, JSON | `--mono` | `--t-small` 14px |
| Stage caption | `--sans` | 28px, 20px on narrow screens, 700 |

Two weights: 400 and 700. Sentence case everywhere, no tracked capitals. Fields stay at 16px so iOS does not zoom. Changing numbers use tabular figures. Prose stops at 62 characters. Always write "Mathematics" in full.

## Layout

Content is at most 1240px wide with a `--gutter` of 16 to 32px. Gaps are 28px between panels, 16px inside them, 6 to 8px between a label and its field.

| Width | Change |
| --- | --- |
| Above 1040px | Stage beside a 372px phrase panel; builder form (up to 400px) beside its stage; three mint panels; built phrases in two columns |
| 1040px and under | Stage and panels stack; mint panels fit as many 340px columns as there is room for |
| 760px and under | Intro and Mathematics in one column; stage picture becomes nearly square; caption 20px |
| 560px and under | Navigation on its own row; wallet sheet becomes a bottom sheet; tighter padding |
| 480px and under | Beat readout moves under the buttons |

On coarse pointers, text buttons grow to 44px high.

## Elevation & Depth

Depth is a hard ink shadow with no blur: `--lift` (3px) for buttons, `--lift-panel` (5px) for panels, stages and the desktop sheet. A pressed button moves 3px into its shadow. Soft light exists only inside the stage, as glow around cells and the phrase ring.

## Shapes

Square corners throughout. Structure uses `--line` (2px ink). Lists use 1px `#cfccbf` rules. The one organic shape is the nine-cornered cell, which also makes the brand mark and favicon.

## Components

- **Buttons**, `.btn`, and `.btn.primary` for the one main action in a section. `.tool` is a 44px icon button; add `.light` on light surfaces. `.link` is an underlined text button. Icons come from `components/icons.tsx`: 24px grid, 2px stroke, `currentColor`.
- **Panel**, `.panel`: card fill, border, shadow. Do not nest panels.
- **Stage**, `components/Stage.tsx`: takes a `Score` and a `Transport`. Three grid rows: picture, caption, controls. The caption owns a row, so controls cannot cover it, including in full screen. Cells are real buttons over a canvas, one tab stop, arrow keys to move. At rest it shows the finished network; once started, words that have not arrived are dashed outlines.
- **Phrase list**, `components/PhraseList.tsx`: play, save theme or mint, one row a phrase. The active row's play button is filled emerald with a white icon.
- **Segments**, `.segments`: native radio buttons drawn as a joined row. Used for source and network.
- **Field**, `.fieldset`: label above, hint or error below. Errors set `aria-invalid` and focus the first bad field.
- **Status line**, `.tx` with `data-step`: ink bar while working, emerald when done, red with an instruction on error.
- **Wallet sheet and control**, `chain/Wallet.tsx`: a native modal dialog. `Gate` in `chain/MintPanel.tsx` swaps a transaction button for Connect or Switch until it can work.

Focus is a 3px ring: deep orange on light surfaces, stage text on dark. With reduced motion, cells do not turn, grow or pulse; lit cells, ring and caption still change on the beat.

## Do's and Don'ts

- Do start a new section with `section > .section-head > h2 + p`, then `.panel`s in a grid with 28px gaps.
- Do give a section one `.btn.primary`. Everything else is `.btn` or `.link`.
- Do keep glow and cell colors on the stage.
- Don't use emerald to invite an action or orange for a status. Emerald only marks what is confirmed or active.
- Don't lay anything over the stage caption; add a row.
- Don't add fonts, blurred shadows, rounded corners or kicker labels above headings.
