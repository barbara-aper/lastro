import { expect } from "chai";
import { network } from "hardhat";
import { canonicalUrl } from "../shared/canonical-url.js";
import { DEFAULT_CONFIG, deployHub } from "./helpers/fixtures.js";

const { ethers, networkHelpers } = await network.create();

const URL_NOTICIA = "https://exemplo.com.br/noticia?id=1";
const HASH = ethers.id(canonicalUrl(URL_NOTICIA));
const CID = "bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi";

/// Hub com uma agencia credenciada (others[0]); others[1] nunca foi credenciado.
async function hubFixture() {
  const ctx = await deployHub(ethers);
  const [agency, outsider] = ctx.others;
  await ctx.hub.accreditAgency(agency.address);
  return { ...ctx, agency, outsider };
}

/// Hash de uma URL de teste numero n (para criar varios casos).
function hashN(n: number) {
  return ethers.id(canonicalUrl(`https://exemplo.com/noticia-${n}`));
}

describe("FactCheckHub - alegacoes e paginacao (Etapa 2+3)", function () {
  describe("submitClaim", function () {
    it("cria o caso, registra em caseOf e na lista e emite ClaimSubmitted", async function () {
      const { hub, agency } = await networkHelpers.loadFixture(hubFixture);

      // staticCall simula a chamada e devolve o endereco que o caso vai ter.
      const expected = await hub.connect(agency).submitClaim.staticCall(HASH, CID);
      await expect(hub.connect(agency).submitClaim(HASH, CID))
        .to.emit(hub, "ClaimSubmitted")
        .withArgs(HASH, expected, agency.address, CID);

      expect(await hub.caseOf(HASH)).to.equal(expected);
      expect(await hub.casesCount()).to.equal(1n);
      expect(await hub.listCases(0n, 10n)).to.deep.equal([expected]);
    });

    it("cria um ClaimCase com hub, autor, hash, snapshot e configuracao corretos", async function () {
      const { hub, agency } = await networkHelpers.loadFixture(hubFixture);
      await hub.connect(agency).submitClaim(HASH, CID);
      const claim = await ethers.getContractAt("ClaimCase", await hub.caseOf(HASH));

      expect(await claim.hub()).to.equal(await hub.getAddress());
      expect(await claim.author()).to.equal(agency.address);
      expect(await claim.contentHash()).to.equal(HASH);
      expect(await claim.snapshotCid()).to.equal(CID);
      expect(await claim.state()).to.equal(0n); // Open

      const config = await claim.config();
      expect(config.contestationWindow).to.equal(DEFAULT_CONFIG.contestationWindow);
      expect(config.reviewWindow).to.equal(DEFAULT_CONFIG.reviewWindow);
      expect(config.minStake).to.equal(DEFAULT_CONFIG.minStake);
      expect(config.panelSize).to.equal(DEFAULT_CONFIG.panelSize);
      expect(config.minVotes).to.equal(DEFAULT_CONFIG.minVotes);
    });

    it("congela a configuracao: setConfig depois nao muda o caso ja criado (D06)", async function () {
      const { hub, agency } = await networkHelpers.loadFixture(hubFixture);
      await hub.connect(agency).submitClaim(HASH, CID);
      await hub.setConfig({ ...DEFAULT_CONFIG, panelSize: 5n });

      const claim = await ethers.getContractAt("ClaimCase", await hub.caseOf(HASH));
      expect((await claim.config()).panelSize).to.equal(DEFAULT_CONFIG.panelSize);
    });

    it("recusa quem nunca foi credenciado e agencia descredenciada", async function () {
      const { hub, agency, outsider } = await networkHelpers.loadFixture(hubFixture);
      await expect(hub.connect(outsider).submitClaim(HASH, CID)).to.be.revertedWithCustomError(
        hub,
        "NotAccreditedAgency",
      );

      await hub.revokeAgency(agency.address);
      await expect(hub.connect(agency).submitClaim(HASH, CID)).to.be.revertedWithCustomError(
        hub,
        "NotAccreditedAgency",
      );
    });

    it("recusa contentHash zero", async function () {
      const { hub, agency } = await networkHelpers.loadFixture(hubFixture);
      await expect(
        hub.connect(agency).submitClaim(ethers.ZeroHash, CID),
      ).to.be.revertedWithCustomError(hub, "InvalidContentHash");
    });

    it("recusa snapshotCid vazio", async function () {
      const { hub, agency } = await networkHelpers.loadFixture(hubFixture);
      await expect(hub.connect(agency).submitClaim(HASH, "")).to.be.revertedWithCustomError(
        hub,
        "EmptySnapshotCid",
      );
    });

    it("recusa alegacao repetida e informa o caso que ja existe (D01)", async function () {
      const { hub, agency, owner } = await networkHelpers.loadFixture(hubFixture);
      await hub.connect(agency).submitClaim(HASH, CID);
      const existing = await hub.caseOf(HASH);

      // Outra agencia, outra grafia da mesma URL: mesmo hash, mesmo bloqueio.
      const other = (await ethers.getSigners())[3];
      await hub.connect(owner).accreditAgency(other.address);
      const sameUrl = ethers.id(canonicalUrl("HTTPS://www.exemplo.com.br/noticia/?id=1#x"));

      await expect(hub.connect(other).submitClaim(sameUrl, CID))
        .to.be.revertedWithCustomError(hub, "ClaimAlreadyExists")
        .withArgs(existing);
    });

    it("cria um contrato diferente para cada alegacao", async function () {
      const { hub, agency } = await networkHelpers.loadFixture(hubFixture);
      await hub.connect(agency).submitClaim(hashN(1), CID);
      await hub.connect(agency).submitClaim(hashN(2), CID);

      const a = await hub.caseOf(hashN(1));
      const b = await hub.caseOf(hashN(2));
      expect(a).to.not.equal(b);
      expect(await hub.listCases(0n, 10n)).to.deep.equal([a, b]);
    });
  });

  // Mesmos cenarios para as duas listas (agencias e casos), com 5 itens.
  describe("paginacao", function () {
    /// Hub com 5 agencias credenciadas e 5 casos (todos submetidos pela primeira).
    async function cincoItensFixture() {
      const { hub, others } = await deployHub(ethers);
      const agencies = others.slice(0, 5).map((s) => s.address);
      for (const a of agencies) await hub.accreditAgency(a);

      const author = others[0];
      const cases: string[] = [];
      for (let n = 0; n < 5; n++) {
        await hub.connect(author).submitClaim(hashN(n), CID);
        cases.push(await hub.caseOf(hashN(n)));
      }
      return { hub, agencies, cases };
    }

    const LISTAS = [
      { nome: "agencias", count: "agenciesCount", list: "listAgencies", itens: "agencies" },
      { nome: "casos", count: "casesCount", list: "listCases", itens: "cases" },
    ] as const;

    for (const l of LISTAS) {
      describe(l.nome, function () {
        it("lista vazia devolve array vazio", async function () {
          const { hub } = await deployHub(ethers);
          expect(await hub[l.count]()).to.equal(0n);
          expect(await hub[l.list](0n, 10n)).to.deep.equal([]);
        });

        it("conta todos os itens", async function () {
          const ctx = await networkHelpers.loadFixture(cincoItensFixture);
          expect(await ctx.hub[l.count]()).to.equal(5n);
        });

        it("limit 0 devolve array vazio", async function () {
          const ctx = await networkHelpers.loadFixture(cincoItensFixture);
          expect(await ctx.hub[l.list](0n, 0n)).to.deep.equal([]);
        });

        it("offset no fim ou alem devolve array vazio", async function () {
          const ctx = await networkHelpers.loadFixture(cincoItensFixture);
          expect(await ctx.hub[l.list](5n, 10n)).to.deep.equal([]);
          expect(await ctx.hub[l.list](99n, 10n)).to.deep.equal([]);
        });

        it("pagina exata no meio da lista", async function () {
          const ctx = await networkHelpers.loadFixture(cincoItensFixture);
          expect(await ctx.hub[l.list](1n, 2n)).to.deep.equal(ctx[l.itens].slice(1, 3));
        });

        it("ultima pagina vem menor quando sobram menos itens que o limit", async function () {
          const ctx = await networkHelpers.loadFixture(cincoItensFixture);
          expect(await ctx.hub[l.list](3n, 10n)).to.deep.equal(ctx[l.itens].slice(3));
        });

        it("lista completa em uma pagina, na ordem de insercao", async function () {
          const ctx = await networkHelpers.loadFixture(cincoItensFixture);
          expect(await ctx.hub[l.list](0n, 5n)).to.deep.equal(ctx[l.itens]);
          expect(await ctx.hub[l.list](0n, ethers.MaxUint256)).to.deep.equal(ctx[l.itens]);
        });
      });
    }

    it("agencia descredenciada continua na lista (D07)", async function () {
      const ctx = await networkHelpers.loadFixture(cincoItensFixture);
      await ctx.hub.revokeAgency(ctx.agencies[2]);
      expect(await ctx.hub.agenciesCount()).to.equal(5n);
      expect(await ctx.hub.listAgencies(0n, 5n)).to.deep.equal(ctx.agencies);
    });
  });
});
