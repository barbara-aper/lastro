import { expect } from "chai";
import { network } from "hardhat";
import { subscribeReputationRanking, type RankedAgency } from "../../frontend/src/lib/reputation-ranking.js";
import { DEMO_CONFIG, deployHub, Verdict, waitFor } from "../helpers/fixtures.js";

// Ranking ao vivo (F26): a tabela de agencias se reordena quando chega ReputationUpdated.
const { ethers } = await network.create();

describe("dApp · ranking de reputação ao vivo", function () {
  it("reordena as agências quando um caso revertido muda a reputação", async function () {
    const { hub, others } = await deployHub(ethers, DEMO_CONFIG);
    const [author, contestant, reviewer, observer] = others;
    for (const agency of [author, contestant, reviewer, observer]) await hub.accreditAgency(agency.address);

    let latest: RankedAgency[] = [];
    let ready = false;
    const stop = subscribeReputationRanking({
      hub,
      onUpdate: (ranking) => (latest = ranking),
      onReady: () => (ready = true),
      onError: (error) => expect.fail(String(error)),
    });

    try {
      await waitFor(() => ready, "o ranking não ficou pronto");
      const hash = ethers.id("https://exemplo.com/caso-ranking");
      await hub.connect(author).submitClaim(hash, "snapshot-cid");
      const claim = await ethers.getContractAt("ClaimCase", await hub.caseOf(hash));
      await claim.connect(author).publishVerdict(Verdict.True, "relatorio-cid");
      await claim.connect(contestant).contest("justificativa-cid", { value: DEMO_CONFIG.minStake });
      await claim.connect(reviewer).joinPanel();
      await claim.connect(reviewer).castVote(Verdict.False);
      await hub.finalizeCase(hash);

      await waitFor(() => latest[0]?.address === contestant.address, "o ranking não foi atualizado pelo evento");
      expect(latest.map((a) => [a.address, a.reputation])).to.deep.equal([
        [contestant.address, 108n],
        [reviewer.address, 103n],
        [observer.address, 100n],
        [author.address, 80n],
      ]);
    } finally {
      await stop();
    }
  });
});
