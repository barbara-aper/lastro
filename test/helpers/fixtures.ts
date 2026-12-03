import type { HardhatEthers } from "@nomicfoundation/hardhat-ethers/types";
import { expect } from "chai";

// Configuracao padrao dos testes do Hub: painel de 3 com quorum 2.
export const DEFAULT_CONFIG = {
  contestationWindow: 3_600n, // 1 h
  reviewWindow: 7_200n, // 2 h
  minStake: 10n ** 15n, // 0.001 ether
  panelSize: 3n,
  minVotes: 2n,
};

// Configuracao da demo na Sepolia (painel de 1), usada nos testes da dApp.
export const DEMO_CONFIG = {
  contestationWindow: 300n,
  reviewWindow: 600n,
  minStake: 10n ** 15n,
  panelSize: 1n,
  minVotes: 1n,
};

export type ConfigInput = typeof DEFAULT_CONFIG;

// Valores dos enums de contracts/Types.sol.
export const Verdict = { None: 0n, True: 1n, False: 2n, Misleading: 3n };
export const Outcome = { Upheld: 1n, Reverted: 2n, Inconclusive: 3n };

/// Implanta o Hub (dono = primeiro signer) com a configuracao informada.
export async function deployHub(ethers: HardhatEthers, config: ConfigInput = DEFAULT_CONFIG) {
  const [owner, ...others] = await ethers.getSigners();
  const hub = await ethers.deployContract("FactCheckHub", [config]);
  return { hub, owner, others };
}

/// Espera uma condicao assincrona da dApp (evento recebido por um listener), ate 3 s.
export async function waitFor(predicate: () => boolean, message: string) {
  const deadline = Date.now() + 3_000;
  while (!predicate() && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  expect(predicate()).to.equal(true, message);
}
