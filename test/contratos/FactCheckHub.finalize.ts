import { expect } from "chai";
import { network } from "hardhat";
import { canonicalUrl } from "../../shared/canonical-url.js";
import { DEFAULT_CONFIG, deployHub, Outcome, Verdict } from "../helpers/fixtures.js";

// Integracao Hub + ClaimCase real (D20): os quatro desfechos de um caso, a reputacao das
// agencias e a caucao, de ponta a ponta. Pontos de reputacao: FactCheckHub.sol (REP_*).
const { ethers, networkHelpers } = await network.create();
const { time, loadFixture } = networkHelpers;

const HASH = ethers.id(canonicalUrl("https://exemplo.com.br/noticia?id=1"));
const CID = "bafy-snapshot";
const REPORT = "bafy-relatorio";
const JUSTIFICATION = "bafy-justificativa";
// Caucao impar para testar o resto da divisao entre dois revisores vencedores.
const STAKE = DEFAULT_CONFIG.minStake + 1n;

/// Hub (painel 3, quorum 2) com 5 agencias e um caso com veredito True publicado pela autora.
/// contestant contesta e r1..r3 formam o painel; outsider nao e agencia.
async function casoPublicado() {
  const { hub, others } = await deployHub(ethers);
  const [author, contestant, r1, r2, r3, outsider] = others;
  for (const a of [author, contestant, r1, r2, r3]) await hub.accreditAgency(a.address);

  await hub.connect(author).submitClaim(HASH, CID);
  const claim = await ethers.getContractAt("ClaimCase", await hub.caseOf(HASH));
  await claim.connect(author).publishVerdict(Verdict.True, REPORT);
  return { hub, claim, author, contestant, r1, r2, r3, outsider };
}

/// Caso contestado com o painel completo, pronto para votar.
async function casoEmRevisao() {
  const ctx = await casoPublicado();
  await ctx.claim.connect(ctx.contestant).contest(JUSTIFICATION, { value: STAKE });
  for (const r of [ctx.r1, ctx.r2, ctx.r3]) await ctx.claim.connect(r).joinPanel();
  return ctx;
}

type Hub = Awaited<ReturnType<typeof casoPublicado>>["hub"];
type Campos = Partial<
  Record<
    "reputation" | "verdictsPublished" | "verdictsUpheld" | "verdictsReverted" | "reviewsDone" | "reviewsWithMajority",
    bigint
  >
>;

/// Confere so os campos informados de getAgency.
async function expectAgency(hub: Hub, agency: string, esperado: Campos) {
  const info = await hub.getAgency(agency);
  for (const [campo, valor] of Object.entries(esperado)) {
    expect(info[campo as keyof Campos], campo).to.equal(valor);
  }
}

describe("FactCheckHub · finalização, reputação e caução", function () {
  it("finalizeCase recusa caso inexistente e caso que ainda não pode ser finalizado", async function () {
    const { hub } = await loadFixture(casoPublicado);
    await expect(hub.finalizeCase(ethers.id("sem-caso"))).to.be.revertedWithCustomError(hub, "ClaimNotFound");
    await time.increase(DEFAULT_CONFIG.contestationWindow - 10n);
    await expect(hub.finalizeCase(HASH), "janela de contestação aberta").to.be.revertedWithCustomError(
      hub,
      "CaseNotFinalizable"
    );

    const revisao = await loadFixture(casoEmRevisao);
    await revisao.claim.connect(revisao.r1).castVote(Verdict.True);
    await revisao.claim.connect(revisao.r2).castVote(Verdict.True);
    await expect(revisao.hub.finalizeCase(HASH), "falta um voto e o prazo não acabou").to.be.revertedWithCustomError(
      revisao.hub,
      "CaseNotFinalizable"
    );
  });

  it("mantido sem contestação: qualquer conta finaliza, autora +2, uma única vez", async function () {
    const { hub, claim, author, outsider } = await loadFixture(casoPublicado);
    await time.increase(DEFAULT_CONFIG.contestationWindow);

    const tx = hub.connect(outsider).finalizeCase(HASH);
    await expect(tx).to.emit(claim, "CaseFinalized").withArgs(HASH, Verdict.True, Outcome.Upheld);
    await expect(tx).to.emit(hub, "ReputationUpdated").withArgs(author.address, 102n);
    await expect(tx).to.emit(claim, "StakeSettled").withArgs(HASH, 0n, Outcome.Upheld);
    await expectAgency(hub, author.address, { reputation: 102n, verdictsPublished: 1n, verdictsUpheld: 1n });

    await expect(hub.finalizeCase(HASH)).to.be.revertedWithCustomError(hub, "CaseNotFinalizable");
    await expect(claim.connect(author).withdraw()).to.be.revertedWithCustomError(claim, "NothingToWithdraw");
  });

  it("contestação rejeitada: autora +5, contestante −5, maioria +3 e caução dividida entre a maioria", async function () {
    const { hub, claim, author, contestant, r1, r2, r3 } = await loadFixture(casoEmRevisao);
    await claim.connect(r1).castVote(Verdict.True);
    await claim.connect(r2).castVote(Verdict.True);
    await claim.connect(r3).castVote(Verdict.False);
    await hub.finalizeCase(HASH);

    expect(await claim.outcome()).to.equal(Outcome.Upheld);
    await expectAgency(hub, author.address, { reputation: 105n, verdictsUpheld: 1n });
    await expectAgency(hub, contestant.address, { reputation: 95n });
    await expectAgency(hub, r1.address, { reputation: 103n, reviewsDone: 1n, reviewsWithMajority: 1n });
    await expectAgency(hub, r2.address, { reputation: 103n, reviewsDone: 1n, reviewsWithMajority: 1n });
    await expectAgency(hub, r3.address, { reputation: 100n, reviewsDone: 1n, reviewsWithMajority: 0n });

    // Metade para cada vencedor; o resto (1 wei) vai para o primeiro deles.
    const metade = STAKE / 2n;
    await expect(claim.connect(r1).withdraw())
      .to.emit(claim, "Withdrawn")
      .withArgs(r1.address, metade + 1n);
    await expect(claim.connect(r2).withdraw()).to.changeEtherBalances(ethers, [r2, claim], [metade, -metade]);
    await expect(claim.connect(r3).withdraw()).to.be.revertedWithCustomError(claim, "NothingToWithdraw");
    await expect(claim.connect(contestant).withdraw()).to.be.revertedWithCustomError(claim, "NothingToWithdraw");
  });

  it("revertido: autora −20, contestante +8, maioria +3 e caução devolvida, tudo na mesma transação", async function () {
    const { hub, claim, author, contestant, r1, r2, r3 } = await loadFixture(casoEmRevisao);
    await claim.connect(r1).castVote(Verdict.False);
    await claim.connect(r2).castVote(Verdict.Misleading);
    await claim.connect(r3).castVote(Verdict.False);

    const tx = hub.finalizeCase(HASH);
    await expect(tx).to.emit(claim, "CaseFinalized").withArgs(HASH, Verdict.False, Outcome.Reverted);
    await expect(tx).to.emit(hub, "ReputationUpdated").withArgs(author.address, 80n);
    await expect(tx).to.emit(hub, "ReputationUpdated").withArgs(contestant.address, 108n);
    await expect(tx).to.emit(claim, "StakeSettled").withArgs(HASH, STAKE, Outcome.Reverted);

    await expectAgency(hub, author.address, { verdictsUpheld: 0n, verdictsReverted: 1n });
    await expectAgency(hub, r1.address, { reputation: 103n, reviewsWithMajority: 1n });
    await expectAgency(hub, r2.address, { reputation: 100n, reviewsDone: 1n, reviewsWithMajority: 0n });
    await expectAgency(hub, r3.address, { reputation: 103n, reviewsWithMajority: 1n });
    await expect(claim.connect(contestant).withdraw()).to.changeEtherBalances(
      ethers,
      [contestant, claim],
      [STAKE, -STAKE]
    );
  });

  it("inconclusivo (sem quórum, empate ou painel incompleto): ninguém muda de reputação e a caução volta", async function () {
    const cenarios: Record<string, (ctx: Awaited<ReturnType<typeof casoPublicado>>) => Promise<void>> = {
      "sem quórum": async ({ claim, contestant, r1, r2, r3 }) => {
        await claim.connect(contestant).contest(JUSTIFICATION, { value: STAKE });
        for (const r of [r1, r2, r3]) await claim.connect(r).joinPanel();
        await claim.connect(r1).castVote(Verdict.False);
        await time.increase(DEFAULT_CONFIG.reviewWindow);
      },
      empate: async ({ claim, contestant, r1, r2, r3 }) => {
        await claim.connect(contestant).contest(JUSTIFICATION, { value: STAKE });
        for (const r of [r1, r2, r3]) await claim.connect(r).joinPanel();
        await claim.connect(r1).castVote(Verdict.True);
        await claim.connect(r2).castVote(Verdict.False);
        await claim.connect(r3).castVote(Verdict.Misleading);
      },
      "painel incompleto": async ({ claim, contestant, r1 }) => {
        await claim.connect(contestant).contest(JUSTIFICATION, { value: STAKE });
        await claim.connect(r1).joinPanel();
        await time.increase(DEFAULT_CONFIG.reviewWindow);
      },
    };

    for (const [nome, preparar] of Object.entries(cenarios)) {
      const ctx = await loadFixture(casoPublicado);
      await preparar(ctx);
      await expect(ctx.hub.finalizeCase(HASH), nome).to.not.emit(ctx.hub, "ReputationUpdated");
      expect(await ctx.claim.outcome(), nome).to.equal(Outcome.Inconclusive);
      expect(await ctx.claim.credits(ctx.contestant.address), nome).to.equal(STAKE);
      await expectAgency(ctx.hub, ctx.author.address, { reputation: 100n, verdictsPublished: 1n, verdictsUpheld: 0n });
      for (const r of [ctx.r1, ctx.r2, ctx.r3]) await expectAgency(ctx.hub, r.address, { reviewsDone: 0n });
    }
  });

  it("revisor que não votou não ganha pontos nem conta revisão (D14)", async function () {
    const { hub, claim, r1, r2, r3 } = await loadFixture(casoEmRevisao);
    await claim.connect(r1).castVote(Verdict.True);
    await claim.connect(r2).castVote(Verdict.True);
    await time.increase(DEFAULT_CONFIG.reviewWindow);
    await hub.finalizeCase(HASH);

    await expectAgency(hub, r1.address, { reviewsDone: 1n, reviewsWithMajority: 1n });
    await expectAgency(hub, r3.address, { reputation: 100n, reviewsDone: 0n, reviewsWithMajority: 0n });
  });

  it("agências descredenciadas no meio do caso ainda recebem os efeitos da finalização (D10)", async function () {
    const { hub, claim, author, r1, r2, r3 } = await loadFixture(casoEmRevisao);
    await claim.connect(r1).castVote(Verdict.False);
    await hub.revokeAgency(r1.address);
    await hub.revokeAgency(author.address);
    await claim.connect(r2).castVote(Verdict.False);
    await claim.connect(r3).castVote(Verdict.True);
    await hub.finalizeCase(HASH);

    expect(await claim.outcome()).to.equal(Outcome.Reverted);
    await expectAgency(hub, author.address, { reputation: 80n, verdictsReverted: 1n });
    await expectAgency(hub, r1.address, { reputation: 103n, reviewsDone: 1n, reviewsWithMajority: 1n });
  });

  it("recredenciar preserva reputação, data de credenciamento e histórico (D07)", async function () {
    const { hub, claim, author, r1, r2, r3 } = await loadFixture(casoEmRevisao);
    for (const r of [r1, r2, r3]) await claim.connect(r).castVote(Verdict.False);
    await hub.finalizeCase(HASH);
    const before = await hub.getAgency(author.address);

    await hub.revokeAgency(author.address);
    await time.increase(1_000);
    await expect(hub.accreditAgency(author.address)).to.not.emit(hub, "ReputationUpdated");
    await expectAgency(hub, author.address, { reputation: 80n, verdictsPublished: 1n, verdictsReverted: 1n });
    expect((await hub.getAgency(author.address)).accreditedAt).to.equal(before.accreditedAt);
  });

  it("reputação pode ficar negativa", async function () {
    const { hub, others } = await deployHub(ethers, { ...DEFAULT_CONFIG, panelSize: 1n, minVotes: 1n });
    const [author, contestant, reviewer] = others;
    for (const a of [author, contestant, reviewer]) await hub.accreditAgency(a.address);

    // Seis vereditos revertidos: 100 - 6 x 20 = -20.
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

    await expectAgency(hub, author.address, { reputation: -20n, verdictsReverted: 6n });
    await expectAgency(hub, contestant.address, { reputation: 148n });
    await expectAgency(hub, reviewer.address, { reputation: 118n, reviewsDone: 6n });
  });
});
