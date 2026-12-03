import type { HardhatEthers } from "@nomicfoundation/hardhat-ethers/types";

// Configuracao padrao dos testes: janelas curtas, painel de 3 com quorum 2.
export const DEFAULT_CONFIG = {
  contestationWindow: 3_600n, // 1 h
  reviewWindow: 7_200n, // 2 h
  minStake: 10n ** 15n, // 0.001 ether
  panelSize: 3n,
  minVotes: 2n,
};

export type ConfigInput = typeof DEFAULT_CONFIG;

/// Implanta o Hub (dono = primeiro signer) com a configuracao informada.
export async function deployHub(ethers: HardhatEthers, config: ConfigInput = DEFAULT_CONFIG) {
  const [owner, ...others] = await ethers.getSigners();
  const hub = await ethers.deployContract("FactCheckHub", [config]);
  return { hub, owner, others };
}
