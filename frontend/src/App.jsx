// Bancada do Lastro (Etapa V, D26): conecta a carteira, le o Hub e mostra as telas.
// Toda escrita passa por `send`, que acompanha a transacao e recarrega as leituras.
// Layout (D34): cabecalho com a carteira, abas por tarefa (casos, consulta, agencias, nova
// alegacao, administracao) e o feed ao vivo numa coluna lateral.
import { useCallback, useEffect, useState } from "react";
import {
  LOCAL_CHAIN_ID,
  SEPOLIA_CHAIN_ID,
  SEPOLIA_READ_PROVIDER,
  connectLocalNode,
  connectMetaMask,
  describeError,
  hubAddressFor,
  hubContract,
  hubDeploymentBlockFor,
  networkName,
} from "./lib/chain.js";
import { WalletBar } from "./components/WalletBar.jsx";
import { TxStatus } from "./components/TxStatus.jsx";
import { TimeTravel } from "./components/TimeTravel.jsx";
import { OwnerPanel } from "./components/OwnerPanel.jsx";
import { SubmitClaim } from "./components/SubmitClaim.jsx";
import { CaseList } from "./components/CaseList.jsx";
import { CaseDetail } from "./components/CaseDetail.jsx";
import { AgencyTable } from "./components/AgencyTable.jsx";
import { ClaimTimeline } from "./components/ClaimTimeline.jsx";
import { AlertsBanner, LiveFeedPanel, useLiveFeed } from "./components/LiveFeed.jsx";

const VIEWS = {
  casos: "Casos",
  consultar: "Consultar URL",
  agencias: "Agências",
  nova: "Nova alegação",
  admin: "Administração",
};

function viewFromHash() {
  const view = window.location.hash.replace("#", "");
  return view in VIEWS ? view : "casos";
}

export function App() {
  const [wallet, setWallet] = useState(null); // { provider, signer, account, chainId, mode }
  const [localAccounts, setLocalAccounts] = useState([]); // contas do no local, na ordem #0, #1...
  const [hubInfo, setHubInfo] = useState(null); // { owner, config, accredited, chainTime }
  const [version, setVersion] = useState(0); // muda a cada bloco novo: forca as leituras a recarregar
  const [tx, setTx] = useState(null); // { state: "signing" | "pending" | "ok" | "error", label, message }
  const [selectedCase, setSelectedCase] = useState(null);
  const [view, setView] = useState(viewFromHash);

  const hubAddress = wallet && hubAddressFor(wallet.chainId);
  const hub = hubAddress ? hubContract(hubAddress, wallet.signer) : null;
  const localTimeline = wallet?.chainId === LOCAL_CHAIN_ID;
  const timelineChainId = localTimeline ? LOCAL_CHAIN_ID : SEPOLIA_CHAIN_ID;
  const timelineHubAddress = hubAddressFor(timelineChainId);
  const timelineDeploymentBlock = hubDeploymentBlockFor(timelineChainId);
  const timelineProvider = localTimeline ? wallet.provider : SEPOLIA_READ_PROVIDER;
  const timelineNetworkLabel = networkName(timelineChainId);
  const alertAccount = wallet?.chainId === timelineChainId ? wallet.account : null;
  const feed = useLiveFeed({ hubAddress: timelineHubAddress, provider: timelineProvider, account: alertAccount });

  // --- navegacao: a aba fica no endereco (#casos, #agencias...) para o "voltar" funcionar ---
  useEffect(() => {
    const onHash = () => setView(viewFromHash());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  function go(next) {
    if (window.location.hash !== `#${next}`) window.location.hash = next;
    setView(next);
  }

  const openCase = useCallback((address) => {
    setSelectedCase(address);
    go("casos");
  }, []);

  // --- conexao ---
  async function connectWith(provider, mode, accountIndex = 0) {
    const { chainId } = await provider.getNetwork();
    const signer = await provider.getSigner(accountIndex);
    setWallet({ provider, signer, account: await signer.getAddress(), chainId: Number(chainId), mode });
  }

  async function onConnectMetaMask() {
    try {
      await connectWith(await connectMetaMask(), "metamask");
    } catch (err) {
      setTx({ state: "error", label: "Conectar carteira", message: describeError(err) });
    }
  }

  async function onUseLocalAccount(index) {
    try {
      const provider = connectLocalNode();
      setLocalAccounts(await provider.send("eth_accounts", []));
      await connectWith(provider, "local", index);
    } catch {
      setTx({
        state: "error",
        label: "Nó local",
        message: "O nó local não respondeu em 127.0.0.1:8545. Inicie-o com npm run local:node.",
      });
    }
  }

  // MetaMask: trocar de conta ou de rede reconecta.
  useEffect(() => {
    if (!window.ethereum || wallet?.mode !== "metamask") return;
    const reconnect = () => onConnectMetaMask();
    window.ethereum.on("accountsChanged", reconnect);
    window.ethereum.on("chainChanged", reconnect);
    return () => {
      window.ethereum.removeListener("accountsChanged", reconnect);
      window.ethereum.removeListener("chainChanged", reconnect);
    };
  }, [wallet?.mode]);

  // Cada bloco novo (de qualquer conta) recarrega as leituras.
  useEffect(() => {
    if (!wallet) return;
    const onBlock = () => setVersion((v) => v + 1);
    wallet.provider.on("block", onBlock);
    return () => wallet.provider.off("block", onBlock);
  }, [wallet]);

  // Dados gerais do Hub e relogio da cadeia (no local o tempo pode ser avancado).
  useEffect(() => {
    if (!hub) return setHubInfo(null);
    let active = true;
    (async () => {
      const [owner, config, accredited, block] = await Promise.all([
        hub.owner(),
        hub.config(),
        hub.isAccredited(wallet.account),
        wallet.provider.getBlock("latest"),
      ]);
      if (active) setHubInfo({ owner, config, accredited, chainTime: block.timestamp });
    })();
    return () => {
      active = false;
    };
  }, [hubAddress, wallet?.account, version]);

  // --- transacoes ---
  const send = useCallback(
    async (label, makeTx) => {
      setTx({ state: wallet?.mode === "metamask" ? "signing" : "pending", label });
      try {
        const sent = await makeTx();
        setTx({ state: "pending", label });
        await sent.wait();
        setTx({ state: "ok", label });
        setVersion((v) => v + 1);
        return true;
      } catch (err) {
        setTx({ state: "error", label, message: describeError(err) });
        return false;
      }
    },
    [wallet?.mode],
  );

  /// Rotulo de um endereco: "#3 0x1234…abcd" para contas do no local.
  const labelOf = useCallback(
    (address) => {
      const i = localAccounts.findIndex((a) => a.toLowerCase() === address?.toLowerCase());
      const shortAddr = address ? `${address.slice(0, 6)}…${address.slice(-4)}` : "—";
      return i >= 0 ? `#${i} ${shortAddr}` : shortAddr;
    },
    [localAccounts],
  );

  const app = hub && hubInfo && {
    hub,
    wallet,
    version,
    send,
    labelOf,
    ...hubInfo,
    isOwner: hubInfo.owner.toLowerCase() === wallet.account.toLowerCase(),
  };

  // Abas que a conta pode usar; uma aba indisponivel (ex.: trocou de conta) volta para Casos.
  const available = { casos: true, consultar: true, agencias: true, nova: Boolean(app?.accredited), admin: Boolean(app?.isOwner) };
  const current = available[view] ? view : "casos";

  return (
    <>
      <a className="skip-link" href="#conteudo" onClick={(e) => { e.preventDefault(); document.getElementById("conteudo")?.focus(); }}>
        Pular para o conteúdo
      </a>
      <header className="topbar">
        <div className="topbar-inner">
          <a className="brand" href="#casos" onClick={() => go("casos")}>
            Lastro <small>registro público de checagens</small>
          </a>
          <WalletBar
            wallet={wallet}
            localAccounts={localAccounts}
            onConnectMetaMask={onConnectMetaMask}
            onUseLocalAccount={onUseLocalAccount}
            accredited={hubInfo?.accredited}
            isOwner={app?.isOwner}
          />
        </div>
        <nav className="tabs" aria-label="Seções">
          {Object.entries(VIEWS)
            .filter(([key]) => available[key])
            .map(([key, label]) => (
              <a key={key} href={`#${key}`} className={key === current ? "active" : ""} aria-current={key === current ? "page" : undefined}>
                {label}
              </a>
            ))}
        </nav>
      </header>

      {app && wallet.chainId === LOCAL_CHAIN_ID && <TimeTravel chainTime={app.chainTime} onDone={() => setVersion((v) => v + 1)} />}

      <div className="layout">
        <main id="conteudo" tabIndex={-1}>
          <AlertsBanner feed={feed} onOpenCase={openCase} />
          {wallet && !hubAddress && (
            <p className="notice warning">
              O Lastro não está disponível na rede conectada ({networkName(wallet.chainId)}). Troque a carteira para a Sepolia.
            </p>
          )}

          {current === "casos" &&
            (app ? (
              <div className={`cases ${selectedCase ? "with-detail" : ""}`}>
                <CaseList app={app} selected={selectedCase} onSelect={setSelectedCase} />
                {selectedCase && <CaseDetail app={app} address={selectedCase} onClose={() => setSelectedCase(null)} />}
              </div>
            ) : (
              <ConnectPrompt onConnect={onConnectMetaMask} onConsult={() => go("consultar")} />
            ))}
          {current === "consultar" && (
            <ClaimTimeline
              hubAddress={timelineHubAddress}
              provider={timelineProvider}
              networkLabel={timelineNetworkLabel}
              deploymentBlock={timelineDeploymentBlock}
            />
          )}
          {current === "agencias" &&
            (app ? <AgencyTable app={app} /> : <ConnectPrompt onConnect={onConnectMetaMask} onConsult={() => go("consultar")} />)}
          {current === "nova" && app && <SubmitClaim app={app} onOpenCase={openCase} />}
          {current === "admin" && app && <OwnerPanel app={app} />}
        </main>

        <aside className="sidebar">
          <LiveFeedPanel feed={feed} networkLabel={timelineNetworkLabel} onOpenCase={openCase} />
        </aside>
      </div>

      <TxStatus tx={tx} onClose={() => setTx(null)} />
    </>
  );
}

/// Tela inicial sem carteira: o que o Lastro e e os dois caminhos possiveis.
function ConnectPrompt({ onConnect, onConsult }) {
  return (
    <section className="card intro">
      <h2>Checagens de fatos registradas na blockchain</h2>
      <p>
        Agências de checagem publicam vereditos sobre conteúdos da internet. Outras agências podem contestá-los, e um painel de
        revisão decide. Tudo fica registrado publicamente.
      </p>
      <div className="row">
        <button className="primary" onClick={onConnect}>
          Conectar carteira
        </button>
        <button className="ghost" onClick={onConsult}>
          Consultar uma URL sem conectar
        </button>
      </div>
    </section>
  );
}
