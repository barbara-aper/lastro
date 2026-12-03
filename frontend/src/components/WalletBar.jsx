// Conexao: MetaMask (qualquer rede) ou conta do no local escolhida na lista. O seletor do no
// local so aparece quando a dApp roda na propria maquina: no site publicado ele nao funcionaria.
const RUNNING_LOCALLY = ["localhost", "127.0.0.1"].includes(window.location.hostname);

export function WalletBar({ wallet, localAccounts, onConnectMetaMask, onUseLocalAccount, accredited, isOwner }) {
  const roles = [isOwner && "dono", accredited && "agência credenciada"].filter(Boolean).join(", ");

  return (
    <div className="wallet">
      {wallet && (
        <span>
          <code>{wallet.account}</code> · rede {wallet.chainId} · {roles || "sem papel"}
        </span>
      )}
      <button onClick={onConnectMetaMask}>{wallet?.mode === "metamask" ? "Reconectar" : "Conectar MetaMask"}</button>
      {RUNNING_LOCALLY && (
        <label>
          Conta do nó local:{" "}
          <select
            value={wallet?.mode === "local" ? String(localAccounts.findIndex((a) => a.toLowerCase() === wallet.account.toLowerCase())) : ""}
            onChange={(e) => onUseLocalAccount(Number(e.target.value))}
          >
            <option value="" disabled>
              escolher
            </option>
            {(localAccounts.length ? localAccounts : Array.from({ length: 10 }, () => null)).map((a, i) => (
              <option key={i} value={i}>
                #{i}
                {i === 0 ? " (dona do Hub)" : i <= 5 ? " (agência)" : ""}
                {a ? ` ${a.slice(0, 6)}…${a.slice(-4)}` : ""}
              </option>
            ))}
          </select>
        </label>
      )}
    </div>
  );
}
