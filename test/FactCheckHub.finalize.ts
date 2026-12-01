import { expect } from "chai";
import { network } from "hardhat";
import { canonicalUrl } from "../shared/canonical-url.js";
import { DEFAULT_CONFIG, deployHub } from "./helpers/fixtures.js";

// Integracao Hub <-> ClaimCase real (D20): reputacao, finalizeCase e caucao, ponta a ponta.
const { ethers, networkHelpers } = await network.create();
const { time } = networkHelpers;

// Valores dos enums de Types.sol.
const Verdict = { True: 1n, False: 2n, Misleading: 3n };
const Outcome = { Upheld: 1n, Reverted: 2n, Inconclusive: 3n };

const HASH = ethers.id(canonicalUrl("https://exemplo.com.br/noticia?id=1"));
const CID = "bafy-snapshot";
const REPORT = "bafy-relatorio";
const JUSTIFICATION = "bafy-justificativa";
// Caucao impar para testar o resto da divisao entre 2 revisores vencedores.
const STAKE = DEFAULT_CONFIG.minStake + 1n;

/// Hub (painel 3, quorum 2) com 5 agencias credenciadas e um caso com veredito True publicado.
/// Papeis: author publica, contestant contesta, r1..r3 formam o painel; outsider nao e agencia.
async function casoPublicadoFixture() {
  const { hub, owner, others } = await deployHub(ethers);
  const [author, contestant, r1, r2, r3, outsider] = others;
  for (const a of [author, contestant, r1, r2, r3]) await hub.accreditAgency(a.address);

  await hub.connect(author).submitClaim(HASH, CID);
  const claim = await ethers.getContractAt("ClaimCase", await hub.caseOf(HASH));
  await claim.connect(author).publishVerdict(Verdict.True, REPORT);

  return { hub, owner, claim, author, contestant, r1, r2, r3, outsider };
}

/// Caso contestado (caucao STAKE) com o painel completo (r1, r2, r3), pronto para votar.
async function casoEmRevisaoFixture() {
  const ctx = await casoPublicadoFixture();
  await ctx.claim.connect(ctx.contestant).contest(JUSTIFICATION, { value: STAKE });
  for (const r of [ctx.r1, ctx.r2, ctx.r3]) await ctx.claim.connect(r).joinPanel();
  return ctx;
}

type Esperado = Partial<{
  reputation: bigint;
  verdictsPublished: bigint;
  verdictsUpheld: bigint;
  verdictsReverted: bigint;
  reviewsDone: bigint;
  reviewsWithMajority: bigint;
}>;

/// Confere so os campos informados de getAgency.
async function expectAgency(hub: Awaited<ReturnType<typeof casoPublicadoFixture>>["hub"], agency: string, esperado: Esperado) {
  const info = await hub.getAgency(agency);
  for (const [campo, valor] of Object.entries(esperado)) {
    expect(info[campo as keyof Esperado], campo).to.equal(valor);
  }
}

describe("FactCheckHub - finalizacao e reputacao (Etapa 4+5)", function () {
  describe("finalizeCase", function () {
    it("reverte CaseNotFinalizable com o caso ainda em Open", async function () {
      const { hub, owner } = await deployHub(ethers);
      const author = (await ethers.getSigners())[1];
      await hub.connect(owner).accreditAgency(author.address);
      await hub.connect(author).submitClaim(HASH, CID);

      await expect(hub.finalizeCase(HASH)).to.be.revertedWithCustomError(hub, "CaseNotFinalizable");
    });

    it("reverte CaseNotFinalizable antes do fim da janela de contestacao", async function () {
      const { hub } = await networkHelpers.loadFixture(casoPublicadoFixture);
      await time.increase(DEFAULT_CONFIG.contestationWindow - 10n);
      await expect(hub.finalizeCase(HASH)).to.be.revertedWithCustomError(hub, "CaseNotFinalizable");
    });

    it("reverte CaseNotFinalizable em revisao antes do prazo e sem todos os votos", async function () {
      const { hub, claim, r1, r2 } = await networkHelpers.loadFixture(casoEmRevisaoFixture);
      await claim.connect(r1).castVote(Verdict.True);
      await claim.connect(r2).castVote(Verdict.True);
      await expect(hub.finalizeCase(HASH)).to.be.revertedWithCustomError(hub, "CaseNotFinalizable");
    });

    it("pode ser chamada por qualquer um e a segunda finalizacao falha", async function () {
      const { hub, claim, outsider } = await networkHelpers.loadFixture(casoPublicadoFixture);
      await time.increase(DEFAULT_CONFIG.contestationWindow);

      await hub.connect(outsider).finalizeCase(HASH);
      expect(await claim.state()).to.equal(4n); // Finalized

      await expect(hub.connect(outsider).finalizeCase(HASH)).to.be.revertedWithCustomError(
        hub,
        "CaseNotFinalizable",
      );
    });

    it("emite CaseFinalized, ReputationUpdated e StakeSettled na mesma transacao", async function () {
      const { hub, claim, author, contestant, r1, r2, r3 } =
        await networkHelpers.loadFixture(casoEmRevisaoFixture);
      await claim.connect(r1).castVote(Verdict.False);
      await claim.connect(r2).castVote(Verdict.False);
      await claim.connect(r3).castVote(Verdict.False); // painel completo: nao precisa esperar o prazo

      const tx = hub.finalizeCase(HASH);
      await expect(tx).to.emit(claim, "CaseFinalized").withArgs(HASH, Verdict.False, Outcome.Reverted);
      await expect(tx).to.emit(hub, "ReputationUpdated").withArgs(author.address, 80n);
      await expect(tx).to.emit(hub, "ReputationUpdated").withArgs(contestant.address, 108n);
      await expect(tx).to.emit(claim, "StakeSettled").withArgs(HASH, STAKE, Outcome.Reverted);
    });
  });

  describe("desfechos", function () {
    it("mantido sem contestacao: autor +2", async function () {
      const { hub, claim, author } = await networkHelpers.loadFixture(casoPublicadoFixture);
      await time.increase(DEFAULT_CONFIG.contestationWindow);

      await expect(hub.finalizeCase(HASH))
        .to.emit(hub, "ReputationUpdated")
        .withArgs(author.address, 102n);

      expect(await claim.outcome()).to.equal(Outcome.Upheld);
      expect(await claim.finalVerdict()).to.equal(Verdict.True);
      await expectAgency(hub, author.address, {
        reputation: 102n,
        verdictsPublished: 1n,
        verdictsUpheld: 1n,
        verdictsReverted: 0n,
      });
    });

    it("contestacao rejeitada: autor +5, contestante -5, maioria +3 e caucao dividida", async function () {
      const { hub, claim, author, contestant, r1, r2, r3 } =
        await networkHelpers.loadFixture(casoEmRevisaoFixture);
      await claim.connect(r1).castVote(Verdict.True);
      await claim.connect(r2).castVote(Verdict.True);
      await claim.connect(r3).castVote(Verdict.False);
      await hub.finalizeCase(HASH);

      expect(await claim.outcome()).to.equal(Outcome.Upheld);
      await expectAgency(hub, author.address, { reputation: 105n, verdictsPublished: 1n, verdictsUpheld: 1n });
      await expectAgency(hub, contestant.address, { reputation: 95n });
      for (const r of [r1, r2]) {
        await expectAgency(hub, r.address, { reputation: 103n, reviewsDone: 1n, reviewsWithMajority: 1n });
      }
      await expectAgency(hub, r3.address, { reputation: 100n, reviewsDone: 1n, reviewsWithMajority: 0n });

      // Caucao impar: metade para cada vencedor, o resto (1 wei) para o primeiro deles.
      const metade = STAKE / 2n;
      await expect(claim.connect(r1).withdraw()).to.changeEtherBalances(
        ethers,
        [r1, claim],
        [metade + 1n, -(metade + 1n)],
      );
      await expect(claim.connect(r2).withdraw()).to.changeEtherBalances(ethers, [r2, claim], [metade, -metade]);
      await expect(claim.connect(r3).withdraw()).to.be.revertedWithCustomError(claim, "NothingToWithdraw");
      await expect(claim.connect(contestant).withdraw()).to.be.revertedWithCustomError(
        claim,
        "NothingToWithdraw",
      );
    });

    it("revertido: autor -20, contestante +8, maioria +3 e caucao devolvida", async function () {
      const { hub, claim, author, contestant, r1, r2, r3 } =
        await networkHelpers.loadFixture(casoEmRevisaoFixture);
      await claim.connect(r1).castVote(Verdict.False);
      await claim.connect(r2).castVote(Verdict.Misleading);
      await claim.connect(r3).castVote(Verdict.False);
      await hub.finalizeCase(HASH);

      expect(await claim.outcome()).to.equal(Outcome.Reverted);
      expect(await claim.finalVerdict()).to.equal(Verdict.False);
      await expectAgency(hub, author.address, {
        reputation: 80n,
        verdictsPublished: 1n,
        verdictsUpheld: 0n,
        verdictsReverted: 1n,
      });
      await expectAgency(hub, contestant.address, { reputation: 108n });
      await expectAgency(hub, r1.address, { reputation: 103n, reviewsDone: 1n, reviewsWithMajority: 1n });
      await expectAgency(hub, r2.address, { reputation: 100n, reviewsDone: 1n, reviewsWithMajority: 0n });
      await expectAgency(hub, r3.address, { reputation: 103n, reviewsDone: 1n, reviewsWithMajority: 1n });

      await expect(claim.connect(contestant).withdraw()).to.changeEtherBalances(
        ethers,
        [contestant, claim],
        [STAKE, -STAKE],
      );
    });

    it("inconclusivo por falta de quorum: ninguem muda a reputacao e a caucao volta", async function () {
      const { hub, claim, author, contestant, r1, r2, r3 } =
        await networkHelpers.loadFixture(casoEmRevisaoFixture);
      await claim.connect(r1).castVote(Verdict.False); // 1 voto < minVotes (2)
      await time.increase(DEFAULT_CONFIG.reviewWindow);

      await expect(hub.finalizeCase(HASH)).to.not.emit(hub, "ReputationUpdated");
      expect(await claim.outcome()).to.equal(Outcome.Inconclusive);
      await expectAgency(hub, author.address, {
        reputation: 100n,
        verdictsPublished: 1n,
        verdictsUpheld: 0n,
        verdictsReverted: 0n,
      });
      await expectAgency(hub, contestant.address, { reputation: 100n });
      for (const r of [r1, r2, r3]) {
        await expectAgency(hub, r.address, { reputation: 100n, reviewsDone: 0n, reviewsWithMajority: 0n });
      }
      expect(await claim.credits(contestant.address)).to.equal(STAKE);
    });

    it("inconclusivo por empate: ninguem muda a reputacao e a caucao volta", async function () {
      const { hub, claim, author, contestant, r1, r2, r3 } =
        await networkHelpers.loadFixture(casoEmRevisaoFixture);
      await claim.connect(r1).castVote(Verdict.True);
      await claim.connect(r2).castVote(Verdict.False);
      await claim.connect(r3).castVote(Verdict.Misleading);

      await expect(hub.finalizeCase(HASH)).to.not.emit(hub, "ReputationUpdated");
      expect(await claim.outcome()).to.equal(Outcome.Inconclusive);
      await expectAgency(hub, author.address, { reputation: 100n, verdictsPublished: 1n });
      for (const r of [r1, r2, r3]) await expectAgency(hub, r.address, { reviewsDone: 0n });
      expect(await claim.credits(contestant.address)).to.equal(STAKE);
    });

    it("inconclusivo com painel incompleto no fim do prazo", async function () {
      const { hub, claim, contestant, r1 } = await networkHelpers.loadFixture(casoPublicadoFixture);
      await claim.connect(contestant).contest(JUSTIFICATION, { value: STAKE });
      await claim.connect(r1).joinPanel();
      await time.increase(DEFAULT_CONFIG.reviewWindow);

      await hub.finalizeCase(HASH);
      expect(await claim.outcome()).to.equal(Outcome.Inconclusive);
      expect(await claim.credits(contestant.address)).to.equal(STAKE);
    });

    it("revisor que nao votou nao conta reviewsDone (D14)", async function () {
      const { hub, claim, r1, r2, r3 } = await networkHelpers.loadFixture(casoEmRevisaoFixture);
      await claim.connect(r1).castVote(Verdict.True);
      await claim.connect(r2).castVote(Verdict.True); // quorum atingido; r3 nao vota
      await time.increase(DEFAULT_CONFIG.reviewWindow);
      await hub.finalizeCase(HASH);

      expect(await claim.outcome()).to.equal(Outcome.Upheld);
      await expectAgency(hub, r1.address, { reviewsDone: 1n, reviewsWithMajority: 1n });
      await expectAgency(hub, r3.address, { reputation: 100n, reviewsDone: 0n, reviewsWithMajority: 0n });
    });
  });

  describe("descredenciamento e historico (D07, D10)", function () {
    it("autor descredenciado antes de publicar nao publica", async function () {
      const { hub, owner, others } = await deployHub(ethers);
      const author = others[0];
      await hub.connect(owner).accreditAgency(author.address);
      await hub.connect(author).submitClaim(HASH, CID);
      const claim = await ethers.getContractAt("ClaimCase", await hub.caseOf(HASH));

      await hub.revokeAgency(author.address);
      await expect(claim.connect(author).publishVerdict(Verdict.True, REPORT)).to.be.revertedWithCustomError(
        claim,
        "NotAccredited",
      );
    });

    it("agencias revogadas no meio do caso ainda recebem os efeitos da finalizacao", async function () {
      const { hub, claim, author, r1, r2, r3 } = await networkHelpers.loadFixture(casoEmRevisaoFixture);
      await claim.connect(r1).castVote(Verdict.False);
      await hub.revokeAgency(r1.address); // revisor revogado depois de votar
      await hub.revokeAgency(author.address); // autor revogado com o caso em revisao

      // Revogado nao vota mais, mas os outros dois sim.
      await claim.connect(r2).castVote(Verdict.False);
      await claim.connect(r3).castVote(Verdict.True);
      await hub.finalizeCase(HASH);

      expect(await claim.outcome()).to.equal(Outcome.Reverted);
      await expectAgency(hub, author.address, { reputation: 80n, verdictsReverted: 1n });
      await expectAgency(hub, r1.address, { reputation: 103n, reviewsDone: 1n, reviewsWithMajority: 1n });
      expect(await hub.isAccredited(r1.address)).to.equal(false);
    });

    it("revisor revogado antes de votar nao vota e nao conta reviewsDone", async function () {
      const { hub, claim, r1, r2, r3 } = await networkHelpers.loadFixture(casoEmRevisaoFixture);
      await hub.revokeAgency(r1.address);
      await expect(claim.connect(r1).castVote(Verdict.True)).to.be.revertedWithCustomError(
        claim,
        "NotAccredited",
      );

      await claim.connect(r2).castVote(Verdict.True);
      await claim.connect(r3).castVote(Verdict.True);
      await time.increase(DEFAULT_CONFIG.reviewWindow);
      await hub.finalizeCase(HASH);

      await expectAgency(hub, r1.address, { reputation: 100n, reviewsDone: 0n });
      await expectAgency(hub, r2.address, { reputation: 103n, reviewsDone: 1n });
    });

    it("recredenciamento preserva reputacao diferente de 100 e o historico", async function () {
      const { hub, claim, author, r1, r2, r3 } = await networkHelpers.loadFixture(casoEmRevisaoFixture);
      await claim.connect(r1).castVote(Verdict.False);
      await claim.connect(r2).castVote(Verdict.False);
      await claim.connect(r3).castVote(Verdict.False);
      await hub.finalizeCase(HASH);
      await expectAgency(hub, author.address, { reputation: 80n });

      await hub.revokeAgency(author.address);
      await expect(hub.accreditAgency(author.address)).to.not.emit(hub, "ReputationUpdated");
      await expectAgency(hub, author.address, {
        reputation: 80n,
        verdictsPublished: 1n,
        verdictsReverted: 1n,
      });
    });

    it("reputacao pode ficar negativa", async function () {
      const { hub, owner, others } = await deployHub(ethers, { ...DEFAULT_CONFIG, panelSize: 1n, minVotes: 1n });
      const [author, contestant, reviewer] = others;
      for (const a of [author, contestant, reviewer]) await hub.connect(owner).accreditAgency(a.address);

      // 6 casos revertidos: 100 - 6 * 20 = -20.
      for (let n = 0; n < 6; n++) {
        const hash = ethers.id(canonicalUrl(`https://exemplo.com/falsa-${n}`));
        await hub.connect(author).submitClaim(hash, CID);
        const c = await ethers.getContractAt("ClaimCase", await hub.caseOf(hash));
        await c.connect(author).publishVerdict(Verdict.True, REPORT);
        await c.connect(contestant).contest(JUSTIFICATION, { value: STAKE });
        await c.connect(reviewer).joinPanel();
        await c.connect(reviewer).castVote(Verdict.False);
        await hub.finalizeCase(hash);
      }

      await expectAgency(hub, author.address, { reputation: -20n, verdictsPublished: 6n, verdictsReverted: 6n });
      await expectAgency(hub, contestant.address, { reputation: 148n });
      await expectAgency(hub, reviewer.address, { reputation: 118n, reviewsDone: 6n, reviewsWithMajority: 6n });
    });
  });
});
