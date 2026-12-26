import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useState } from "react";
import type { Hash, TransactionReceipt } from "viem";
import { waitForTransactionReceipt } from "wagmi/actions";
import { config, NETWORKS, type NetworkId } from "./config";
import { explain } from "./errors";

export interface TxState {
  step: "idle" | "checking" | "signing" | "pending" | "done" | "error";
  message?: string;
  hash?: Hash;
  network?: NetworkId;
}

/** Simulate, sign, wait. `send` simulates first, so a revert is explained before the wallet opens. */
export function useTx() {
  const [state, setState] = useState<TxState>({ step: "idle" });
  const client = useQueryClient();
  const run = useCallback(
    async (network: NetworkId, send: (signing: () => void) => Promise<Hash>, done: (r: TransactionReceipt) => string) => {
      let hash: Hash | undefined;
      try {
        setState({ step: "checking", network });
        hash = await send(() => setState({ step: "signing", network }));
        setState({ step: "pending", hash, network });
        const receipt = await waitForTransactionReceipt(config, { hash, chainId: network });
        if (receipt.status !== "success") throw new Error("The transaction was included but reverted. Only gas was spent.");
        await client.invalidateQueries();
        setState({ step: "done", hash, network, message: done(receipt) });
      } catch (e) {
        setState({ step: "error", hash, network, message: explain(e, NETWORKS[network].name) });
      }
    },
    [client],
  );
  return { state, run, busy: state.step === "checking" || state.step === "signing" || state.step === "pending" };
}
