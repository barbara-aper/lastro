// Conexao: MetaMask (qualquer rede) ou conta do no local escolhida na lista. O seletor do no
// local so aparece quando a dApp roda na propria maquina: no site publicado ele nao funcionaria.
import { networkName } from "../lib/chain.js";
import { Address } from "./ui.jsx";

const RUNNING_LOCALLY = ["localhost", "127.0.0.1"].includes(window.location.hostname);

export function WalletBar({ wallet, localAccounts, onConnectMetaMask, onUseLocalAccount, accredited, isOwner }) {
  const localIndex = wallet?.mode === "local" ? localAccounts.findIndex((a) => a.toLowerCase() === wallet.account.toLowerCase()) : -1;

  return (
    <div className="wallet">
      {wallet && (
        <div className="wallet-info">
          <span className="network">{networkName(wallet.chainId)}</span>
          <Address address={wallet.account} label={localIndex >= 0 ? `#${localIndex} ${wallet.account.slice(0, 6)}…${wallet.account.slice(-4)}` : undefined} />
          {isOwner && <span className="badge role">Administração</span>}
          {accredited && <span className="badge role">Agência credenciada</span>}
          {!isOwner && !accredited && <span className="badge role muted-badge">Visitante</span>}
        </div>
      )}
      {(!wallet || wallet.mode === "metamask") && (
        <button className={wallet ? "ghost" : "primary"} onClick={onConnectMetaMask}>
          {wallet ? "Reconectar" : "Conectar carteira"}
        </button>
      )}
      {RUNNING_LOCALLY && (
        <label className="local-account">
          <span className="sr-only">Conta de teste do nó local</span>
          <select value={localIndex >= 0 ? String(localIndex) : ""} onChange={(e) => onUseLocalAccount(Number(e.target.value))}>
            <option value="" disabled>
              Conta de teste…
            </option>
            {(localAccounts.length ? localAccounts : Array.from({ length: 10 }, () => null)).map((a, i) => (
              <option key={i} value={i}>
                #{i}
                {i === 0 ? " (administração)" : i <= 5 ? " (agência)" : ""}
                {a ? ` ${a.slice(0, 6)}…${a.slice(-4)}` : ""}
              </option>
            ))}
          </select>
        </label>
      )}
    </div>
  );
}
