import { expect } from "chai";
import { network } from "hardhat";
import { Verdict } from "../helpers/fixtures.js";

// Regras do ClaimCase isolado, etapa por etapa do ciclo de vida. O Hub e substituido pelo
// MockClaimCaseHub, que credencia agencias e chama finalize/settleStake. A apuracao dos votos, a
// reputacao e a divisao da caucao sao testadas com o Hub real em FactCheckHub.finalize.ts.
const { ethers, networkHelpers } = await network.create();
const { time, loadFixture } = networkHelpers;

const State = { Open: 0n, Published: 1n, Contested: 2n, InReview: 3n, Finalized: 4n };
// [contestationWindow, reviewWindow, minStake, panelSize, minVotes]
const CONFIG = [60n, 120n, 100n, 3n, 2n];
const STAKE = 100n;

/// Caso recem-criado. author, contestant e o painel (3 revisores) sao agencias credenciadas;
/// outsider nao e.
async function casoAberto() {
  const [, author, contestant, r1, r2, r3, outsider] = await ethers.getSigners();
  const hub = await ethers.deployContract("MockClaimCaseHub");
  const contentHash = ethers.id("https://exemplo.com/noticia");
  const claim = await ethers.deployContract("ClaimCase", [
    await hub.getAddress(),
    contentHash,
    "snapshot-cid",
    author.address,
    CONFIG,
  ]);
  for (const agency of [author, contestant, r1, r2, r3]) await hub.setAccredited(agency.address, true);
  return { hub, claim, contentHash, author, contestant, panel: [r1, r2, r3], outsider };
}

async function casoPublicado() {
  const ctx = await casoAberto();
  await ctx.claim.connect(ctx.author).publishVerdict(Verdict.True, "relatorio-cid");
  return ctx;
}

async function casoContestado() {
  const ctx = await casoPublicado();
  await ctx.claim.connect(ctx.contestant).contest("justificativa-cid", { value: STAKE });
  return ctx;
}

async function casoEmRevisao() {
  const ctx = await casoContestado();
  for (const reviewer of ctx.panel) await ctx.claim.connect(reviewer).joinPanel();
  return ctx;
}

describe("ClaimCase · regras de cada etapa", function () {
  it("nasce Open com os dados do construtor e o resumo zerado", async function () {
    const { hub, claim, contentHash, author, panel } = await loadFixture(casoAberto);

    expect(await claim.hub()).to.equal(await hub.getAddress());
    expect(await claim.config()).to.deep.equal(CONFIG);
    const s = await claim.getSummary();
    expect([s.claimCase, s.contentHash, s.author, s.snapshotCid]).to.deep.equal([
      await claim.getAddress(),
      contentHash,
      author.address,
      "snapshot-cid",
    ]);
    expect([s.state, s.originalVerdict, s.finalVerdict, s.outcome, s.stake]).to.deep.equal([0n, 0n, 0n, 0n, 0n]);
    expect([s.publishedAt, s.contestationEndsAt, s.reviewDeadline, s.panelCount, s.votesCast]).to.deep.equal([
      0n,
      0n,
      0n,
      0n,
      0n,
    ]);
    expect([s.contestant, s.reportCid, s.contestationCid]).to.deep.equal([ethers.ZeroAddress, "", ""]);
    expect(await claim.getPanel()).to.deep.equal([]);
    expect(await claim.voteOf(panel[0].address)).to.equal(Verdict.None);
  });

  it("publishVerdict: só a autora credenciada, com veredito e CID válidos, uma vez", async function () {
    const { hub, claim, contentHash, author, outsider } = await loadFixture(casoAberto);

    await expect(claim.connect(outsider).publishVerdict(Verdict.True, "relatorio-cid")).to.be.revertedWithCustomError(
      claim,
      "NotAuthor"
    );
    await expect(claim.connect(author).publishVerdict(Verdict.None, "relatorio-cid")).to.be.revertedWithCustomError(
      claim,
      "InvalidVerdict"
    );
    await expect(claim.connect(author).publishVerdict(Verdict.True, "")).to.be.revertedWithCustomError(
      claim,
      "EmptyCid"
    );
    await hub.setAccredited(author.address, false);
    await expect(claim.connect(author).publishVerdict(Verdict.True, "relatorio-cid")).to.be.revertedWithCustomError(
      claim,
      "NotAccredited"
    );
    await hub.setAccredited(author.address, true);

    await expect(claim.connect(author).publishVerdict(Verdict.True, "relatorio-cid"))
      .to.emit(claim, "VerdictPublished")
      .withArgs(contentHash, author.address, Verdict.True, "relatorio-cid");
    const s = await claim.getSummary();
    expect(s.state).to.equal(State.Published);
    expect(s.originalVerdict).to.equal(Verdict.True);
    expect(s.contestationEndsAt).to.equal(s.publishedAt + CONFIG[0]);

    await expect(claim.connect(author).publishVerdict(Verdict.False, "relatorio-cid"))
      .to.be.revertedWithCustomError(claim, "WrongState")
      .withArgs(State.Published);
  });

  it("contest recusa estado errado, não credenciada, a autora, caução ou CID inválidos e o fim da janela", async function () {
    const { claim, author, contestant, outsider } = await loadFixture(casoAberto);
    await expect(claim.connect(contestant).contest("justificativa-cid", { value: STAKE }))
      .to.be.revertedWithCustomError(claim, "WrongState")
      .withArgs(State.Open);

    await claim.connect(author).publishVerdict(Verdict.True, "relatorio-cid");
    await expect(claim.connect(outsider).contest("justificativa-cid", { value: STAKE })).to.be.revertedWithCustomError(
      claim,
      "NotAccredited"
    );
    await expect(claim.connect(author).contest("justificativa-cid", { value: STAKE })).to.be.revertedWithCustomError(
      claim,
      "AuthorNotAllowed"
    );
    await expect(
      claim.connect(contestant).contest("justificativa-cid", { value: STAKE - 1n })
    ).to.be.revertedWithCustomError(claim, "InsufficientStake");
    await expect(claim.connect(contestant).contest("", { value: STAKE })).to.be.revertedWithCustomError(
      claim,
      "EmptyCid"
    );

    // A janela fecha exatamente em publishedAt + contestationWindow.
    await time.setNextBlockTimestamp((await claim.publishedAt()) + CONFIG[0]);
    await expect(
      claim.connect(contestant).contest("justificativa-cid", { value: STAKE })
    ).to.be.revertedWithCustomError(claim, "ContestationWindowClosed");
  });

  it("contest registra contestante, caução e prazo de revisão", async function () {
    const { claim, contentHash, contestant } = await loadFixture(casoPublicado);

    const tx = claim.connect(contestant).contest("justificativa-cid", { value: 150n });
    await expect(tx)
      .to.emit(claim, "VerdictContested")
      .withArgs(contentHash, contestant.address, 150n, "justificativa-cid");
    await expect(tx).to.changeEtherBalance(ethers, claim, 150n);

    const s = await claim.getSummary();
    expect(s.state).to.equal(State.Contested);
    expect([s.contestant, s.stake, s.contestationCid]).to.deep.equal([contestant.address, 150n, "justificativa-cid"]);
    expect(s.reviewDeadline).to.equal(BigInt(await time.latest()) + CONFIG[1]);
  });

  it("joinPanel recusa estado errado, não credenciada, autora, contestante, repetição e o fim do prazo", async function () {
    const { claim, author, contestant, panel, outsider } = await loadFixture(casoPublicado);
    const [r1, r2, r3] = panel;
    await expect(claim.connect(r1).joinPanel())
      .to.be.revertedWithCustomError(claim, "WrongState")
      .withArgs(State.Published);

    await claim.connect(contestant).contest("justificativa-cid", { value: STAKE });
    await expect(claim.connect(outsider).joinPanel()).to.be.revertedWithCustomError(claim, "NotAccredited");
    await expect(claim.connect(author).joinPanel()).to.be.revertedWithCustomError(claim, "AuthorNotAllowed");
    await expect(claim.connect(contestant).joinPanel()).to.be.revertedWithCustomError(claim, "AuthorNotAllowed");
    await claim.connect(r1).joinPanel();
    await expect(claim.connect(r1).joinPanel()).to.be.revertedWithCustomError(claim, "AlreadyInPanel");
    await expect(claim.connect(r1).castVote(Verdict.True))
      .to.be.revertedWithCustomError(claim, "WrongState")
      .withArgs(State.Contested);

    // Ainda da para entrar um segundo antes do prazo; no prazo exato, nao.
    const deadline = await claim.reviewDeadline();
    await time.setNextBlockTimestamp(deadline - 1n);
    await claim.connect(r2).joinPanel();
    await time.setNextBlockTimestamp(deadline);
    await expect(claim.connect(r3).joinPanel()).to.be.revertedWithCustomError(claim, "ReviewDeadlinePassed");
  });

  it("joinPanel forma o painel e passa a InReview quando ele enche", async function () {
    const { hub, claim, contentHash, panel, outsider } = await loadFixture(casoContestado);

    for (const [i, reviewer] of panel.entries()) {
      await expect(claim.connect(reviewer).joinPanel())
        .to.emit(claim, "PanelJoined")
        .withArgs(contentHash, reviewer.address, i + 1);
      expect(await claim.state()).to.equal(i < panel.length - 1 ? State.Contested : State.InReview);
    }
    expect(await claim.getPanel()).to.deep.equal(panel.map((r) => r.address));

    await hub.setAccredited(outsider.address, true);
    await expect(claim.connect(outsider).joinPanel())
      .to.be.revertedWithCustomError(claim, "WrongState")
      .withArgs(State.InReview);
  });

  it("castVote aceita um voto válido por membro credenciado do painel", async function () {
    const { hub, claim, contentHash, panel, outsider } = await loadFixture(casoEmRevisao);
    const [r1, r2] = panel;

    await expect(claim.connect(outsider).castVote(Verdict.True)).to.be.revertedWithCustomError(claim, "NotPanelMember");
    await expect(claim.connect(r1).castVote(Verdict.None)).to.be.revertedWithCustomError(claim, "InvalidVerdict");
    await hub.setAccredited(r2.address, false);
    await expect(claim.connect(r2).castVote(Verdict.True)).to.be.revertedWithCustomError(claim, "NotAccredited");

    await expect(claim.connect(r1).castVote(Verdict.False))
      .to.emit(claim, "ReviewVoteCast")
      .withArgs(contentHash, r1.address, Verdict.False);
    await expect(claim.connect(r1).castVote(Verdict.True)).to.be.revertedWithCustomError(claim, "AlreadyVoted");
    expect(await claim.voteOf(r1.address)).to.equal(Verdict.False);
    expect(await claim.votesCast()).to.equal(1n);
  });

  it("canFinalize sem contestação: só quando a janela de contestação acaba", async function () {
    const { claim, author } = await loadFixture(casoAberto);
    expect(await claim.canFinalize()).to.equal(false);

    await claim.connect(author).publishVerdict(Verdict.True, "relatorio-cid");
    expect(await claim.canFinalize()).to.equal(false);
    await time.increaseTo((await claim.publishedAt()) + CONFIG[0]);
    expect(await claim.canFinalize()).to.equal(true);
  });

  it("canFinalize com contestação: no prazo de revisão ou quando todo o painel votou", async function () {
    const { claim, panel } = await loadFixture(casoContestado);
    expect(await claim.canFinalize()).to.equal(false);

    const snapshot = await networkHelpers.takeSnapshot();
    await time.increaseTo(await claim.reviewDeadline());
    expect(await claim.canFinalize(), "painel incompleto no prazo").to.equal(true);
    await snapshot.restore();

    for (const reviewer of panel) await claim.connect(reviewer).joinPanel();
    await claim.connect(panel[0]).castVote(Verdict.True);
    await claim.connect(panel[1]).castVote(Verdict.True);
    expect(await claim.canFinalize(), "quórum atingido, mas falta um voto").to.equal(false);
    await claim.connect(panel[2]).castVote(Verdict.True);
    expect(await claim.canFinalize(), "todos votaram").to.equal(true);
  });

  it("finalize e settleStake: só o Hub, só quando pode e uma única vez", async function () {
    const { hub, claim, outsider } = await loadFixture(casoPublicado);
    const address = await claim.getAddress();

    await expect(claim.connect(outsider).finalize()).to.be.revertedWithCustomError(claim, "NotHub");
    await expect(claim.connect(outsider).settleStake()).to.be.revertedWithCustomError(claim, "NotHub");
    await expect(hub.finalizeCase(address)).to.be.revertedWithCustomError(claim, "CannotFinalizeYet");
    await expect(hub.settleCaseStake(address)).to.be.revertedWithCustomError(claim, "WrongState");

    await time.increaseTo((await claim.publishedAt()) + CONFIG[0]);
    await hub.finalizeCase(address);
    expect(await claim.state()).to.equal(State.Finalized);
    await expect(hub.finalizeCase(address)).to.be.revertedWithCustomError(claim, "CannotFinalizeYet");
    await hub.settleCaseStake(address);
    await expect(hub.settleCaseStake(address)).to.be.revertedWithCustomError(claim, "AlreadySettled");
  });

  describe("saque (withdraw)", function () {
    /// Caso em que o contestante e o MaliciousContestant e tem a caucao a sacar (inconclusivo).
    async function casoComCaucaoDoMalicioso() {
      const ctx = await casoPublicado();
      const malicious = await ethers.deployContract("MaliciousContestant");
      await ctx.hub.setAccredited(await malicious.getAddress(), true);
      await malicious.contestCase(await ctx.claim.getAddress(), { value: STAKE });
      await time.increaseTo(await ctx.claim.reviewDeadline());
      await ctx.hub.finalizeCase(await ctx.claim.getAddress());
      await ctx.hub.settleCaseStake(await ctx.claim.getAddress());
      return { ...ctx, malicious };
    }

    it("recusa quem não tem crédito e mantém o crédito se o destinatário recusar o ETH", async function () {
      const { claim, malicious, outsider } = await loadFixture(casoComCaucaoDoMalicioso);

      await expect(claim.connect(outsider).withdraw()).to.be.revertedWithCustomError(claim, "NothingToWithdraw");
      await expect(malicious.withdrawFromCase(await claim.getAddress())).to.be.revertedWithCustomError(
        claim,
        "TransferFailed"
      );
      expect(await claim.credits(await malicious.getAddress())).to.equal(STAKE);
    });

    it("bloqueia a reentrância: o saque paga uma vez só", async function () {
      const { claim, malicious } = await loadFixture(casoComCaucaoDoMalicioso);
      await malicious.setReenter(true);

      await expect(malicious.withdrawFromCase(await claim.getAddress()))
        .to.emit(claim, "Withdrawn")
        .withArgs(await malicious.getAddress(), STAKE);
      expect(await malicious.reentryError()).to.equal(claim.interface.getError("ReentrantWithdrawal")!.selector);
      expect(await ethers.provider.getBalance(await malicious.getAddress())).to.equal(STAKE);
      expect(await claim.credits(await malicious.getAddress())).to.equal(0n);
    });
  });
});
