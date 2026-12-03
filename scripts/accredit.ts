// Credencia agencias no Hub ja implantado (endereco lido de frontend/src/contracts/addresses.json).
//
//   npx hardhat run scripts/accredit.ts --network localhost
//       sem AGENCIES: credencia as contas #1 a #5 do no local (a #0 e a dona)
//   AGENCIES=0xabc...,0xdef... npx hardhat run scripts/accredit.ts --network sepolia
//
// Quem ja esta credenciado e pulado; no fim, isAccredited e conferido para todos.
import { readFileSync } from "node:fs";
import path from "node:path";
import { network } from "hardhat";

const { ethers } = await network.create();
const { chainId } = await ethers.provider.getNetwork();

const addressesFile = path.join(import.meta.dirname, "..", "frontend", "src", "contracts", "addresses.json");
const hubAddress: string | undefined = JSON.parse(readFileSync(addressesFile, "utf8"))[chainId.toString()];
if (!hubAddress) throw new Error(`Nenhum Hub implantado na rede ${chainId}: rode scripts/deploy.ts antes.`);

const hub = await ethers.getContractAt("FactCheckHub", hubAddress);

let agencies: string[];
if (process.env.AGENCIES) {
  agencies = process.env.AGENCIES.split(",").map((a) => ethers.getAddress(a.trim()));
} else {
  const signers = await ethers.getSigners();
  agencies = signers.slice(1, 6).map((s) => s.address);
}

console.log(`Hub ${hubAddress} na rede ${chainId}`);
for (const agency of agencies) {
  if (await hub.isAccredited(agency)) {
    console.log(`  ${agency} ja credenciada`);
    continue;
  }
  const tx = await hub.accreditAgency(agency);
  await tx.wait();
  console.log(`  ${agency} credenciada`);
}

for (const agency of agencies) {
  if (!(await hub.isAccredited(agency))) throw new Error(`${agency} nao ficou credenciada`);
}
console.log(`${agencies.length} agencias conferidas com isAccredited.`);
