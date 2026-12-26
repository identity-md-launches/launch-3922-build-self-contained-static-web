import { useId, useMemo, useState, type FormEvent, type RefObject } from "react";
import { useBalance, useReadContract, useReadContracts } from "wagmi";
import { simulateContract, writeContract } from "wagmi/actions";
import { encodeAbiParameters, formatEther, isAddress, keccak256, parseEther, parseEventLogs, type Address } from "viem";
import { toSoundWorldInput } from "../lib/recipe";
import { sliceTheme } from "../lib/scaffold";
import type { Score } from "../lib/types";
import { binderAbi, collectionAbi, soundAbi } from "./abi";
import { config, NETWORK_IDS, NETWORKS, type NetworkId } from "./config";
import { useTx, type TxState } from "./useTx";
import { short, useWallet } from "./Wallet";

const recipeInputs = soundAbi.find((x) => x.type === "function" && x.name === "recipeHash")!.inputs;
const MINT_FEE = parseEther("0.005");
const BIND_FEE = parseEther("0.001");

function TxNote({ state }: { state: TxState }) {
  const { step, hash, network, message } = state;
  const text = {
    idle: "",
    checking: "Checking with the contract.",
    signing: "Approve the transaction in your wallet.",
    pending: "Sent. Waiting for it to be included.",
    done: message,
    error: message,
  }[step];
  return (
    <p className="tx" data-step={step} role={step === "error" ? "alert" : "status"}>
      {text}{" "}
      {hash && network && <a href={`${NETWORKS[network].explorer}/tx/${hash}`} target="_blank" rel="noreferrer">View transaction</a>}
    </p>
  );
}

/** The button for a transaction, or the step that has to come before it. */
function Gate({ children, quiet }: { children: React.ReactNode; quiet?: boolean }) {
  const w = useWallet();
  const look = quiet ? "btn" : "btn primary";
  if (!w.account) return <button type="button" className={look} onClick={w.openConnect}>Connect a wallet</button>;
  if (w.wrongNetwork) {
    return <button type="button" className={look} onClick={w.switchWallet} disabled={w.switching}>Switch wallet to {NETWORKS[w.network].name}</button>;
  }
  return children;
}

export interface MintChoice {
  from: "melos" | "build";
  cue: number;
}

export function MintPanel({ melos, built, choice, onChoose, live, heading }: {
  melos: Score;
  built: Score | null;
  choice: MintChoice;
  onChoose: (c: MintChoice) => void;
  /** Contract reads start when the panel nears the screen, so a listener makes no RPC calls. */
  live: boolean;
  heading: RefObject<HTMLHeadingElement | null>;
}) {
  const w = useWallet();
  const [soundId, setSoundId] = useState("");
  return (
    <section id="mint" aria-labelledby="mint-title">
      <div className="section-head">
        <h2 id="mint-title" ref={heading} tabIndex={-1}>Mint and bind</h2>
        <p>A Sound World stores one phrase, whole, on Ethereum. Rehearse on Sepolia, then choose Mainnet.</p>
      </div>
      <div className="network">
        <fieldset className="segments">
          <legend>Network</legend>
          {NETWORK_IDS.map((id) => (
            <label key={id}>
              <input type="radio" name="network" checked={w.network === id} onChange={() => w.chooseNetwork(id)} />
              <span>{NETWORKS[id].name}</span>
            </label>
          ))}
        </fieldset>
        <p className="hint" role="status">
          {w.notice ?? (w.network === 1 ? "Mainnet spends real ETH and cannot be undone." : "Sepolia uses free test ETH.")}
        </p>
      </div>
      <div className="mint-grid">
        <MintCard {...{ melos, built, live, onChoose }} choice={choice} onMinted={setSoundId} />
        <BindCard key={w.network} live={live} soundId={soundId} setSoundId={setSoundId} />
        <EarningsCard live={live} />
      </div>
    </section>
  );
}

function MintCard({ melos, built, choice, onChoose, live, onMinted }: {
  melos: Score;
  built: Score | null;
  choice: MintChoice;
  onChoose: (c: MintChoice) => void;
  live: boolean;
  onMinted: (id: string) => void;
}) {
  const w = useWallet();
  const { state, run, busy } = useTx();
  const net = NETWORKS[w.network];
  const score = choice.from === "build" && built ? built : melos;
  const cue = Math.min(choice.cue, score.lyrics.length - 1);
  const recipe = useMemo(() => {
    const input = toSoundWorldInput(sliceTheme(score, cue));
    return { input, hash: keccak256(encodeAbiParameters(recipeInputs, [input])) };
  }, [score, cue]);
  const nft = { address: net.nft, abi: soundAbi, chainId: w.network } as const;
  const { data, isError, refetch, isFetching } = useReadContracts({
    allowFailure: false,
    query: { enabled: live },
    contracts: [
      { ...nft, functionName: "MINT_FEE" },
      { ...nft, functionName: "totalSupply" },
      { ...nft, functionName: "MAX_SUPPLY" },
      { ...nft, functionName: "recipeClaimed", args: [recipe.hash] },
    ],
  });
  const { data: balance } = useBalance({ address: w.account, chainId: w.network, query: { enabled: live && !!w.account } });
  const [fee = MINT_FEE, supply, max, claimed] = data ?? [];
  const id = useId();

  const mint = () =>
    run(
      w.network,
      async (signing) => {
        const { request } = await simulateContract(config, { ...nft, functionName: "mintSoundWorld", args: [recipe.input], value: fee, account: w.account });
        signing();
        return writeContract(config, request);
      },
      (receipt) => {
        const [log] = parseEventLogs({ abi: soundAbi, eventName: "SoundWorldMinted", logs: receipt.logs });
        if (!log) return "Minted.";
        onMinted(String(log.args.tokenId));
        return `Sound World ${log.args.tokenId} is yours. Its number is filled in under Attach a cell.`;
      },
    );

  return (
    <div className="panel">
      <h3>Mint a phrase</h3>
      <label className="fieldset" htmlFor={id}>
        <span>Phrase</span>
        <select
          id={id}
          value={`${choice.from === "build" && built ? "build" : "melos"}:${cue}`}
          onChange={(e) => {
            const [from, n] = e.target.value.split(":");
            onChoose({ from: from as MintChoice["from"], cue: Number(n) });
          }}
        >
          <optgroup label={`${melos.title}, by Melos`}>
            {melos.lyrics.map((l, i) => <option key={i} value={`melos:${i}`}>{l.text}</option>)}
          </optgroup>
          {built && (
            <optgroup label={`${built.title}, from your builder`}>
              {built.lyrics.map((l, i) => <option key={i} value={`build:${i}`}>{l.text}</option>)}
            </optgroup>
          )}
        </select>
      </label>
      <dl className="facts">
        <div><dt>Token name</dt><dd>{recipe.input.name}</dd></div>
        <div><dt>Recipe hash</dt><dd><code title={recipe.hash}>{recipe.hash.slice(0, 10)}…{recipe.hash.slice(-8)}</code></dd></div>
        <div><dt>Fee</dt><dd>{formatEther(fee)} ETH plus gas</dd></div>
        <div>
          <dt>Minted</dt>
          <dd data-testid="supply">{isError ? "Unable to read" : supply === undefined ? "Reading" : `${supply} of ${Number(max).toLocaleString("en")}`}</dd>
        </div>
        {balance && <div><dt>Your balance</dt><dd>{Number(formatEther(balance.value)).toFixed(4)} ETH</dd></div>}
      </dl>
      {isError && (
        <p className="tx" data-step="error" role="alert">
          Unable to reach {net.name}. <button type="button" className="link" onClick={() => void refetch()} disabled={isFetching}>Read again</button>
        </p>
      )}
      {claimed && <p className="tx" data-step="error">This exact phrase is already minted on {net.name}. Choose another, or build your own.</p>}
      <Gate>
        <button type="button" className="btn primary" onClick={() => void mint()} disabled={busy || claimed} aria-busy={busy}>
          Mint for {formatEther(fee)} ETH
        </button>
      </Gate>
      <TxNote state={state} />
      <p className="hint">
        Contract <a href={`${net.explorer}/address/${net.nft}`} target="_blank" rel="noreferrer">PlaneSoundNFT {short(net.nft)}</a>
      </p>
    </div>
  );
}

const storageKey = (network: NetworkId) => `lyric-cell-collection:${network}`;
const recall = (network: NetworkId) => {
  try { return localStorage.getItem(storageKey(network)) ?? ""; } catch { return ""; }
};
const isId = (v: string) => /^\d{1,78}$/.test(v);

function BindCard({ live, soundId, setSoundId }: { live: boolean; soundId: string; setSoundId: (v: string) => void }) {
  const w = useWallet();
  const net = NETWORKS[w.network];
  const { state, run, busy } = useTx();
  const [collection, setCollection] = useState(() => recall(w.network));
  const [tokenId, setTokenId] = useState("");
  const [tried, setTried] = useState(false);
  const id = useId();
  const target = collection.trim();
  const errors = {
    collection: isAddress(target) ? null : "Enter a 0x address with 40 hex digits.",
    tokenId: isId(tokenId.trim()) ? null : "Enter the token number, for example 1.",
    soundId: isId(soundId.trim()) && soundId.trim() !== "0" ? null : "Enter a Sound World number, for example 1.",
  };
  const known = !errors.collection && !errors.tokenId;
  const args = known ? ([target as Address, BigInt(tokenId.trim())] as const) : undefined;
  const binder = { address: net.binder, abi: binderAbi, chainId: w.network } as const;
  const { data: fee = BIND_FEE } = useReadContract({ ...binder, functionName: "BIND_FEE", query: { enabled: live } });
  const { data: bound } = useReadContract({ ...binder, functionName: "boundSound", args, query: { enabled: live && known } });
  const { data: owner } = useReadContract({
    address: target as Address, abi: collectionAbi, functionName: "ownerOf", chainId: w.network,
    args: known ? [BigInt(tokenId.trim())] : undefined, query: { enabled: live && known, retry: false },
  });

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setTried(true);
    const bad = (Object.keys(errors) as (keyof typeof errors)[]).find((k) => errors[k]);
    if (bad) {
      (e.currentTarget.elements.namedItem(bad) as HTMLElement).focus();
      return;
    }
    if (!w.ready) return;
    try { localStorage.setItem(storageKey(w.network), target); } catch { /* Private mode: the address is simply not remembered. */ }
    void run(
      w.network,
      async (signing) => {
        const { request } = await simulateContract(config, {
          ...binder, functionName: "bindSound", args: [target as Address, BigInt(tokenId.trim()), BigInt(soundId.trim())], value: fee, account: w.account,
        });
        signing();
        return writeContract(config, request);
      },
      () => `Token ${tokenId} now carries Sound World ${soundId}.`,
    );
  };
  const clear = () =>
    run(
      w.network,
      async (signing) => {
        const { request } = await simulateContract(config, { ...binder, functionName: "clearSound", args: args!, account: w.account });
        signing();
        return writeContract(config, request);
      },
      () => `Token ${tokenId} has no sound now.`,
    );

  const input = (name: keyof typeof errors, label: string, value: string, set: (v: string) => void, extra: object) => (
    <div className="fieldset">
      <label htmlFor={`${id}-${name}`}>{label}</label>
      <input
        id={`${id}-${name}`}
        name={name}
        value={value}
        onChange={(e) => set(e.target.value)}
        autoComplete="off"
        spellCheck={false}
        aria-invalid={(tried && !!errors[name]) || undefined}
        aria-describedby={tried && errors[name] ? `${id}-${name}-error` : undefined}
        {...extra}
      />
      {tried && errors[name] && <p className="field-error" id={`${id}-${name}-error`}>{errors[name]}</p>}
    </div>
  );

  return (
    <form className="panel" onSubmit={submit} noValidate>
      <h3>Attach a cell</h3>
      <p>Give a token you own a Sound World to carry.</p>
      {input("collection", "PlaneLyricCellNFT or plane collection", collection, setCollection, { placeholder: "0x…" })}
      <div className="pair">
        {input("tokenId", "Token number", tokenId, setTokenId, { inputMode: "numeric", placeholder: "1" })}
        {input("soundId", "Sound World", soundId, setSoundId, { inputMode: "numeric", placeholder: "1" })}
      </div>
      {known && (bound !== undefined || owner) && (
        <p className="hint" role="status">
          {owner && `Owned by ${owner === w.account ? "you" : short(owner)}. `}
          {bound !== undefined && (bound ? `Carries Sound World ${bound}.` : "Carries no sound yet.")}
        </p>
      )}
      <div className="row">
        <Gate quiet>
          <button type="submit" className="btn" disabled={busy} aria-busy={busy}>Attach for {formatEther(fee)} ETH</button>
        </Gate>
        {w.ready && !!bound && <button type="button" className="btn" onClick={() => void clear()} disabled={busy}>Remove sound</button>}
      </div>
      <TxNote state={state} />
      <p className="hint">
        Contract <a href={`${net.explorer}/address/${net.binder}`} target="_blank" rel="noreferrer">PlaneSoundBinder {short(net.binder)}</a>
      </p>
    </form>
  );
}

function EarningsCard({ live }: { live: boolean }) {
  const w = useWallet();
  const net = NETWORKS[w.network];
  const { state, run, busy } = useTx();
  const { data, isError, refetch, isFetching } = useReadContracts({
    allowFailure: false,
    query: { enabled: live && !!w.account },
    contracts: [
      { address: net.nft, abi: soundAbi, chainId: w.network, functionName: "pendingWithdrawals", args: [w.account!] },
      { address: net.binder, abi: binderAbi, chainId: w.network, functionName: "pendingWithdrawals", args: [w.account!] },
    ],
  });
  const pull = (address: Address, amount: bigint) =>
    run(
      w.network,
      async (signing) => {
        const { request } = await simulateContract(config, { address, abi: binderAbi, functionName: "claimEarnings", chainId: w.network, account: w.account });
        signing();
        return writeContract(config, request);
      },
      () => `${formatEther(amount)} ETH is in your wallet.`,
    );
  const rows = [
    { label: "From mints", address: net.nft, amount: isError ? undefined : data?.[0] },
    { label: "From attached cells", address: net.binder, amount: isError ? undefined : data?.[1] },
  ];
  return (
    <div className="panel">
      <h3>Pull earnings</h3>
      <p>Fees owed to you wait on each contract until you pull them.</p>
      <ul className="earnings">
        {rows.map((r) => (
          <li key={r.label}>
            <div>
              <p>{r.label}</p>
              <p className="amount">{!w.account ? "Not connected" : isError ? "Unable to read" : r.amount === undefined ? "Reading" : `${formatEther(r.amount)} ETH`}</p>
            </div>
            <button
              type="button"
              className="btn"
              disabled={!w.ready || busy || !r.amount}
              aria-label={`Pull earnings ${r.label.toLowerCase()}`}
              onClick={() => void pull(r.address, r.amount!)}
            >
              Pull
            </button>
          </li>
        ))}
      </ul>
      {isError && (
        <p className="tx" data-step="error" role="alert">
          Unable to reach {net.name}. <button type="button" className="link" onClick={() => void refetch()} disabled={isFetching}>Read again</button>
        </p>
      )}
      {(!w.account || w.wrongNetwork) && <Gate quiet>{null}</Gate>}
      <TxNote state={state} />
    </div>
  );
}
