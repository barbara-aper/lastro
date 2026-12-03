// Bancada do Lastro (Etapa V, D26): conecta a carteira, le o Hub e mostra as telas.
// Toda escrita passa por `send`, que acompanha a transacao e recarrega as leituras.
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
import { LiveFeed } from "./components/LiveFeed.jsx";

export function App() {
  const [wallet, setWallet] = useState(null); // { provider, signer, account, chainId, mode }
  const [localAccounts, setLocalAccounts] = useState([]); // contas do no local, na ordem #0, #1...
  const [hubInfo, setHubInfo] = useState(null); // { owner, config, accredited, chainTime }
  const [version, setVersion] = useState(0); // muda a cada bloco novo: forca as leituras a recarregar
  const [tx, setTx] = useState(null); // { state: "pending" | "ok" | "error", message }
  const [selectedCase, setSelectedCase] = useState(null);

  const hubAddress = wallet && hubAddressFor(wallet.chainId);
  const hub = hubAddress ? hubContract(hubAddress, wallet.signer) : null;
  const localTimeline = wallet?.chainId === LOCAL_CHAIN_ID;
  const timelineChainId = localTimeline ? LOCAL_CHAIN_ID : SEPOLIA_CHAIN_ID;
  const timelineHubAddress = hubAddressFor(timelineChainId);
  const timelineDeploymentBlock = hubDeploymentBlockFor(timelineChainId);
  const timelineProvider = localTimeline ? wallet.provider : SEPOLIA_READ_PROVIDER;
  const timelineNetworkLabel = localTimeline ? "nó local" : "Sepolia";
  const alertAccount = wallet?.chainId === timelineChainId ? wallet.account : null;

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
      setTx({ state: "error", message: describeError(err) });
    }
  }

  async function onUseLocalAccount(index) {
    try {
      const provider = connectLocalNode();
      setLocalAccounts(await provider.send("eth_accounts", []));
      await connectWith(provider, "local", index);
    } catch {
      setTx({ state: "error", message: "No local nao respondeu em 127.0.0.1:8545 (rode npx hardhat node)." });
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
  const send = useCallback(async (label, makeTx) => {
    setTx({ state: "pending", message: `${label}: aguardando confirmacao...` });
    try {
      const sent = await makeTx();
      await sent.wait();
      setTx({ state: "ok", message: `${label}: confirmada.` });
      setVersion((v) => v + 1);
      return true;
    } catch (err) {
      setTx({ state: "error", message: `${label}: ${describeError(err)}` });
      return false;
    }
  }, []);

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

  return (
    <div className="page">
      <header>
        <h1>Lastro <small>registro público de checagens</small></h1>
        <WalletBar
          wallet={wallet}
          localAccounts={localAccounts}
          onConnectMetaMask={onConnectMetaMask}
          onUseLocalAccount={onUseLocalAccount}
          accredited={hubInfo?.accredited}
          isOwner={app?.isOwner}
        />
      </header>

      <TxStatus tx={tx} onClose={() => setTx(null)} />
      <ClaimTimeline
        hubAddress={timelineHubAddress}
        provider={timelineProvider}
        networkLabel={timelineNetworkLabel}
        deploymentBlock={timelineDeploymentBlock}
      />
      <LiveFeed
        hubAddress={timelineHubAddress}
        provider={timelineProvider}
        networkLabel={timelineNetworkLabel}
        account={alertAccount}
        onOpenCase={setSelectedCase}
      />

      {wallet && !hubAddress && (
        <p className="warning">
          Não há Hub implantado na rede {wallet.chainId}. Use o nó local (31337) ou a Sepolia (11155111).
        </p>
      )}

      {app && (
        <>
          {wallet.chainId === LOCAL_CHAIN_ID && <TimeTravel chainTime={app.chainTime} onDone={() => setVersion((v) => v + 1)} />}
          {app.isOwner && <OwnerPanel app={app} />}
          {app.accredited && <SubmitClaim app={app} onOpenCase={setSelectedCase} />}
          {selectedCase && <CaseDetail app={app} address={selectedCase} onClose={() => setSelectedCase(null)} />}
          <CaseList app={app} selected={selectedCase} onSelect={setSelectedCase} />
          <AgencyTable app={app} />
        </>
      )}
    </div>
  );
}
