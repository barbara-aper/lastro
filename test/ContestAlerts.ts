import { expect } from "chai";
import { network } from "hardhat";
import { getContestAlert } from "../frontend/src/lib/contest-alerts.js";
import { subscribeLiveFeed, type LiveFeedEvent } from "../frontend/src/lib/live-feed.js";
import { deployHub } from "./helpers/fixtures.js";

const { ethers, networkHelpers } = await network.create();
const CONFIG = {
  contestationWindow: 300n,
  reviewWindow: 600n,
  minStake: 10n ** 15n,
  panelSize: 1n,
  minVotes: 1n,
};

describe("Alertas de contestação (F27)", function () {
  it("alerta o autor e convida apenas uma agência elegível ao painel", async function () {
    const { hub, others } = await deployHub(ethers, CONFIG);
    const [author, contestant, reviewer, anotherReviewer, unaccredited] = others;
    for (const agency of [author, contestant, reviewer, anotherReviewer]) {
      await hub.accreditAgency(agency.address);
    }

    const hash = ethers.id("https://exemplo.com/caso-contestado");
    await hub.connect(author).submitClaim(hash, "snapshot");
    const claimAddress = await hub.caseOf(hash);
    const claim = await ethers.getContractAt("ClaimCase", claimAddress);
    await claim.connect(author).publishVerdict(1n, "relatorio");

    const events: LiveFeedEvent[] = [];
    const errors: unknown[] = [];
    let ready = false;
    const stop = subscribeLiveFeed({
      hub,
      provider: ethers.provider,
      onEvent: (event) => events.push(event),
      onReady: () => {
        ready = true;
      },
      onError: (error) => errors.push(error),
    });

    try {
      await waitFor(() => ready);
      await claim.connect(contestant).contest("justificativa", { value: CONFIG.minStake });
      await waitFor(() => events.some((event) => event.name === "VerdictContested"));
      const event = events.find((item) => item.name === "VerdictContested");
      if (!event) throw new Error("O evento VerdictContested não foi recebido.");

      const authorAlert = await getContestAlert({
        hub,
        provider: ethers.provider,
        account: author.address,
        event,
      });
      const reviewerAlert = await getContestAlert({
        hub,
        provider: ethers.provider,
        account: reviewer.address,
        event,
      });
      const contestantAlert = await getContestAlert({
        hub,
        provider: ethers.provider,
        account: contestant.address,
        event,
      });
      const unaccreditedAlert = await getContestAlert({
        hub,
        provider: ethers.provider,
        account: unaccredited.address,
        event,
      });

      expect(authorAlert?.type).to.equal("author");
      expect(reviewerAlert?.type).to.equal("panel");
      expect(contestantAlert).to.equal(null);
      expect(unaccreditedAlert).to.equal(null);

      await claim.connect(reviewer).joinPanel();
      const fullPanelAlert = await getContestAlert({
        hub,
        provider: ethers.provider,
        account: anotherReviewer.address,
        event,
      });
      expect(fullPanelAlert).to.equal(null);
      expect(errors).to.deep.equal([]);
    } finally {
      await stop();
    }
  });

  it("não convida uma agência depois do prazo para formar o painel", async function () {
    const { hub, others } = await deployHub(ethers, CONFIG);
    const [author, contestant, reviewer] = others;
    for (const agency of [author, contestant, reviewer]) {
      await hub.accreditAgency(agency.address);
    }

    const hash = ethers.id("https://exemplo.com/convocacao-expirada");
    await hub.connect(author).submitClaim(hash, "snapshot");
    const claimAddress = await hub.caseOf(hash);
    const claim = await ethers.getContractAt("ClaimCase", claimAddress);
    await claim.connect(author).publishVerdict(1n, "relatorio");

    const events: LiveFeedEvent[] = [];
    const errors: unknown[] = [];
    let ready = false;
    const stop = subscribeLiveFeed({
      hub,
      provider: ethers.provider,
      onEvent: (event) => events.push(event),
      onReady: () => {
        ready = true;
      },
      onError: (error) => errors.push(error),
    });

    try {
      await waitFor(() => ready);
      await claim.connect(contestant).contest("justificativa", { value: CONFIG.minStake });
      await waitFor(() => events.some((event) => event.name === "VerdictContested"));
      const event = events.find((item) => item.name === "VerdictContested");
      if (!event) throw new Error("O evento VerdictContested não foi recebido.");

      await networkHelpers.time.increase(CONFIG.reviewWindow);
      const alert = await getContestAlert({
        hub,
        provider: ethers.provider,
        account: reviewer.address,
        event,
      });
      expect(alert).to.equal(null);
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
  expect(predicate()).to.equal(true, "o evento de contestação esperado não chegou ao feed");
}
