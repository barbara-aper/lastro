// Implanta o FactCheckHub e grava ABI e endereco para a dApp (molde do hardhat-boilerplate, D18).
//
//   npx hardhat node                                         # terminal 1: no local
//   npx hardhat run scripts/deploy.ts --network localhost    # terminal 2
//   npx hardhat run scripts/deploy.ts --network sepolia      # Etapa 6
//
// Saida em frontend/src/contracts/:
//   addresses.json     { "<chainId>": "<endereco do Hub>" } (um endereco por rede, mesclado)
//   FactCheckHub.json  ABI do Hub
//   ClaimCase.json     ABI do ClaimCase (a dApp le cada caso pelo endereco que o Hub devolve)
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { artifacts, network } from "hardhat";

const LOCAL_CHAIN_ID = 31337n;

// Configuracao do protocolo por rede. No local, painel de 3 com quorum 2 para os cenarios de
// empate e falta de quorum do roteiro; na Sepolia, a configuracao da demo (D17).
const CONFIGS = {
  local: {
    contestationWindow: 5n * 60n, // 5 min (a bancada tem botao de avancar o tempo)
    reviewWindow: 10n * 60n, // 10 min
    minStake: 10n ** 15n, // 0.001 ETH
    panelSize: 3n,
    minVotes: 2n,
  },
  demo: {
    contestationWindow: 5n * 60n,
    reviewWindow: 10n * 60n,
    minStake: 10n ** 15n,
    panelSize: 1n,
    minVotes: 1n,
  },
};

const { ethers } = await network.create();
const [deployer] = await ethers.getSigners();
const { chainId } = await ethers.provider.getNetwork();
const config = chainId === LOCAL_CHAIN_ID ? CONFIGS.local : CONFIGS.demo;

console.log(`Rede ${chainId}, implantando com ${deployer.address}`);
const hub = await ethers.deployContract("FactCheckHub", [config]);
await hub.waitForDeployment();
const hubAddress = await hub.getAddress();
const deploymentTx = hub.deploymentTransaction();
if (!deploymentTx) throw new Error("Transacao de deploy do FactCheckHub nao encontrada.");
const deploymentReceipt = await deploymentTx.wait();
if (!deploymentReceipt) throw new Error("Recibo do deploy do FactCheckHub nao encontrado.");
const deploymentBlock = deploymentReceipt.blockNumber;
console.log(`FactCheckHub implantado em ${hubAddress}`);
console.log(`Bloco de deploy: ${deploymentBlock}`);
console.log("Configuracao:", config);

await saveFrontendFiles(chainId.toString(), hubAddress, deploymentBlock);

async function saveFrontendFiles(chain: string, address: string, block: number) {
  const dir = path.join(import.meta.dirname, "..", "frontend", "src", "contracts");
  mkdirSync(dir, { recursive: true });

  const addressesFile = path.join(dir, "addresses.json");
  const addresses = existsSync(addressesFile) ? JSON.parse(readFileSync(addressesFile, "utf8")) : {};
  addresses[chain] = address;
  writeFileSync(addressesFile, JSON.stringify(addresses, null, 2) + "\n");

  const deploymentBlocksFile = path.join(dir, "deployment-blocks.json");
  const deploymentBlocks = existsSync(deploymentBlocksFile)
    ? JSON.parse(readFileSync(deploymentBlocksFile, "utf8"))
    : {};
  deploymentBlocks[chain] = block;
  writeFileSync(deploymentBlocksFile, JSON.stringify(deploymentBlocks, null, 2) + "\n");

  for (const name of ["FactCheckHub", "ClaimCase"]) {
    const { abi } = await artifacts.readArtifact(name);
    writeFileSync(path.join(dir, `${name}.json`), JSON.stringify({ abi }, null, 2) + "\n");
  }
  console.log(`ABI, endereco e bloco de deploy gravados em ${path.relative(process.cwd(), dir)}`);
}
