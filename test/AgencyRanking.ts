import { expect } from "chai";
import { network } from "hardhat";
import {
  loadAgencyRanking,
  subscribeReputationRanking,
  type RankedAgency,
} from "../frontend/src/lib/reputation-ranking.js";
import { deployHub } from "./helpers/fixtures.js";

const { ethers } = await network.create();
const CONFIG = {
  contestationWindow: 300n,
  reviewWindow: 600n,
  minStake: 10n ** 15n,
  panelSize: 1n,
  minVotes: 1n,
};

describe("Ranking ao vivo (F26)", function () {
  it("reordena as agencias quando ReputationUpdated chega, sem recarregar", async function () {
    const { hub, others } = await deployHub(ethers, CONFIG);
    const [author, contestant, reviewer, observer] = others;
    for (const agency of [author, contestant, reviewer, observer]) {
      await hub.accreditAgency(agency.address);
    }

    const rankings: RankedAgency[][] = [];
    const errors: unknown[] = [];
    let ready = false;
    const stop = subscribeReputationRanking({
      hub,
      onUpdate: (ranking) => rankings.push(ranking),
      onReady: () => {
        ready = true;
      },
      onError: (error) => errors.push(error),
    });

    try {
      await waitFor(() => ready);
      const initialRanking = await loadAgencyRanking(hub);
      expect(initialRanking.map((agency) => agency.address)).to.deep.equal([
        author.address,
        contestant.address,
        reviewer.address,
        observer.address,
      ]);

      const hash = ethers.id("https://exemplo.com/caso-ranking");
      await hub.connect(author).submitClaim(hash, "snapshot");
      const claim = await ethers.getContractAt("ClaimCase", await hub.caseOf(hash));
      await claim.connect(author).publishVerdict(1n, "relatorio");
      await claim.connect(contestant).contest("justificativa", { value: CONFIG.minStake });
      await claim.connect(reviewer).joinPanel();
      await claim.connect(reviewer).castVote(2n);
      await hub.finalizeCase(hash);

      await waitFor(() =>
        rankings.some(
          (ranking) =>
            ranking[0]?.address === contestant.address &&
            ranking[1]?.address === reviewer.address &&
            ranking[2]?.address === observer.address &&
            ranking[3]?.address === author.address,
        ),
      );

      const latestRanking = rankings[rankings.length - 1];
      expect(latestRanking.map((agency) => agency.address)).to.deep.equal([
        contestant.address,
        reviewer.address,
        observer.address,
        author.address,
      ]);
      expect(latestRanking.map((agency) => agency.reputation)).to.deep.equal([108n, 103n, 100n, 80n]);
      expect(errors).to.deep.equal([]);
    } finally {
      await stop();
    }
  });
});

async function waitFor(predicate: () => boolean) {
  const deadline = Date.now() + 3_000;
  while (!predicate() && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  expect(predicate()).to.equal(true, "o ranking esperado não foi atualizado pelo evento");
}
