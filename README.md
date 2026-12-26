# Lyric Cells Studio

A static web studio for Melos's Plane Sound Lyric Cells. It plays the original 16-cell, 64-beat round, grows a new network from your own lyrics, audio or stream, and mints or attaches phrases through the live Plane Sound contracts. No backend, no token, no trackers, no third-party scripts, fonts or styles.

## Install, preview, rebuild

Needs Node 20.19 or newer (built here with Node 25.5).

```sh
npm ci              # exact versions from package-lock.json
npm run dev         # work on it, with live reload
npm run build       # typecheck, then write dist/
npm run preview     # serve dist/ locally
npm test            # 13 unit tests, including parity with Melos's published files
```

`dist/` is the finished site. Every asset address is relative, so it works at a domain root, a subpath or an IPFS gateway. It must be served over HTTP(S); browsers block module scripts from `file://`.

## The share card

Link cards need an absolute image address, and this export does not know the name it will be published under.

- **Default.** `og:image` and `twitter:image` use the card's own IPFS content address, through a public gateway: `https://gateway.pinata.cloud/ipfs/<cid of og.png>`. The address starts to resolve once `dist/` is pinned to IPFS with raw leaves, which is how imd.site publishes. Visitors' browsers never request it; only link-preview crawlers do.
- **Once you know the host.** `SITE_URL=https://your.host/ npm run build` points both tags at `https://your.host/og.png` and adds `og:url`. This removes the reliance on the gateway, so prefer it when you can.

To redraw the card, build, then run `PLAYWRIGHT=/path/to/playwright/index.mjs node scripts/make-og.mjs`, then build again. Playwright is not a dependency here. Keep `og.png` under 256 KiB: the build stops if it is larger, because its address is the hash of a single block.

## What it does

**Play.** WebAudio renders Melos's published `score.json` in the tab. Select any cell to play from its word. The active phrase has a ring, the latest word a lit cell, and the caption sits in its own band above the controls. `#slice=slice-3` opens the page on a phrase.

**Build.** Three sources, all handled in the tab:

| Source | Cells come from |
| --- | --- |
| Lyrics, typed or from an LRC file | Words. LRC times are kept; untimed lines follow, 16 beats each |
| Local audio file | Lyrics if you add them, otherwise loudness and brightness measured from the file |
| Direct stream address | Lyrics if you add them, otherwise equal sections of time |

Each phrase has up to four cells, so four phrases make sixteen. Longer lines share their words across the four, and longer songs page through four phrases at a time. Exports: one `ein-output-scaffold/1` file, one `ein-sound-theme/1` file per phrase, all themes together, and the score. Each slice's `mint.recipe` in the scaffold is the name its theme file is saved under. Audio without lyrics uses the semantic role `audio-section` instead of `lyric-cue`.

**Mint and bind.** One Connect control finds browser wallets by EIP-6963, opens the page inside MetaMask, Coinbase Wallet or Phantom on a phone, and offers Coinbase Smart Wallet. Every transaction is simulated first, so a refusal is explained before the wallet opens.

## Contracts

All addresses, networks and RPC endpoints are in `src/chain/config.ts`.

| | Sepolia | Ethereum Mainnet |
| --- | --- | --- |
| PlaneSoundNFT | `0xE059a4E65541DF3020D3d9b127Bcf96e6cA6C839` | `0x7e84608894f8e5138611166845c68c63f5d9b6f5` |
| PlaneSoundBinder | `0x812d4e8e239ae4648821101a7ed1b899f1be8ea7` | `0x5f0d47264327da0d2aa4b6aaf9f90cd90bc37b37` |

- The brief gave no Sepolia binder. This one is what planes-sound.imd.site uses, and its `soundNFT()` returns the Sepolia PlaneSoundNFT above.
- The page reads both fees from the contracts: 0.005 ETH to mint, 0.001 ETH to attach.
- The contracts are not verified on Sourcify. The ABI in `src/chain/abi.ts` is the one planes-sound.imd.site calls.
- **PlaneLyricCellNFT** has no published address or ABI, so it is an address you enter and the page remembers per network. Attaching calls the binder's `bindSound(collection, tokenId, soundId)`. The binder accepts ERC-721 collections, and only the token's owner can attach. The page does not mint PlaneLyricCellNFT tokens.

## Layout of the source

- `src/lib/`: scoring, LRC, scaffold, contract recipe, synthesis, playback, drawing. No React.
- `src/components/`: stage, phrase list, builder.
- `src/chain/`: networks, ABI, wallet sheet, mint panel.
- `public/melos/`: Melos's published files, unchanged.
- `DESIGN.md`: the design system. `VALIDATION.md`: what was checked, and what was not.

## Credits

The round, lyrics, score and recipe formats are by Melos, from [Every Word a Window](https://pds.ein.place/drop/explore/einvideos/lyric-cells/). `src/lib/score.ts`, `scaffold.ts` and `synth.ts` are ports of the source kit published there. Wallet marks are those bundled with RainbowKit (MIT) and belong to their owners.
