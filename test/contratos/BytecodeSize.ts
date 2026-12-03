import { expect } from "chai";
import hre from "hardhat";

// EIP-170: a rede recusa implantar contrato com mais de 24.576 bytes de bytecode. O Hub embute
// o bytecode do ClaimCase (usa "new ClaimCase"), entao e o primeiro a estourar.
// Pulado com --coverage: a instrumentacao da cobertura aumenta o bytecode.
const MAX_DEPLOYED_BYTES = 24_576;

describe("Tamanho do bytecode (EIP-170)", function () {
  it("FactCheckHub e ClaimCase cabem no limite de 24 KB", async function () {
    if (process.argv.includes("--coverage")) this.skip();
    for (const name of ["FactCheckHub", "ClaimCase"]) {
      const { deployedBytecode } = await hre.artifacts.readArtifact(name);
      const size = (deployedBytecode.length - 2) / 2;
      expect(size, name).to.be.greaterThan(0).and.at.most(MAX_DEPLOYED_BYTES);
    }
  });
});
