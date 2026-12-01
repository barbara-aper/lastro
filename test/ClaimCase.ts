import { expect } from "chai";
import { network } from "hardhat";

const { ethers, networkHelpers } = await network.create();

// Testes unitarios do ClaimCase isolado. O Hub e substituido pelo MockClaimCaseHub
// (test/MockClaimCaseHub.sol), que permite credenciar agencias e chamar finalize/settleStake.
// Valores dos enums: Verdict 0=None 1=True 2=False 3=Misleading; CaseState 0=Open 1=Published
// 2=Contested 3=InReview 4=Finalized; Outcome 1=Upheld 2=Reverted 3=Inconclusive.
describe("ClaimCase - ciclo de vida, apuracao e caucao", function () {
  async function implantarCaso() {
    const [, author, reviewer, other, reviewer2, reviewer3] = await ethers.getSigners();
    const hub = await ethers.deployContract("MockClaimCaseHub");
    await hub.waitForDeployment();
    const contentHash = ethers.keccak256(ethers.toUtf8Bytes("https://example.com/article"));
    const snapshotCid = "bafybeigdyrzt";
    // [contestationWindow, reviewWindow, minStake, panelSize, minVotes]
    const config = [60n, 120n, 100n, 3n, 2n];
    const claimCase = await ethers.deployContract("ClaimCase", [
      await hub.getAddress(),
      contentHash,
      snapshotCid,
      author.address,
      config,
    ]);
    // No fluxo real so agencia credenciada submete alegacao, entao o autor comeca credenciado.
    await hub.setAccredited(author.address, true);

    return {
      claimCase,
      hub,
      author,
      reviewer,
      other,
      reviewer2,
      reviewer3,
      contentHash,
      snapshotCid,
      config,
    };
  }

  // Veredito publicado e contestado por "reviewer" (que vira o contestante).
  async function prepararCasoContestado(stake = 100n) {
    const setup = await implantarCaso();
    await setup.claimCase.connect(setup.author).publishVerdict(1, "report-cid");
    await setup.hub.setAccredited(setup.reviewer.address, true);
    await setup.claimCase.connect(setup.reviewer).contest("reason-cid", { value: stake });
    return setup;
  }

  // Caso contestado com o painel completo (3 revisores), ja em InReview.
  async function preencherPainel(stake = 100n) {
    const setup = await prepararCasoContestado(stake);
    const panelReviewers = [setup.other, setup.reviewer2, setup.reviewer3];

    for (const reviewer of panelReviewers) {
      await setup.hub.setAccredited(reviewer.address, true);
      await setup.claimCase.connect(reviewer).joinPanel();
    }

    return { ...setup, panelReviewers };
  }

  async function votarNoPainel(
    setup: Awaited<ReturnType<typeof preencherPainel>>,
    votes: number[],
  ) {
    for (let i = 0; i < votes.length; i++) {
      await setup.claimCase.connect(setup.panelReviewers[i]).castVote(votes[i]);
    }
  }

  it("guarda os argumentos do construtor e comeca em Open", async function () {
    const { claimCase, hub, author, contentHash, snapshotCid, config } = await implantarCaso();

    expect(await claimCase.hub()).to.equal(await hub.getAddress());
    expect(await claimCase.contentHash()).to.equal(contentHash);
    expect(await claimCase.snapshotCid()).to.equal(snapshotCid);
    expect(await claimCase.author()).to.equal(author.address);
    expect(await claimCase.state()).to.equal(0n);
    expect(await claimCase.config()).to.deep.equal(config);
  });

  it("devolve painel vazio e None para quem nao votou", async function () {
    const { claimCase, reviewer } = await implantarCaso();

    expect(await claimCase.getPanel()).to.deep.equal([]);
    expect(await claimCase.voteOf(reviewer.address)).to.equal(0n);
  });

  it("devolve o resumo inicial completo", async function () {
    const { claimCase, author, contentHash, snapshotCid } = await implantarCaso();
    const summary = await claimCase.getSummary();

    expect(summary.claimCase).to.equal(await claimCase.getAddress());
    expect(summary.contentHash).to.equal(contentHash);
    expect(summary.author).to.equal(author.address);
    expect(summary.state).to.equal(0n);
    expect(summary.originalVerdict).to.equal(0n);
    expect(summary.finalVerdict).to.equal(0n);
    expect(summary.outcome).to.equal(0n);
    expect(summary.contestant).to.equal(ethers.ZeroAddress);
    expect(summary.stake).to.equal(0n);
    expect(summary.publishedAt).to.equal(0n);
    expect(summary.contestationEndsAt).to.equal(0n);
    expect(summary.reviewDeadline).to.equal(0n);
    expect(summary.panelCount).to.equal(0n);
    expect(summary.votesCast).to.equal(0n);
    expect(summary.snapshotCid).to.equal(snapshotCid);
    expect(summary.reportCid).to.equal("");
    expect(summary.contestationCid).to.equal("");
  });

  it("valida e publica o veredito do autor", async function () {
    const { claimCase, author, other, contentHash } = await implantarCaso();

    await expect(claimCase.connect(other).publishVerdict(1, "report-cid"))
      .to.be.revertedWithCustomError(claimCase, "NotAuthor");
    await expect(claimCase.connect(author).publishVerdict(0, "report-cid"))
      .to.be.revertedWithCustomError(claimCase, "InvalidVerdict");
    await expect(claimCase.connect(author).publishVerdict(1, ""))
      .to.be.revertedWithCustomError(claimCase, "EmptyCid");

    await expect(claimCase.connect(author).publishVerdict(1, "report-cid"))
      .to.emit(claimCase, "VerdictPublished")
      .withArgs(contentHash, author.address, 1n, "report-cid");

    const publishedAt = await claimCase.publishedAt();
    expect(await claimCase.originalVerdict()).to.equal(1n);
    expect(await claimCase.reportCid()).to.equal("report-cid");
    expect(await claimCase.state()).to.equal(1n);

    const summary = await claimCase.getSummary();
    expect(summary.contestationEndsAt).to.equal(publishedAt + 60n);
  });

  it("impede autor descredenciado de publicar o veredito", async function () {
    const { claimCase, hub, author } = await implantarCaso();
    await hub.setAccredited(author.address, false);

    await expect(claimCase.connect(author).publishVerdict(1, "report-cid"))
      .to.be.revertedWithCustomError(claimCase, "NotAccredited");
    expect(await claimCase.state()).to.equal(0n);
  });

  it("contestacao exige credenciamento, exclui o autor e confere o estado", async function () {
    const { claimCase, hub, author, reviewer } = await implantarCaso();

    await expect(claimCase.connect(reviewer).contest("reason-cid"))
      .to.be.revertedWithCustomError(claimCase, "NotAccredited");

    await expect(claimCase.connect(author).contest("reason-cid"))
      .to.be.revertedWithCustomError(claimCase, "AuthorNotAllowed");

    await hub.setAccredited(reviewer.address, true);
    await expect(claimCase.connect(reviewer).contest("reason-cid"))
      .to.be.revertedWithCustomError(claimCase, "WrongState")
      .withArgs(0n);
  });

  it("aceita contestacao valida e registra caucao e prazo de revisao", async function () {
    const { claimCase, hub, author, reviewer, contentHash } = await implantarCaso();
    await claimCase.connect(author).publishVerdict(1, "report-cid");
    await hub.setAccredited(reviewer.address, true);

    await expect(claimCase.connect(reviewer).contest("reason-cid", { value: 99n }))
      .to.be.revertedWithCustomError(claimCase, "InsufficientStake");
    await expect(claimCase.connect(reviewer).contest("", { value: 100n }))
      .to.be.revertedWithCustomError(claimCase, "EmptyCid");

    const transaction = await claimCase.connect(reviewer).contest("reason-cid", { value: 150n });
    await expect(transaction)
      .to.emit(claimCase, "VerdictContested")
      .withArgs(contentHash, reviewer.address, 150n, "reason-cid");

    const receipt = await transaction.wait();
    const block = await ethers.provider.getBlock(receipt!.blockNumber);
    expect(await claimCase.contestant()).to.equal(reviewer.address);
    expect(await claimCase.stake()).to.equal(150n);
    expect(await claimCase.contestationCid()).to.equal("reason-cid");
    expect(await claimCase.reviewDeadline()).to.equal(BigInt(block!.timestamp) + 120n);
    expect(await claimCase.state()).to.equal(2n);
  });

  it("fecha a contestacao exatamente no fim da janela", async function () {
    const { claimCase, hub, author, reviewer } = await implantarCaso();
    await claimCase.connect(author).publishVerdict(1, "report-cid");
    await hub.setAccredited(reviewer.address, true);

    const contestationEndsAt = (await claimCase.publishedAt()) + 60n;
    await networkHelpers.time.setNextBlockTimestamp(Number(contestationEndsAt));

    await expect(claimCase.connect(reviewer).contest("reason-cid", { value: 100n }))
      .to.be.revertedWithCustomError(claimCase, "ContestationWindowClosed");
  });

  it("impede o contestante de entrar no painel", async function () {
    const { claimCase, hub, author, reviewer } = await implantarCaso();
    await claimCase.connect(author).publishVerdict(1, "report-cid");
    await hub.setAccredited(reviewer.address, true);
    await claimCase.connect(reviewer).contest("reason-cid", { value: 100n });

    await expect(claimCase.connect(reviewer).joinPanel())
      .to.be.revertedWithCustomError(claimCase, "AuthorNotAllowed");
  });

  it("permite formar o painel ate exatamente o prazo de revisao", async function () {
    const { claimCase, hub, author, reviewer, other } = await implantarCaso();
    await claimCase.connect(author).publishVerdict(1, "report-cid");
    await hub.setAccredited(reviewer.address, true);
    await claimCase.connect(reviewer).contest("reason-cid", { value: 100n });
    await hub.setAccredited(other.address, true);

    const reviewDeadline = await claimCase.reviewDeadline();
    await networkHelpers.time.setNextBlockTimestamp(Number(reviewDeadline - 1n));
    await claimCase.connect(other).joinPanel();

    await networkHelpers.time.setNextBlockTimestamp(Number(reviewDeadline));
    await expect(claimCase.connect(other).joinPanel())
      .to.be.revertedWithCustomError(claimCase, "ReviewDeadlinePassed");
  });

  it("impede o autor de entrar no painel e confere o estado", async function () {
    const { claimCase, hub, author, reviewer } = await implantarCaso();

    await expect(claimCase.connect(author).joinPanel())
      .to.be.revertedWithCustomError(claimCase, "AuthorNotAllowed");

    await hub.setAccredited(reviewer.address, true);
    await expect(claimCase.connect(reviewer).joinPanel())
      .to.be.revertedWithCustomError(claimCase, "WrongState")
      .withArgs(0n);
  });

  it("restringe o voto aos membros do painel", async function () {
    const { claimCase, reviewer } = await implantarCaso();

    await expect(claimCase.connect(reviewer).castVote(1))
      .to.be.revertedWithCustomError(claimCase, "NotPanelMember");
  });

  it("so muda para InReview quando o painel enche", async function () {
    const { claimCase, hub, other, reviewer2, reviewer3 } = await prepararCasoContestado();
    const panelReviewers = [other, reviewer2, reviewer3];

    for (let i = 0; i < panelReviewers.length; i++) {
      const reviewer = panelReviewers[i];
      await hub.setAccredited(reviewer.address, true);

      await expect(claimCase.connect(reviewer).joinPanel())
        .to.emit(claimCase, "PanelJoined")
        .withArgs(await claimCase.contentHash(), reviewer.address, BigInt(i + 1));

      expect(await claimCase.isPanelMember(reviewer.address)).to.equal(true);
      expect(await claimCase.getPanel()).to.deep.equal(
        panelReviewers.slice(0, i + 1).map((member) => member.address),
      );

      if (i === 0) {
        await expect(claimCase.connect(reviewer).joinPanel())
          .to.be.revertedWithCustomError(claimCase, "AlreadyInPanel");
        await expect(claimCase.connect(reviewer).castVote(1))
          .to.be.revertedWithCustomError(claimCase, "WrongState")
          .withArgs(2n);
      }

      expect(await claimCase.state()).to.equal(i === 2 ? 3n : 2n);
    }
  });

  it("registra um voto valido por membro do painel", async function () {
    const { claimCase, contentHash, panelReviewers } = await preencherPainel();
    const [first, second, third] = panelReviewers;

    await expect(claimCase.connect(first).castVote(0))
      .to.be.revertedWithCustomError(claimCase, "InvalidVerdict");
    await expect(claimCase.connect(first).castVote(1))
      .to.emit(claimCase, "ReviewVoteCast")
      .withArgs(contentHash, first.address, 1n);
    await expect(claimCase.connect(first).castVote(2))
      .to.be.revertedWithCustomError(claimCase, "AlreadyVoted");

    await claimCase.connect(second).castVote(2);
    await claimCase.connect(third).castVote(2);

    expect(await claimCase.voteOf(first.address)).to.equal(1n);
    expect(await claimCase.voteOf(second.address)).to.equal(2n);
    expect(await claimCase.voteOf(third.address)).to.equal(2n);
    expect(await claimCase.votesCast()).to.equal(3n);
  });

  it("impede revisor descredenciado de votar", async function () {
    const { claimCase, hub, panelReviewers } = await preencherPainel();
    const [first] = panelReviewers;
    await hub.setAccredited(first.address, false);

    await expect(claimCase.connect(first).castVote(1))
      .to.be.revertedWithCustomError(claimCase, "NotAccredited");
    expect(await claimCase.votesCast()).to.equal(0n);
  });

  it("caso sem contestacao pode finalizar quando a janela acaba", async function () {
    const { claimCase, author } = await implantarCaso();
    expect(await claimCase.canFinalize()).to.equal(false);

    await claimCase.connect(author).publishVerdict(1, "report-cid");
    expect(await claimCase.canFinalize()).to.equal(false);

    const contestationEndsAt = (await claimCase.publishedAt()) + 60n;
    await networkHelpers.time.increaseTo(Number(contestationEndsAt));
    expect(await claimCase.canFinalize()).to.equal(true);
  });

  it("caso contestado com painel incompleto pode finalizar no prazo de revisao", async function () {
    const { claimCase } = await prepararCasoContestado();
    expect(await claimCase.canFinalize()).to.equal(false);

    await networkHelpers.time.increaseTo(Number(await claimCase.reviewDeadline()));
    expect(await claimCase.canFinalize()).to.equal(true);
  });

  it("caso em revisao pode finalizar quando todo o painel vota", async function () {
    const { claimCase, panelReviewers } = await preencherPainel();
    expect(await claimCase.canFinalize()).to.equal(false);

    for (const reviewer of panelReviewers) {
      await claimCase.connect(reviewer).castVote(1);
    }

    expect(await claimCase.canFinalize()).to.equal(true);
  });

  it("caso em revisao pode finalizar no prazo de revisao", async function () {
    const { claimCase } = await preencherPainel();
    expect(await claimCase.canFinalize()).to.equal(false);

    await networkHelpers.time.increaseTo(Number(await claimCase.reviewDeadline()));
    expect(await claimCase.canFinalize()).to.equal(true);
  });

  it("finaliza caso sem contestacao como mantido apos a janela", async function () {
    const { claimCase, hub, author, contentHash } = await implantarCaso();
    await claimCase.connect(author).publishVerdict(1, "report-cid");
    const claimCaseAddress = await claimCase.getAddress();

    await expect(hub.finalizeCase(claimCaseAddress))
      .to.be.revertedWithCustomError(claimCase, "CannotFinalizeYet");

    const contestationEndsAt = (await claimCase.publishedAt()) + 60n;
    await networkHelpers.time.increaseTo(Number(contestationEndsAt));
    await expect(hub.finalizeCase(claimCaseAddress))
      .to.emit(claimCase, "CaseFinalized")
      .withArgs(contentHash, 1n, 1n);

    expect(await claimCase.finalVerdict()).to.equal(1n);
    expect(await claimCase.outcome()).to.equal(1n);
    expect(await claimCase.state()).to.equal(4n);
    expect(await claimCase.canFinalize()).to.equal(false);
    await expect(hub.finalizeCase(claimCaseAddress))
      .to.be.revertedWithCustomError(claimCase, "CannotFinalizeYet");
  });

  it("revisao sem quorum termina inconclusiva", async function () {
    const setup = await preencherPainel();
    await votarNoPainel(setup, [2]);
    await networkHelpers.time.increaseTo(Number(await setup.claimCase.reviewDeadline()));

    await expect(setup.hub.finalizeCase(await setup.claimCase.getAddress()))
      .to.emit(setup.claimCase, "CaseFinalized")
      .withArgs(setup.contentHash, 1n, 3n);

    expect(await setup.claimCase.finalVerdict()).to.equal(1n);
    expect(await setup.claimCase.outcome()).to.equal(3n);
  });

  it("mantem o veredito original quando ele vence a votacao", async function () {
    const setup = await preencherPainel();
    await votarNoPainel(setup, [1, 1, 2]);

    await expect(setup.hub.finalizeCase(await setup.claimCase.getAddress()))
      .to.emit(setup.claimCase, "CaseFinalized")
      .withArgs(setup.contentHash, 1n, 1n);

    expect(await setup.claimCase.finalVerdict()).to.equal(1n);
    expect(await setup.claimCase.outcome()).to.equal(1n);
  });

  it("reverte o veredito original quando outro veredito vence", async function () {
    const setup = await preencherPainel();
    await votarNoPainel(setup, [2, 2, 1]);

    await expect(setup.hub.finalizeCase(await setup.claimCase.getAddress()))
      .to.emit(setup.claimCase, "CaseFinalized")
      .withArgs(setup.contentHash, 2n, 2n);

    expect(await setup.claimCase.finalVerdict()).to.equal(2n);
    expect(await setup.claimCase.outcome()).to.equal(2n);
  });

  it("mantem o veredito original quando ha empate no primeiro lugar", async function () {
    const setup = await preencherPainel();
    await votarNoPainel(setup, [1, 2, 3]);

    await expect(setup.hub.finalizeCase(await setup.claimCase.getAddress()))
      .to.emit(setup.claimCase, "CaseFinalized")
      .withArgs(setup.contentHash, 1n, 3n);

    expect(await setup.claimCase.finalVerdict()).to.equal(1n);
    expect(await setup.claimCase.outcome()).to.equal(3n);
  });

  it("liquida caso sem contestacao sem gerar creditos", async function () {
    const { claimCase, hub, author, contentHash } = await implantarCaso();
    await claimCase.connect(author).publishVerdict(1, "report-cid");
    await networkHelpers.time.increaseTo(
      Number((await claimCase.publishedAt()) + 60n),
    );
    await hub.finalizeCase(await claimCase.getAddress());

    await expect(hub.settleCaseStake(await claimCase.getAddress()))
      .to.emit(claimCase, "StakeSettled")
      .withArgs(contentHash, 0n, 1n);

    expect(await claimCase.stakeSettled()).to.equal(true);
    expect(await claimCase.credits(author.address)).to.equal(0n);
    expect(await ethers.provider.getBalance(await claimCase.getAddress())).to.equal(0n);
    await expect(hub.settleCaseStake(await claimCase.getAddress()))
      .to.be.revertedWithCustomError(claimCase, "AlreadySettled");
  });

  it("devolve a caucao ao contestante quando o resultado e revertido ou inconclusivo", async function () {
    const scenarios = [
      { votes: [2, 2, 1], expectedOutcome: 2n, finalizeAtDeadline: false }, // revertido
      { votes: [1], expectedOutcome: 3n, finalizeAtDeadline: true }, // sem quorum
      { votes: [1, 2, 3], expectedOutcome: 3n, finalizeAtDeadline: false }, // empate
    ];

    for (const scenario of scenarios) {
      const setup = await preencherPainel();
      await votarNoPainel(setup, scenario.votes);

      if (scenario.finalizeAtDeadline) {
        await networkHelpers.time.increaseTo(Number(await setup.claimCase.reviewDeadline()));
      }

      await setup.hub.finalizeCase(await setup.claimCase.getAddress());
      await expect(setup.hub.settleCaseStake(await setup.claimCase.getAddress()))
        .to.emit(setup.claimCase, "StakeSettled")
        .withArgs(setup.contentHash, 100n, scenario.expectedOutcome);

      expect(await setup.claimCase.credits(setup.reviewer.address)).to.equal(100n);
      expect(await setup.claimCase.credits(setup.panelReviewers[0].address)).to.equal(0n);
      expect(await ethers.provider.getBalance(await setup.claimCase.getAddress())).to.equal(100n);
    }
  });

  it("divide a caucao entre os revisores vencedores e da o resto ao primeiro", async function () {
    const setup = await preencherPainel(101n);
    await votarNoPainel(setup, [1, 1, 2]);
    await setup.hub.finalizeCase(await setup.claimCase.getAddress());

    await expect(setup.hub.settleCaseStake(await setup.claimCase.getAddress()))
      .to.emit(setup.claimCase, "StakeSettled")
      .withArgs(setup.contentHash, 101n, 1n);

    expect(await setup.claimCase.credits(setup.panelReviewers[0].address)).to.equal(51n);
    expect(await setup.claimCase.credits(setup.panelReviewers[1].address)).to.equal(50n);
    expect(await setup.claimCase.credits(setup.panelReviewers[2].address)).to.equal(0n);
    expect(await setup.claimCase.credits(setup.reviewer.address)).to.equal(0n);
  });

  it("saca os creditos e emite Withdrawn", async function () {
    const setup = await preencherPainel();
    const [first, second] = setup.panelReviewers;
    await votarNoPainel(setup, [1, 1, 2]);
    await setup.hub.finalizeCase(await setup.claimCase.getAddress());
    await setup.hub.settleCaseStake(await setup.claimCase.getAddress());

    await expect(setup.claimCase.connect(first).withdraw())
      .to.emit(setup.claimCase, "Withdrawn")
      .withArgs(first.address, 50n);
    expect(await setup.claimCase.credits(first.address)).to.equal(0n);

    await expect(setup.claimCase.connect(second).withdraw())
      .to.changeEtherBalance(ethers, second, 50n);
    expect(await setup.claimCase.credits(second.address)).to.equal(0n);
    expect(await ethers.provider.getBalance(await setup.claimCase.getAddress())).to.equal(0n);
  });

  it("recusa saque sem creditos e reverte se o destinatario rejeitar o ETH", async function () {
    const { claimCase, hub, author, reviewer } = await implantarCaso();
    await expect(claimCase.connect(reviewer).withdraw())
      .to.be.revertedWithCustomError(claimCase, "NothingToWithdraw");

    const rejectingReceiver = await ethers.deployContract("RejectingClaimCaseReceiver");
    await rejectingReceiver.waitForDeployment();
    const receiverAddress = await rejectingReceiver.getAddress();

    await claimCase.connect(author).publishVerdict(1, "report-cid");
    await hub.setAccredited(receiverAddress, true);
    await rejectingReceiver.contestCase(await claimCase.getAddress(), { value: 100n });
    await networkHelpers.time.increaseTo(Number(await claimCase.reviewDeadline()));
    await hub.finalizeCase(await claimCase.getAddress());
    await hub.settleCaseStake(await claimCase.getAddress());

    await expect(rejectingReceiver.withdrawFromCase(await claimCase.getAddress()))
      .to.be.revertedWithCustomError(claimCase, "TransferFailed");
    expect(await claimCase.credits(receiverAddress)).to.equal(100n);
  });

  it("restringe finalize e settleStake ao Hub", async function () {
    const { claimCase, other } = await implantarCaso();

    await expect(claimCase.connect(other).finalize())
      .to.be.revertedWithCustomError(claimCase, "NotHub");
    await expect(claimCase.connect(other).settleStake())
      .to.be.revertedWithCustomError(claimCase, "NotHub");
  });
});
