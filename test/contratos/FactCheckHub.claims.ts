import { expect } from "chai";
import { network } from "hardhat";
import { canonicalUrl } from "../../shared/canonical-url.js";
import { DEFAULT_CONFIG, deployHub } from "../helpers/fixtures.js";

// Submissao de alegacoes (o Hub como factory de ClaimCase) e paginacao das listas.
const { ethers, networkHelpers } = await network.create();
const { loadFixture } = networkHelpers;

const CID = "bafy-snapshot";
const hashOf = (url: string) => ethers.id(canonicalUrl(url));
const HASH = hashOf("https://exemplo.com.br/noticia?id=1");

/// Hub com uma agencia credenciada (agency); stranger nao e agencia.
async function hubComAgencia() {
  const ctx = await deployHub(ethers);
  const [agency, stranger] = ctx.others;
  await ctx.hub.accreditAgency(agency.address);
  return { ...ctx, agency, stranger };
}

describe("FactCheckHub · alegações e paginação", function () {
  it("submitClaim cria um ClaimCase por alegação (factory) e o registra em caseOf e na lista", async function () {
    const { hub, agency } = await loadFixture(hubComAgencia);

    // staticCall simula a chamada e devolve o endereco que o novo caso vai ter.
    const expected = await hub.connect(agency).submitClaim.staticCall(HASH, CID);
    await expect(hub.connect(agency).submitClaim(HASH, CID))
      .to.emit(hub, "ClaimSubmitted")
      .withArgs(HASH, expected, agency.address, CID);
    expect(await hub.caseOf(HASH)).to.equal(expected);

    const claim = await ethers.getContractAt("ClaimCase", expected);
    expect([
      await claim.hub(),
      await claim.author(),
      await claim.contentHash(),
      await claim.snapshotCid(),
    ]).to.deep.equal([await hub.getAddress(), agency.address, HASH, CID]);

    const outroHash = hashOf("https://exemplo.com/outra");
    await hub.connect(agency).submitClaim(outroHash, CID);
    const outro = await hub.caseOf(outroHash);
    expect(outro).to.not.equal(expected);
    expect(await hub.listCases(0n, 10n)).to.deep.equal([expected, outro]);
  });

  it("cada caso guarda a configuração vigente na criação (D06)", async function () {
    const { hub, agency } = await loadFixture(hubComAgencia);
    await hub.connect(agency).submitClaim(HASH, CID);
    await hub.setConfig({ ...DEFAULT_CONFIG, panelSize: 5n });

    const claim = await ethers.getContractAt("ClaimCase", await hub.caseOf(HASH));
    expect((await claim.config()).panelSize).to.equal(DEFAULT_CONFIG.panelSize);
  });

  it("submitClaim recusa quem não é agência ativa, hash zero e snapshot vazio", async function () {
    const { hub, agency, stranger } = await loadFixture(hubComAgencia);

    await expect(hub.connect(stranger).submitClaim(HASH, CID)).to.be.revertedWithCustomError(
      hub,
      "NotAccreditedAgency"
    );
    await expect(hub.connect(agency).submitClaim(ethers.ZeroHash, CID)).to.be.revertedWithCustomError(
      hub,
      "InvalidContentHash"
    );
    await expect(hub.connect(agency).submitClaim(HASH, "")).to.be.revertedWithCustomError(hub, "EmptySnapshotCid");
    await hub.revokeAgency(agency.address);
    await expect(hub.connect(agency).submitClaim(HASH, CID)).to.be.revertedWithCustomError(hub, "NotAccreditedAgency");
  });

  it("recusa alegação repetida, mesmo com outra grafia da URL, e informa o caso existente (D01)", async function () {
    const { hub, agency, stranger } = await loadFixture(hubComAgencia);
    await hub.connect(agency).submitClaim(HASH, CID);
    await hub.accreditAgency(stranger.address);

    const mesmaUrl = hashOf("HTTPS://www.exemplo.com.br/noticia/?id=1#comentarios");
    await expect(hub.connect(stranger).submitClaim(mesmaUrl, CID))
      .to.be.revertedWithCustomError(hub, "ClaimAlreadyExists")
      .withArgs(await hub.caseOf(HASH));
  });

  describe("paginação", function () {
    /// Hub com 5 agencias e 5 casos, todos submetidos pela primeira agencia.
    async function cincoDeCada() {
      const { hub, others } = await deployHub(ethers);
      const agencies = others.slice(0, 5).map((s) => s.address);
      for (const a of agencies) await hub.accreditAgency(a);
      const cases: string[] = [];
      for (let n = 0; n < 5; n++) {
        const hash = hashOf(`https://exemplo.com/noticia-${n}`);
        await hub.connect(others[0]).submitClaim(hash, CID);
        cases.push(await hub.caseOf(hash));
      }
      return { hub, agencies, cases };
    }

    // As duas listas usam a mesma paginacao interna (_page); os mesmos cenarios valem para ambas.
    const LISTAS = [
      { nome: "listAgencies", count: "agenciesCount", itens: "agencies" },
      { nome: "listCases", count: "casesCount", itens: "cases" },
    ] as const;

    for (const lista of LISTAS) {
      it(`${lista.nome}: vazia, limit 0, offset além do fim, página do meio, última parcial e completa`, async function () {
        const { hub: vazio } = await deployHub(ethers);
        expect(await vazio[lista.count]()).to.equal(0n);
        expect(await vazio[lista.nome](0n, 10n)).to.deep.equal([]);

        const ctx = await loadFixture(cincoDeCada);
        const itens = ctx[lista.itens];
        const page = (offset: bigint, limit: bigint) => ctx.hub[lista.nome](offset, limit);
        expect(await ctx.hub[lista.count]()).to.equal(5n);
        expect(await page(0n, 0n)).to.deep.equal([]);
        expect(await page(5n, 10n)).to.deep.equal([]);
        expect(await page(1n, 2n)).to.deep.equal(itens.slice(1, 3));
        expect(await page(3n, 10n)).to.deep.equal(itens.slice(3));
        expect(await page(0n, ethers.MaxUint256)).to.deep.equal(itens);
      });
    }

    it("agência descredenciada continua na lista (D07)", async function () {
      const { hub, agencies } = await loadFixture(cincoDeCada);
      await hub.revokeAgency(agencies[2]);
      expect(await hub.listAgencies(0n, 5n)).to.deep.equal(agencies);
    });
  });
});
