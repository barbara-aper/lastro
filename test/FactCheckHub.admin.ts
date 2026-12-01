import { expect } from "chai";
import { network } from "hardhat";
import { DEFAULT_CONFIG, deployHub, type ConfigInput } from "./helpers/fixtures.js";

const { ethers, networkHelpers } = await network.create();

async function hubFixture() {
  return deployHub(ethers);
}

/// Hub com uma agencia ja credenciada (others[0]).
async function hubWithAgencyFixture() {
  const ctx = await deployHub(ethers);
  const agency = ctx.others[0];
  await ctx.hub.accreditAgency(agency.address);
  return { ...ctx, agency };
}

// Configuracoes que devem ser recusadas com InvalidConfig.
const INVALID_CONFIGS: Array<[string, ConfigInput]> = [
  ["contestationWindow = 0", { ...DEFAULT_CONFIG, contestationWindow: 0n }],
  ["reviewWindow = 0", { ...DEFAULT_CONFIG, reviewWindow: 0n }],
  ["panelSize = 0", { ...DEFAULT_CONFIG, panelSize: 0n, minVotes: 0n }],
  ["minVotes = 0", { ...DEFAULT_CONFIG, minVotes: 0n }],
  ["minVotes > panelSize", { ...DEFAULT_CONFIG, panelSize: 3n, minVotes: 4n }],
];

function expectConfig(actual: ConfigInput, expected: ConfigInput) {
  expect(actual.contestationWindow).to.equal(expected.contestationWindow);
  expect(actual.reviewWindow).to.equal(expected.reviewWindow);
  expect(actual.minStake).to.equal(expected.minStake);
  expect(actual.panelSize).to.equal(expected.panelSize);
  expect(actual.minVotes).to.equal(expected.minVotes);
}

describe("FactCheckHub - administracao (Etapa 1)", function () {
  describe("deploy", function () {
    it("define o dono como quem implantou e grava a configuracao", async function () {
      const { hub, owner } = await networkHelpers.loadFixture(hubFixture);
      expect(await hub.owner()).to.equal(owner.address);
      expectConfig(await hub.config(), DEFAULT_CONFIG);
    });

    for (const [label, cfg] of INVALID_CONFIGS) {
      it(`recusa configuracao invalida: ${label}`, async function () {
        const factory = await ethers.getContractFactory("FactCheckHub");
        await expect(ethers.deployContract("FactCheckHub", [cfg])).to.be.revertedWithCustomError(
          factory,
          "InvalidConfig",
        );
      });
    }

    it("aceita minVotes == panelSize e minStake = 0", async function () {
      const cfg = { ...DEFAULT_CONFIG, panelSize: 3n, minVotes: 3n, minStake: 0n };
      const hub = await ethers.deployContract("FactCheckHub", [cfg]);
      expectConfig(await hub.config(), cfg);
    });
  });

  describe("transferOwnership", function () {
    it("reverte NotOwner para quem nao e dono", async function () {
      const { hub, others } = await networkHelpers.loadFixture(hubFixture);
      await expect(hub.connect(others[0]).transferOwnership(others[0].address)).to.be.revertedWithCustomError(
        hub,
        "NotOwner",
      );
    });

    it("reverte ZeroAddress para o endereco zero", async function () {
      const { hub } = await networkHelpers.loadFixture(hubFixture);
      await expect(hub.transferOwnership(ethers.ZeroAddress)).to.be.revertedWithCustomError(hub, "ZeroAddress");
    });

    it("transfere, emite o evento e move o poder de administracao", async function () {
      const { hub, owner, others } = await networkHelpers.loadFixture(hubFixture);
      const newOwner = others[0];

      await expect(hub.transferOwnership(newOwner.address))
        .to.emit(hub, "OwnershipTransferred")
        .withArgs(owner.address, newOwner.address);
      expect(await hub.owner()).to.equal(newOwner.address);

      await expect(hub.accreditAgency(others[1].address)).to.be.revertedWithCustomError(hub, "NotOwner");
      await expect(hub.connect(newOwner).accreditAgency(others[1].address)).to.emit(hub, "AgencyAccredited");
    });
  });

  describe("accreditAgency", function () {
    it("reverte NotOwner para quem nao e dono", async function () {
      const { hub, others } = await networkHelpers.loadFixture(hubFixture);
      await expect(hub.connect(others[0]).accreditAgency(others[1].address)).to.be.revertedWithCustomError(
        hub,
        "NotOwner",
      );
    });

    it("reverte ZeroAddress para o endereco zero", async function () {
      const { hub } = await networkHelpers.loadFixture(hubFixture);
      await expect(hub.accreditAgency(ethers.ZeroAddress)).to.be.revertedWithCustomError(hub, "ZeroAddress");
    });

    it("reverte AlreadyAccredited para agencia ja credenciada", async function () {
      const { hub, agency } = await networkHelpers.loadFixture(hubWithAgencyFixture);
      await expect(hub.accreditAgency(agency.address)).to.be.revertedWithCustomError(hub, "AlreadyAccredited");
    });

    it("no primeiro credenciamento grava data, reputacao inicial e emite os dois eventos", async function () {
      const { hub, others } = await networkHelpers.loadFixture(hubFixture);
      const agency = others[0];
      const initial = await hub.INITIAL_REPUTATION();

      const tx = hub.accreditAgency(agency.address);
      await expect(tx).to.emit(hub, "AgencyAccredited").withArgs(agency.address);
      await expect(tx).to.emit(hub, "ReputationUpdated").withArgs(agency.address, initial);

      const info = await hub.getAgency(agency.address);
      expect(info.accredited).to.equal(true);
      expect(info.accreditedAt).to.equal(BigInt(await networkHelpers.time.latest()));
      expect(info.reputation).to.equal(100n);
      expect(initial).to.equal(100n);
      expect(await hub.isAccredited(agency.address)).to.equal(true);
    });

    it("recredenciamento preserva data e reputacao e nao emite ReputationUpdated", async function () {
      const { hub, agency } = await networkHelpers.loadFixture(hubWithAgencyFixture);
      const before = await hub.getAgency(agency.address);

      await hub.revokeAgency(agency.address);
      await networkHelpers.time.increase(1_000);

      const tx = hub.accreditAgency(agency.address);
      await expect(tx).to.emit(hub, "AgencyAccredited").withArgs(agency.address);
      await expect(tx).to.not.emit(hub, "ReputationUpdated");

      const after = await hub.getAgency(agency.address);
      expect(after.accredited).to.equal(true);
      expect(after.accreditedAt).to.equal(before.accreditedAt);
      expect(after.reputation).to.equal(before.reputation);
    });
  });

  describe("revokeAgency", function () {
    it("reverte NotOwner para quem nao e dono", async function () {
      const { hub, agency, others } = await networkHelpers.loadFixture(hubWithAgencyFixture);
      await expect(hub.connect(others[1]).revokeAgency(agency.address)).to.be.revertedWithCustomError(
        hub,
        "NotOwner",
      );
    });

    it("reverte NotCurrentlyAccredited para agencia nunca credenciada", async function () {
      const { hub, others } = await networkHelpers.loadFixture(hubFixture);
      await expect(hub.revokeAgency(others[5].address)).to.be.revertedWithCustomError(hub, "NotCurrentlyAccredited");
    });

    it("reverte NotCurrentlyAccredited para agencia ja descredenciada", async function () {
      const { hub, agency } = await networkHelpers.loadFixture(hubWithAgencyFixture);
      await hub.revokeAgency(agency.address);
      await expect(hub.revokeAgency(agency.address)).to.be.revertedWithCustomError(hub, "NotCurrentlyAccredited");
    });

    it("descredencia, emite o evento e preserva o historico", async function () {
      const { hub, agency } = await networkHelpers.loadFixture(hubWithAgencyFixture);
      const before = await hub.getAgency(agency.address);

      await expect(hub.revokeAgency(agency.address)).to.emit(hub, "AgencyRevoked").withArgs(agency.address);

      expect(await hub.isAccredited(agency.address)).to.equal(false);
      const after = await hub.getAgency(agency.address);
      expect(after.accredited).to.equal(false);
      expect(after.accreditedAt).to.equal(before.accreditedAt);
      expect(after.reputation).to.equal(before.reputation);
    });
  });

  describe("setConfig", function () {
    const NEW_CONFIG: ConfigInput = {
      contestationWindow: 300n,
      reviewWindow: 600n,
      minStake: 2n * 10n ** 15n,
      panelSize: 5n,
      minVotes: 3n,
    };

    it("reverte NotOwner para quem nao e dono", async function () {
      const { hub, others } = await networkHelpers.loadFixture(hubFixture);
      await expect(hub.connect(others[0]).setConfig(NEW_CONFIG)).to.be.revertedWithCustomError(hub, "NotOwner");
    });

    for (const [label, cfg] of INVALID_CONFIGS) {
      it(`reverte InvalidConfig: ${label}`, async function () {
        const { hub } = await networkHelpers.loadFixture(hubFixture);
        await expect(hub.setConfig(cfg)).to.be.revertedWithCustomError(hub, "InvalidConfig");
      });
    }

    it("grava a nova configuracao e emite ConfigUpdated", async function () {
      const { hub } = await networkHelpers.loadFixture(hubFixture);
      await expect(hub.setConfig(NEW_CONFIG))
        .to.emit(hub, "ConfigUpdated")
        .withArgs([
          NEW_CONFIG.contestationWindow,
          NEW_CONFIG.reviewWindow,
          NEW_CONFIG.minStake,
          NEW_CONFIG.panelSize,
          NEW_CONFIG.minVotes,
        ]);
      expectConfig(await hub.config(), NEW_CONFIG);
    });
  });

  describe("modifiers onlyAccredited e caseExists", function () {
    const HASH = ethers.keccak256(ethers.toUtf8Bytes("https://exemplo.com/noticia"));

    it("submitClaim reverte NotAccreditedAgency para quem nao e agencia", async function () {
      const { hub, others } = await networkHelpers.loadFixture(hubFixture);
      await expect(hub.connect(others[0]).submitClaim(HASH, "bafy-cid")).to.be.revertedWithCustomError(
        hub,
        "NotAccreditedAgency",
      );
    });

    it("submitClaim reverte NotAccreditedAgency para agencia descredenciada", async function () {
      const { hub, agency } = await networkHelpers.loadFixture(hubWithAgencyFixture);
      await hub.revokeAgency(agency.address);
      await expect(hub.connect(agency).submitClaim(HASH, "bafy-cid")).to.be.revertedWithCustomError(
        hub,
        "NotAccreditedAgency",
      );
    });

    it("finalizeCase reverte ClaimNotFound para hash sem caso", async function () {
      const { hub } = await networkHelpers.loadFixture(hubFixture);
      await expect(hub.finalizeCase(HASH)).to.be.revertedWithCustomError(hub, "ClaimNotFound");
    });
  });
});
