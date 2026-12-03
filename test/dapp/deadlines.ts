import { expect } from "chai";
import { network } from "hardhat";
import { closedDeadlines } from "../../frontend/src/lib/deadlines.js";
import { DEMO_CONFIG, deployHub, Verdict } from "../helpers/fixtures.js";

// Acoes com prazo encerrado (F42): a dApp desabilita a acao no mesmo instante em que o
// contrato passa a recusa-la.
const { ethers, networkHelpers } = await network.create();
const { time } = networkHelpers;

describe("dApp · ações com prazo encerrado", function () {
  it("marca o prazo encerrado exatamente quando o contrato passa a recusar a ação", async function () {
    const { hub, others } = await deployHub(ethers, DEMO_CONFIG);
    const [author, contestant, reviewer] = others;
    for (const agency of [author, contestant, reviewer]) await hub.accreditAgency(agency.address);
    const hash = ethers.id("https://exemplo.com/prazos");
    await hub.connect(author).submitClaim(hash, "snapshot-cid");
    const claim = await ethers.getContractAt("ClaimCase", await hub.caseOf(hash));
    await claim.connect(author).publishVerdict(Verdict.True, "relatorio-cid");

    const closedNow = async () => {
      const s = await claim.getSummary();
      return closedDeadlines({
        state: Number(s.state),
        contestationEndsAt: s.contestationEndsAt,
        reviewDeadline: s.reviewDeadline,
        now: await time.latest(),
      });
    };

    expect((await closedNow()).contest).to.equal(false);
    const snapshot = await networkHelpers.takeSnapshot();
    await time.increase(DEMO_CONFIG.contestationWindow);
    expect((await closedNow()).contest).to.equal(true);
    await expect(
      claim.connect(contestant).contest("justificativa-cid", { value: DEMO_CONFIG.minStake })
    ).to.be.revertedWithCustomError(claim, "ContestationWindowClosed");
    await snapshot.restore();

    await claim.connect(contestant).contest("justificativa-cid", { value: DEMO_CONFIG.minStake });
    await claim.connect(reviewer).joinPanel();
    expect((await closedNow()).review).to.equal(false);
    await time.increase(DEMO_CONFIG.reviewWindow);
    expect((await closedNow()).review).to.equal(true);
    await expect(claim.connect(reviewer).castVote(Verdict.False)).to.be.revertedWithCustomError(
      claim,
      "ReviewDeadlinePassed"
    );
  });
});
