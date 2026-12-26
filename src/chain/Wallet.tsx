import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useConnect, useConnection, useConnectors, useDisconnect, useSwitchChain, type Connector } from "wagmi";
import { getAddress, type Address } from "viem";
import { Icon } from "../components/icons";
import { NETWORKS, type NetworkId } from "./config";
import { explain } from "./errors";
import { isMobileBrowser, OPEN_IN } from "./open-in";
import { WALLET_ICONS } from "./wallet-icons";

export const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;
const mark = (svg?: string) => (svg ? `data:image/svg+xml;utf8,${encodeURIComponent(svg)}` : undefined);

interface WalletContext {
  /** The network the page mints on. The wallet may still be elsewhere. */
  network: NetworkId;
  chooseNetwork: (id: NetworkId) => void;
  account?: Address;
  /** Connected, and on the page's network. */
  ready: boolean;
  wrongNetwork: boolean;
  switching: boolean;
  switchWallet: () => void;
  notice: string | null;
  openConnect: () => void;
}

const Context = createContext<WalletContext | null>(null);
export const useWallet = () => useContext(Context)!;

export function WalletProvider({ children }: { children: ReactNode }) {
  const [network, setNetwork] = useState<NetworkId>(11155111);
  const [notice, setNotice] = useState<string | null>(null);
  const sheet = useRef<HTMLDialogElement>(null);
  const { address, chainId, isConnected } = useConnection();
  const { mutate: switchChain, isPending: switching } = useSwitchChain();

  const ask = useCallback(
    (id: NetworkId) => {
      setNotice(null);
      // wagmi sends wallet_switchEthereumChain, then wallet_addEthereumChain if the wallet lacks it.
      switchChain({ chainId: id }, {
        onError: (e) => setNotice(`Your wallet is still on another network. ${explain(e, NETWORKS[id].name)}`),
      });
    },
    [switchChain],
  );
  const chooseNetwork = useCallback(
    (id: NetworkId) => {
      setNetwork(id);
      setNotice(null);
      if (isConnected && chainId !== id) ask(id);
    },
    [ask, chainId, isConnected],
  );
  const [, setOpened] = useState(0);
  const openConnect = useCallback(() => {
    setOpened((n) => n + 1); // Lists again: an extension may have arrived after the page rendered.
    sheet.current?.showModal();
  }, []);

  const value = useMemo<WalletContext>(
    () => ({
      network,
      chooseNetwork,
      account: isConnected ? address : undefined,
      ready: isConnected && chainId === network,
      wrongNetwork: isConnected && chainId !== network,
      switching,
      switchWallet: () => ask(network),
      notice,
      openConnect,
    }),
    [network, chooseNetwork, isConnected, address, chainId, switching, ask, notice, openConnect],
  );
  return (
    <Context.Provider value={value}>
      {children}
      <ConnectSheet sheet={sheet} connected={isConnected} />
    </Context.Provider>
  );
}

function ConnectSheet({ sheet, connected }: { sheet: React.RefObject<HTMLDialogElement | null>; connected: boolean }) {
  const mobile = isMobileBrowser();
  const connectors = useConnectors();
  const { mutate: connect, isPending, variables, reset } = useConnect();
  const [note, setNote] = useState<string | null>(null);
  useEffect(() => {
    if (connected) sheet.current?.close();
  }, [connected, sheet]);

  const named = connectors.some((c) => c.type === "injected" && c.id !== "injected");
  const listed = [...connectors.filter((c) => c.type === "injected"), ...connectors.filter((c) => c.type !== "injected")]
    .filter((c) => !(c.id === "injected" && (named || !(window as { ethereum?: unknown }).ethereum)))
    .filter((c) => !mobile || c.type !== "injected");
  const hint = mobile || listed.some((c) => c.type === "injected")
    ? "Playing and building never need a wallet."
    : "No wallet extension found in this browser. Install one and reload, or use Coinbase Wallet. Playing and building never need a wallet.";
  const label = (c: Connector) =>
    c.id === "injected" ? "Browser wallet" : c.id === "coinbaseWalletSDK" && mobile ? "Coinbase Smart Wallet" : c.name;
  const icon = (c: Connector) => c.icon ?? mark(WALLET_ICONS[c.id]);

  return (
    // A native modal dialog: focus is trapped, the page behind is inert, Escape closes it, focus returns.
    <dialog
      ref={sheet}
      className="sheet"
      aria-labelledby="sheet-title"
      onClick={(e) => e.target === e.currentTarget && sheet.current?.close()}
      onClose={() => { setNote(null); reset(); }}
    >
      <div className="sheet-in">
        <div className="sheet-head">
          <h2 id="sheet-title">Connect a wallet</h2>
          <button type="button" className="tool light" aria-label="Close" onClick={() => sheet.current?.close()}><Icon name="close" /></button>
        </div>
        {mobile && OPEN_IN.map((w) => (
          <a key={w.id} className="wallet-row" href={w.href(location.href)}>
            <img width={28} height={28} src={mark(WALLET_ICONS[w.id])} alt="" />
            <span>Open in {w.name}</span>
          </a>
        ))}
        {listed.map((c) => (
          <button
            key={c.uid}
            type="button"
            className="wallet-row"
            disabled={isPending}
            onClick={() => { setNote(null); connect({ connector: c }, { onError: (e) => setNote(explain(e, "this network")) }); }}
          >
            {icon(c) ? <img width={28} height={28} src={icon(c)?.trim()} alt="" /> : <span className="wallet-blank" aria-hidden="true"><Icon name="link" /></span>}
            <span>{label(c)}{isPending && variables?.connector === c ? ", waiting for approval" : ""}</span>
          </button>
        ))}
        <p className="hint" role="status">{note ?? hint}</p>
      </div>
    </dialog>
  );
}

/** The one connect control: connect, switch when on the wrong network, or disconnect. */
export function ConnectControl() {
  const { account, wrongNetwork, switching, switchWallet, network, openConnect } = useWallet();
  const { mutate: disconnect } = useDisconnect();
  if (!account) return <button type="button" className="btn" onClick={openConnect}>Connect</button>;
  return (
    <div className="account">
      {wrongNetwork ? (
        <button type="button" className="btn" onClick={switchWallet} disabled={switching}>Switch to {NETWORKS[network].name}</button>
      ) : (
        <span className="address" title={getAddress(account)}>{short(getAddress(account))}</span>
      )}
      <button type="button" className="link" onClick={() => disconnect({})}>Disconnect</button>
    </div>
  );
}
