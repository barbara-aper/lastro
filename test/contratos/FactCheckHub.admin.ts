import { expect } from "chai";
import { network } from "hardhat";
import { DEFAULT_CONFIG, deployHub, type ConfigInput } from "../helpers/fixtures.js";

// Administracao do Hub: dono, configuracao e credenciamento de agencias.
const { ethers, networkHelpers } = await network.create();
const { loadFixture } = networkHelpers;

const NEW_CONFIG: ConfigInput = {
  contestationWindow: 300n,
  reviewWindow: 600n,
  minStake: 2n * 10n ** 15n,
  panelSize: 5n,
  minVotes: 3n,
};

const INVALID_CONFIGS: ConfigInput[] = [
  { ...DEFAULT_CONFIG, contestationWindow: 0n },
  { ...DEFAULT_CONFIG, reviewWindow: 0n },
  { ...DEFAULT_CONFIG, panelSize: 0n, minVotes: 0n },
  { ...DEFAULT_CONFIG, minVotes: 0n },
  { ...DEFAULT_CONFIG, panelSize: 3n, minVotes: 4n },
];

/// Hub com uma agencia credenciada (agency); stranger nao e agencia.
async function hubComAgencia() {
  const ctx = await deployHub(ethers);
  const [agency, stranger] = ctx.others;
  await ctx.hub.accreditAgency(agency.address);
  return { ...ctx, agency, stranger };
}

/// A configuracao como tupla, na ordem do struct Config.
const asTuple = (c: ConfigInput) => [c.contestationWindow, c.reviewWindow, c.minStake, c.panelSize, c.minVotes];

describe("FactCheckHub · administração", function () {
  it("o construtor define o dono e grava a configuração, aceitando quórum = painel e caução 0", async function () {
    const { hub, owner } = await loadFixture(hubComAgencia);
    expect(await hub.owner()).to.equal(owner.address);
    expect(await hub.config()).to.deep.equal(asTuple(DEFAULT_CONFIG));

    const limite = { ...DEFAULT_CONFIG, minVotes: DEFAULT_CONFIG.panelSize, minStake: 0n };
    const hubNoLimite = await ethers.deployContract("FactCheckHub", [limite]);
    expect(await hubNoLimite.config()).to.deep.equal(asTuple(limite));
  });

  it("recusa configuração inválida no construtor e no setConfig", async function () {
    const { hub } = await loadFixture(hubComAgencia);
    for (const config of INVALID_CONFIGS) {
      await expect(ethers.deployContract("FactCheckHub", [config])).to.be.revertedWithCustomError(hub, "InvalidConfig");
      await expect(hub.setConfig(config)).to.be.revertedWithCustomError(hub, "InvalidConfig");
    }
  });

  it("só o dono credencia, descredencia, configura e transfere a posse", async function () {
    const { hub, agency, stranger } = await loadFixture(hubComAgencia);
    const asStranger = hub.connect(stranger);

    await expect(asStranger.accreditAgency(stranger.address)).to.be.revertedWithCustomError(hub, "NotOwner");
    await expect(asStranger.revokeAgency(agency.address)).to.be.revertedWithCustomError(hub, "NotOwner");
    await expect(asStranger.setConfig(NEW_CONFIG)).to.be.revertedWithCustomError(hub, "NotOwner");
    await expect(asStranger.transferOwnership(stranger.address)).to.be.revertedWithCustomError(hub, "NotOwner");
  });

  it("transferOwnership move o poder de administração e recusa o endereço zero", async function () {
    const { hub, owner, stranger } = await loadFixture(hubComAgencia);
    await expect(hub.transferOwnership(ethers.ZeroAddress)).to.be.revertedWithCustomError(hub, "ZeroAddress");

    await expect(hub.transferOwnership(stranger.address))
      .to.emit(hub, "OwnershipTransferred")
      .withArgs(owner.address, stranger.address);
    await expect(hub.setConfig(NEW_CONFIG)).to.be.revertedWithCustomError(hub, "NotOwner");
    await expect(hub.connect(stranger).setConfig(NEW_CONFIG)).to.emit(hub, "ConfigUpdated");
  });

  it("accreditAgency grava data e reputação inicial 100; recusa endereço zero e agência já ativa", async function () {
    const { hub, stranger } = await loadFixture(hubComAgencia);
    await expect(hub.accreditAgency(ethers.ZeroAddress)).to.be.revertedWithCustomError(hub, "ZeroAddress");

    const tx = hub.accreditAgency(stranger.address);
    await expect(tx).to.emit(hub, "AgencyAccredited").withArgs(stranger.address);
    await expect(tx).to.emit(hub, "ReputationUpdated").withArgs(stranger.address, 100n);
    const info = await hub.getAgency(stranger.address);
    expect([info.accredited, info.reputation]).to.deep.equal([true, 100n]);
    expect(info.accreditedAt).to.equal(BigInt(await networkHelpers.time.latest()));

    await expect(hub.accreditAgency(stranger.address)).to.be.revertedWithCustomError(hub, "AlreadyAccredited");
  });

  it("revokeAgency descredencia preservando o histórico; recusa quem não está ativa", async function () {
    const { hub, agency, stranger } = await loadFixture(hubComAgencia);
    const before = await hub.getAgency(agency.address);

    await expect(hub.revokeAgency(agency.address)).to.emit(hub, "AgencyRevoked").withArgs(agency.address);
    expect(await hub.isAccredited(agency.address)).to.equal(false);
    const after = await hub.getAgency(agency.address);
    expect([after.accreditedAt, after.reputation]).to.deep.equal([before.accreditedAt, before.reputation]);

    await expect(hub.revokeAgency(agency.address)).to.be.revertedWithCustomError(hub, "NotCurrentlyAccredited");
    await expect(hub.revokeAgency(stranger.address)).to.be.revertedWithCustomError(hub, "NotCurrentlyAccredited");
  });

  it("setConfig grava a nova configuração e emite ConfigUpdated", async function () {
    const { hub } = await loadFixture(hubComAgencia);
    await expect(hub.setConfig(NEW_CONFIG)).to.emit(hub, "ConfigUpdated").withArgs(asTuple(NEW_CONFIG));
    expect(await hub.config()).to.deep.equal(asTuple(NEW_CONFIG));
  });
});
