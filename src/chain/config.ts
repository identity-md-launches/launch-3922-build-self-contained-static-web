import { createConfig, fallback, http } from "wagmi";
import { mainnet, sepolia } from "wagmi/chains";
import { coinbaseWallet, injected } from "wagmi/connectors";
import type { Address } from "viem";

export const SITE_NAME = "Lyric Cells Studio";

/** Every address, chain and RPC the site uses. Checked on-chain 2026-12-26; see VALIDATION.md. */
export const NETWORKS = {
  [sepolia.id]: {
    chain: sepolia,
    name: "Sepolia",
    nft: "0xE059a4E65541DF3020D3d9b127Bcf96e6cA6C839" as Address,
    // The binder planes-sound.imd.site uses. Its soundNFT() returns the Sepolia PlaneSoundNFT above.
    binder: "0x812d4e8e239ae4648821101a7ed1b899f1be8ea7" as Address,
    explorer: "https://sepolia.etherscan.io",
  },
  [mainnet.id]: {
    chain: mainnet,
    name: "Ethereum Mainnet",
    nft: "0x7e84608894f8e5138611166845c68c63f5d9b6f5" as Address,
    binder: "0x5f0d47264327da0d2aa4b6aaf9f90cd90bc37b37" as Address,
    explorer: "https://etherscan.io",
  },
} as const;

export type NetworkId = keyof typeof NETWORKS;
export const NETWORK_IDS: NetworkId[] = [sepolia.id, mainnet.id];

export const config = createConfig({
  chains: [sepolia, mainnet],
  // EIP-6963: every installed extension is listed under its own name and icon.
  multiInjectedProviderDiscovery: true,
  connectors: [injected(), coinbaseWallet({ appName: SITE_NAME, preference: { options: "all", telemetry: false } })],
  transports: {
    [sepolia.id]: fallback([http("https://ethereum-sepolia-rpc.publicnode.com"), http("https://sepolia.drpc.org")]),
    [mainnet.id]: fallback([http("https://ethereum-rpc.publicnode.com"), http("https://eth.drpc.org")]),
  },
});

declare module "wagmi" {
  interface Register {
    config: typeof config;
  }
}
