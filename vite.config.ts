import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

/** CIDv1, raw leaf, sha2-256: what `ipfs add --cid-version 1` gives any file of one 256 KiB block. */
export function rawCid(bytes: Uint8Array) {
  if (bytes.length > 262144) throw new Error("og.png must stay under 256 KiB so its CID is the hash of one block.");
  const cid = [0x01, 0x55, 0x12, 0x20, ...createHash("sha256").update(bytes).digest()];
  const alphabet = "abcdefghijklmnopqrstuvwxyz234567";
  let out = "b";
  let bits = 0;
  let value = 0;
  for (const byte of cid) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += alphabet[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
    value &= (1 << bits) - 1;
  }
  return bits ? out + alphabet[(value << (5 - bits)) & 31] : out;
}

/**
 * Link cards need an absolute image address, and this export does not know its own host. The card is
 * therefore addressed by its content: pinning dist/ to IPFS pins this block too, whatever name the
 * site is given. Build with SITE_URL=https://your.host/ to point the card and og:url at that host.
 */
function shareCard(): Plugin {
  return {
    name: "share-card",
    transformIndexHtml(html) {
      const site = process.env.SITE_URL;
      const image = site ? new URL("og.png", site).href : `https://gateway.pinata.cloud/ipfs/${rawCid(readFileSync("public/og.png"))}`;
      return {
        html: html.replaceAll("%OG_IMAGE%", image),
        tags: site ? [{ tag: "meta", attrs: { property: "og:url", content: site }, injectTo: "head" }] : [],
      };
    },
  };
}

export default defineConfig({
  base: "./",
  plugins: [react(), shareCard()],
  build: { target: "es2022", chunkSizeWarningLimit: 900 },
});
