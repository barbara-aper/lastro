import assert from "node:assert/strict";
import hre from "hardhat";

// EIP-170: limite de 24 KB para o bytecode implantado de um contrato.
// O FactCheckHub embute o bytecode do ClaimCase (usa "new ClaimCase"), entao e o primeiro a estourar.
const MAX_DEPLOYED_BYTES = 24_576;

describe("Tamanho do bytecode (EIP-170)", function () {
  for (const name of ["FactCheckHub", "ClaimCase"]) {
    it(`${name} cabe no limite de 24 KB`, async function () {
      const artifact = await hre.artifacts.readArtifact(name);
      const size = (artifact.deployedBytecode.length - 2) / 2;
      assert.ok(size > 0, `${name} sem bytecode`);
      assert.ok(size <= MAX_DEPLOYED_BYTES, `${name} tem ${size} bytes (limite ${MAX_DEPLOYED_BYTES})`);
    });
  }
});
