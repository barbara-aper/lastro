// Tudo o que a dApp sabe sobre a rede e os contratos: ABIs e enderecos gravados por
// scripts/deploy.ts, rotulos dos enums de Types.sol e as duas formas de conectar.
import { BrowserProvider, Contract, Interface, JsonRpcProvider } from "ethers";
import addresses from "../contracts/addresses.json";
import deploymentBlocks from "../contracts/deployment-blocks.json";
import hubArtifact from "../contracts/FactCheckHub.json";
import caseArtifact from "../contracts/ClaimCase.json";

export const LOCAL_CHAIN_ID = 31337;
export const LOCAL_RPC = "http://127.0.0.1:8545";
export const SEPOLIA_CHAIN_ID = 11155111;
export const SEPOLIA_READ_PROVIDER = new JsonRpcProvider("https://ethereum-sepolia-rpc.publicnode.com", SEPOLIA_CHAIN_ID);

// Mesma ordem dos enums de contracts/Types.sol.
export const VERDICTS = ["—", "Verdadeiro", "Falso", "Enganoso", "Fora de contexto", "Insustentável"];
export const STATES = ["Aberto", "Publicado", "Contestado", "Em revisão", "Finalizado"];
export const OUTCOMES = ["—", "Mantido", "Revertido", "Inconclusivo"];
export const State = { Open: 0, Published: 1, Contested: 2, InReview: 3, Finalized: 4 };

/// Endereco do Hub na rede informada (undefined se nao houver deploy nela).
export function hubAddressFor(chainId) {
  return addresses[String(chainId)];
}

export function hubDeploymentBlockFor(chainId) {
  return deploymentBlocks[String(chainId)] ?? 0;
}

export function hubContract(address, runner) {
  return new Contract(address, hubArtifact.abi, runner);
}

export function caseContract(address, runner) {
  return new Contract(address, caseArtifact.abi, runner);
}

/// Conecta pela MetaMask (pede permissao ao usuario).
export async function connectMetaMask() {
  if (!window.ethereum) throw new Error("MetaMask nao encontrada neste navegador.");
  const provider = new BrowserProvider(window.ethereum);
  await provider.send("eth_requestAccounts", []);
  return provider;
}

/// Conecta direto ao no local (contas do `npx hardhat node`, sem MetaMask). So para validacao.
export function connectLocalNode() {
  return new JsonRpcProvider(LOCAL_RPC, LOCAL_CHAIN_ID, { pollingInterval: 1000 });
}

/// Avanca o relogio do no local e mina um bloco (metodos de desenvolvimento do Hardhat).
export async function increaseLocalTime(seconds) {
  const provider = new JsonRpcProvider(LOCAL_RPC);
  await provider.send("evm_increaseTime", [seconds]);
  await provider.send("evm_mine", []);
}

// Erros dos dois contratos, para traduzir reverts em nomes legiveis.
const errorsInterface = new Interface([...hubArtifact.abi, ...caseArtifact.abi].filter((f) => f.type === "error"));

/// Mensagem curta para um erro de transacao: nome do erro customizado quando ha.
export function describeError(err) {
  if (err?.revert?.name) return `${err.revert.name}(${err.revert.args.join(", ")})`;
  const data = err?.data ?? err?.info?.error?.data?.data ?? err?.info?.error?.data;
  if (typeof data === "string" && data.startsWith("0x")) {
    const parsed = errorsInterface.parseError(data);
    if (parsed) return `${parsed.name}(${parsed.args.join(", ")})`;
  }
  if (err?.code === "ACTION_REJECTED") return "Transacao recusada na carteira.";
  return err?.shortMessage ?? err?.message ?? String(err);
}

/// Endereco abreviado (0x1234…abcd).
export function short(address) {
  return address ? `${address.slice(0, 6)}…${address.slice(-4)}` : "—";
}

/// Data e hora local de um timestamp em segundos (0 = "—").
export function formatTime(seconds) {
  return Number(seconds) === 0 ? "—" : new Date(Number(seconds) * 1000).toLocaleString("pt-BR");
}
