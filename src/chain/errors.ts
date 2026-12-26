import { BaseError, ContractFunctionRevertedError } from "viem";

const REVERTS: Record<string, string> = {
  SoldOut: "All Sound Worlds are minted.",
  DuplicateRecipe: "This exact phrase is already minted. Change its words or title and try again.",
  InvalidName: "The contract rejected the name. Use a title and lyrics with some plain Latin letters.",
  InvalidCid: "The contract rejected the bundle CID.",
  InvalidWorld: "The contract rejected the scale, root or speed.",
  InvalidLayerCount: "A Sound World needs one to seven layers.",
  InvalidLayer: "The contract rejected the layer settings.",
  IncorrectFee: "The fee changed. Reload the page and try again.",
  InvalidCollection: "The binder does not accept this address. Enter an ERC-721 collection on this network.",
  NotPlaneOwner: "Only the owner of that token can change its sound. Connect the wallet that holds it.",
  InvalidSound: "That Sound World does not exist on this network. Check the Sound World number.",
  NoBinding: "That token has no sound to remove.",
  NothingToClaim: "There is nothing to pull from this contract yet.",
  PaymentFailed: "Your account refused the payment. The balance is still on the contract.",
  ERC721NonexistentToken: "That token does not exist on this network. Check the number.",
  ERC721InvalidReceiver: "This contract wallet cannot receive ERC-721 tokens. Connect a different wallet.",
};

export function explain(e: unknown, network: string) {
  if (e instanceof BaseError) {
    const revert = e.walk((x) => x instanceof ContractFunctionRevertedError);
    if (revert instanceof ContractFunctionRevertedError) {
      const known = REVERTS[revert.data?.errorName ?? ""];
      if (known) return known;
      // The binder passes on ERC721NonexistentToken without naming it.
      if (revert.signature === "0x7e273289" || revert.raw?.startsWith("0x7e273289")) return REVERTS.ERC721NonexistentToken;
      return `The contract on ${network} rejected this, so nothing was sent. Check your entries, then try again.`;
    }
  }
  const text = e instanceof BaseError ? `${e.shortMessage} ${e.details ?? ""}` : e instanceof Error ? e.message : String(e);
  if (/user rejected|user denied|rejected the request/i.test(text)) return "You declined the request in your wallet. Nothing was sent.";
  if (/provider not found/i.test(text)) return "No wallet extension found in this browser. Install one, then reload this page.";
  if (/insufficient funds|exceeds the balance/i.test(text)) return `This wallet needs more ETH on ${network} to cover the fee and gas.`;
  if (/timed out|failed to fetch|http request failed|fetch failed/i.test(text)) return `Unable to reach ${network}. Check your connection and try again.`;
  return e instanceof BaseError ? e.shortMessage : text.slice(0, 200);
}
