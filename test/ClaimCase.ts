import { expect } from "chai";
import { network } from "hardhat";

const { ethers, networkHelpers } = await network.create();

describe("ClaimCase initialization and reads", function () {
  async function deployCase() {
    const [, author, reviewer, other, reviewer2, reviewer3] = await ethers.getSigners();
    const hub = await ethers.deployContract("MockClaimCaseHub");
    await hub.waitForDeployment();
    const contentHash = ethers.keccak256(ethers.toUtf8Bytes("https://example.com/article"));
    const snapshotCid = "bafybeigdyrzt";
    const config = [60n, 120n, 100n, 3n, 2n];
    const claimCase = await ethers.deployContract("ClaimCase", [
      await hub.getAddress(),
      contentHash,
      snapshotCid,
      author.address,
      config,
    ]);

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

  async function prepareContestedCase(stake = 100n) {
    const setup = await deployCase();
    await setup.claimCase.connect(setup.author).publishVerdict(1, "report-cid");
    await setup.hub.setAccredited(setup.reviewer.address, true);
    await setup.claimCase.connect(setup.reviewer).contest("reason-cid", { value: stake });
    return setup;
  }

  async function fillPanel(stake = 100n) {
    const setup = await prepareContestedCase(stake);
    const panelReviewers = [setup.other, setup.reviewer2, setup.reviewer3];

    for (const reviewer of panelReviewers) {
      await setup.hub.setAccredited(reviewer.address, true);
      await setup.claimCase.connect(reviewer).joinPanel();
    }

    return { ...setup, panelReviewers };
  }

  async function castPanelVotes(
    setup: Awaited<ReturnType<typeof fillPanel>>,
    votes: number[],
  ) {
    for (let i = 0; i < votes.length; i++) {
      await setup.claimCase.connect(setup.panelReviewers[i]).castVote(votes[i]);
    }
  }

  it("stores the constructor arguments and starts open", async function () {
    const { claimCase, hub, author, contentHash, snapshotCid, config } = await deployCase();

    expect(await claimCase.hub()).to.equal(await hub.getAddress());
    expect(await claimCase.contentHash()).to.equal(contentHash);
    expect(await claimCase.snapshotCid()).to.equal(snapshotCid);
    expect(await claimCase.author()).to.equal(author.address);
    expect(await claimCase.state()).to.equal(0n);
    expect(await claimCase.config()).to.deep.equal(config);
  });

  it("returns an empty panel and None for an address without a vote", async function () {
    const { claimCase, reviewer } = await deployCase();

    expect(await claimCase.getPanel()).to.deep.equal([]);
    expect(await claimCase.voteOf(reviewer.address)).to.equal(0n);
  });

  it("returns the complete initial summary", async function () {
    const { claimCase, author, contentHash, snapshotCid } = await deployCase();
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

  it("validates and publishes the author's verdict", async function () {
    const { claimCase, author, other, contentHash } = await deployCase();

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

  it("requires accreditation, excludes the author, and checks the expected state", async function () {
    const { claimCase, hub, author, reviewer } = await deployCase();

    await expect(claimCase.connect(reviewer).contest("reason-cid"))
      .to.be.revertedWithCustomError(claimCase, "NotAccredited");

    await hub.setAccredited(author.address, true);
    await expect(claimCase.connect(author).contest("reason-cid"))
      .to.be.revertedWithCustomError(claimCase, "AuthorNotAllowed");

    await hub.setAccredited(reviewer.address, true);
    await expect(claimCase.connect(reviewer).contest("reason-cid"))
      .to.be.revertedWithCustomError(claimCase, "WrongState")
      .withArgs(0n);
  });

  it("accepts a valid contest and records its stake and deadline", async function () {
    const { claimCase, hub, author, reviewer, contentHash } = await deployCase();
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

  it("closes contestation at the exact end of its window", async function () {
    const { claimCase, hub, author, reviewer } = await deployCase();
    await claimCase.connect(author).publishVerdict(1, "report-cid");
    await hub.setAccredited(reviewer.address, true);

    const contestationEndsAt = (await claimCase.publishedAt()) + 60n;
    await networkHelpers.time.setNextBlockTimestamp(Number(contestationEndsAt));

    await expect(claimCase.connect(reviewer).contest("reason-cid", { value: 100n }))
      .to.be.revertedWithCustomError(claimCase, "ContestationWindowClosed");
  });

  it("excludes the contestant from the panel", async function () {
    const { claimCase, hub, author, reviewer } = await deployCase();
    await claimCase.connect(author).publishVerdict(1, "report-cid");
    await hub.setAccredited(reviewer.address, true);
    await claimCase.connect(reviewer).contest("reason-cid", { value: 100n });

    await expect(claimCase.connect(reviewer).joinPanel())
      .to.be.revertedWithCustomError(claimCase, "AuthorNotAllowed");
  });

  it("allows panel formation until the exact review deadline", async function () {
    const { claimCase, hub, author, reviewer, other } = await deployCase();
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

  it("excludes the author from the panel and checks its state", async function () {
    const { claimCase, hub, author, reviewer } = await deployCase();

    await hub.setAccredited(author.address, true);
    await expect(claimCase.connect(author).joinPanel())
      .to.be.revertedWithCustomError(claimCase, "AuthorNotAllowed");

    await hub.setAccredited(reviewer.address, true);
    await expect(claimCase.connect(reviewer).joinPanel())
      .to.be.revertedWithCustomError(claimCase, "WrongState")
      .withArgs(0n);
  });

  it("restricts voting to panel members", async function () {
    const { claimCase, reviewer } = await deployCase();

    await expect(claimCase.connect(reviewer).castVote(1))
      .to.be.revertedWithCustomError(claimCase, "NotPanelMember");
  });

  it("fills the panel before changing to InReview", async function () {
    const { claimCase, hub, other, reviewer2, reviewer3 } = await prepareContestedCase();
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

  it("records one valid vote per panel member", async function () {
    const { claimCase, contentHash, panelReviewers } = await fillPanel();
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

  it("allows an uncontested case to finalize when the contestation window ends", async function () {
    const { claimCase, author } = await deployCase();
    expect(await claimCase.canFinalize()).to.equal(false);

    await claimCase.connect(author).publishVerdict(1, "report-cid");
    expect(await claimCase.canFinalize()).to.equal(false);

    const contestationEndsAt = (await claimCase.publishedAt()) + 60n;
    await networkHelpers.time.increaseTo(Number(contestationEndsAt));
    expect(await claimCase.canFinalize()).to.equal(true);
  });

  it("allows an unfilled contested panel to finalize at the review deadline", async function () {
    const { claimCase } = await prepareContestedCase();
    expect(await claimCase.canFinalize()).to.equal(false);

    await networkHelpers.time.increaseTo(Number(await claimCase.reviewDeadline()));
    expect(await claimCase.canFinalize()).to.equal(true);
  });

  it("allows an in-review case to finalize after every panel member votes", async function () {
    const { claimCase, panelReviewers } = await fillPanel();
    expect(await claimCase.canFinalize()).to.equal(false);

    for (const reviewer of panelReviewers) {
      await claimCase.connect(reviewer).castVote(1);
    }

    expect(await claimCase.canFinalize()).to.equal(true);
  });

  it("allows an in-review case to finalize at the review deadline", async function () {
    const { claimCase } = await fillPanel();
    expect(await claimCase.canFinalize()).to.equal(false);

    await networkHelpers.time.increaseTo(Number(await claimCase.reviewDeadline()));
    expect(await claimCase.canFinalize()).to.equal(true);
  });

  it("finalizes an uncontested case as upheld after the contestation window", async function () {
    const { claimCase, hub, author, contentHash } = await deployCase();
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

  it("finalizes below-quorum review as inconclusive", async function () {
    const setup = await fillPanel();
    await castPanelVotes(setup, [2]);
    await networkHelpers.time.increaseTo(Number(await setup.claimCase.reviewDeadline()));

    await expect(setup.hub.finalizeCase(await setup.claimCase.getAddress()))
      .to.emit(setup.claimCase, "CaseFinalized")
      .withArgs(setup.contentHash, 1n, 3n);

    expect(await setup.claimCase.finalVerdict()).to.equal(1n);
    expect(await setup.claimCase.outcome()).to.equal(3n);
  });

  it("upholds the original verdict when it wins the review vote", async function () {
    const setup = await fillPanel();
    await castPanelVotes(setup, [1, 1, 2]);

    await expect(setup.hub.finalizeCase(await setup.claimCase.getAddress()))
      .to.emit(setup.claimCase, "CaseFinalized")
      .withArgs(setup.contentHash, 1n, 1n);

    expect(await setup.claimCase.finalVerdict()).to.equal(1n);
    expect(await setup.claimCase.outcome()).to.equal(1n);
  });

  it("reverts the original verdict when another verdict wins", async function () {
    const setup = await fillPanel();
    await castPanelVotes(setup, [2, 2, 1]);

    await expect(setup.hub.finalizeCase(await setup.claimCase.getAddress()))
      .to.emit(setup.claimCase, "CaseFinalized")
      .withArgs(setup.contentHash, 2n, 2n);

    expect(await setup.claimCase.finalVerdict()).to.equal(2n);
    expect(await setup.claimCase.outcome()).to.equal(2n);
  });

  it("keeps the original verdict when the top review votes are tied", async function () {
    const setup = await fillPanel();
    await castPanelVotes(setup, [1, 2, 3]);

    await expect(setup.hub.finalizeCase(await setup.claimCase.getAddress()))
      .to.emit(setup.claimCase, "CaseFinalized")
      .withArgs(setup.contentHash, 1n, 3n);

    expect(await setup.claimCase.finalVerdict()).to.equal(1n);
    expect(await setup.claimCase.outcome()).to.equal(3n);
  });

  it("settles an uncontested case without creating credits", async function () {
    const { claimCase, hub, author, contentHash } = await deployCase();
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

  it("refunds the contestant's stake after a reverted or inconclusive result", async function () {
    const scenarios = [
      { votes: [2, 2, 1], expectedOutcome: 2n, finalizeAtDeadline: false },
      { votes: [1], expectedOutcome: 3n, finalizeAtDeadline: true },
      { votes: [1, 2, 3], expectedOutcome: 3n, finalizeAtDeadline: false },
    ];

    for (const scenario of scenarios) {
      const setup = await fillPanel();
      await castPanelVotes(setup, scenario.votes);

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

  it("splits an upheld contested stake among winning reviewers and assigns the remainder to the first", async function () {
    const setup = await fillPanel(101n);
    await castPanelVotes(setup, [1, 1, 2]);
    await setup.hub.finalizeCase(await setup.claimCase.getAddress());

    await expect(setup.hub.settleCaseStake(await setup.claimCase.getAddress()))
      .to.emit(setup.claimCase, "StakeSettled")
      .withArgs(setup.contentHash, 101n, 1n);

    expect(await setup.claimCase.credits(setup.panelReviewers[0].address)).to.equal(51n);
    expect(await setup.claimCase.credits(setup.panelReviewers[1].address)).to.equal(50n);
    expect(await setup.claimCase.credits(setup.panelReviewers[2].address)).to.equal(0n);
    expect(await setup.claimCase.credits(setup.reviewer.address)).to.equal(0n);
  });

  it("withdraws credits and emits the withdrawal event", async function () {
    const setup = await fillPanel();
    const [first, second] = setup.panelReviewers;
    await castPanelVotes(setup, [1, 1, 2]);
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

  it("rejects withdrawals without credits and transfers to rejecting recipients", async function () {
    const { claimCase, hub, author, reviewer } = await deployCase();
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

  it("restricts finalization and settlement to the Hub", async function () {
    const { claimCase, other } = await deployCase();

    await expect(claimCase.connect(other).finalize())
      .to.be.revertedWithCustomError(claimCase, "NotHub");
    await expect(claimCase.connect(other).settleStake())
      .to.be.revertedWithCustomError(claimCase, "NotHub");
  });
});
