// Tudo o que a dApp sabe sobre a rede e os contratos: ABIs e enderecos gravados por
// scripts/deploy.ts, rotulos dos enums de Types.sol e as duas formas de conectar.
import { BrowserProvider, Contract, Interface, JsonRpcProvider } from "ethers";
import addresses from "../contracts/addresses.json";
import deploymentBlocks from "../contracts/deployment-blocks.json";
import hubArtifact from "../contracts/FactCheckHub.json";
import caseArtifact from "../contracts/ClaimCase.json";
import { explainError } from "./errors.js";

export const LOCAL_CHAIN_ID = 31337;
export const LOCAL_RPC = "http://127.0.0.1:8545";
export const SEPOLIA_CHAIN_ID = 11155111;
export const SEPOLIA_READ_PROVIDER = new JsonRpcProvider("https://ethereum-sepolia-rpc.publicnode.com", SEPOLIA_CHAIN_ID);

export { OUTCOMES, STATES, VERDICTS } from "./labels.js";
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
  if (!window.ethereum) {
    throw Object.assign(new Error("MetaMask nao encontrada"), {
      userMessage: "Nenhuma carteira encontrada neste navegador. Instale a extensão MetaMask para conectar.",
    });
  }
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

/// Mensagem em portugues para um erro de transacao ou leitura (F41): decodifica o erro
/// customizado pela ABI dos dois contratos e traduz em lib/errors.js. O nome do erro e o erro
/// original ficam no console, para depuracao; a tela so mostra a frase (D34).
export function describeError(err) {
  const revert = decodeRevert(err);
  console.error(revert ? `Lastro: erro do contrato ${revert.name}` : "Lastro: erro", err);
  return explainError(err, revert);
}

/// Nome da rede para a tela.
export function networkName(chainId) {
  if (chainId === LOCAL_CHAIN_ID) return "Nó local";
  if (chainId === SEPOLIA_CHAIN_ID) return "Sepolia";
  return `Rede ${chainId}`;
}

function decodeRevert(err) {
  if (err?.revert?.name) return err.revert;
  const data = err?.data ?? err?.info?.error?.data?.data ?? err?.info?.error?.data;
  if (typeof data === "string" && data.startsWith("0x")) {
    try {
      return errorsInterface.parseError(data);
    } catch {
      return null;
    }
  }
  return null;
}

/// Endereco abreviado (0x1234…abcd).
export function short(address) {
  return address ? `${address.slice(0, 6)}…${address.slice(-4)}` : "—";
}

/// Data e hora local de um timestamp em segundos (0 = "—").
export function formatTime(seconds) {
  return Number(seconds) === 0 ? "—" : new Date(Number(seconds) * 1000).toLocaleString("pt-BR");
}
