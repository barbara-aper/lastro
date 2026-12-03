import { expect } from "chai";
import { network } from "hardhat";
import { getContestAlert } from "../../frontend/src/lib/contest-alerts.js";
import { subscribeLiveFeed, type LiveFeedEvent } from "../../frontend/src/lib/live-feed.js";
import { DEMO_CONFIG, deployHub, Verdict, waitFor } from "../helpers/fixtures.js";

// Alertas de contestacao (F27): a autora e avisada; agencias que ainda podem entrar no painel
// sao convidadas.
const { ethers, networkHelpers } = await network.create();

describe("dApp · alertas de contestação", function () {
  it("avisa a autora e convida só agências elegíveis, dentro do prazo e com vaga no painel", async function () {
    const { hub, others } = await deployHub(ethers, DEMO_CONFIG);
    const [author, contestant, reviewer, anotherReviewer, unaccredited] = others;
    for (const agency of [author, contestant, reviewer, anotherReviewer]) await hub.accreditAgency(agency.address);
    const hash = ethers.id("https://exemplo.com/caso-contestado");
    await hub.connect(author).submitClaim(hash, "snapshot-cid");
    const claim = await ethers.getContractAt("ClaimCase", await hub.caseOf(hash));
    await claim.connect(author).publishVerdict(Verdict.True, "relatorio-cid");

    const events: LiveFeedEvent[] = [];
    let ready = false;
    const stop = subscribeLiveFeed({
      hub,
      provider: ethers.provider,
      onEvent: (event) => events.push(event),
      onReady: () => (ready = true),
      onError: (error) => expect.fail(String(error)),
    });

    try {
      await waitFor(() => ready, "o feed não ficou pronto");
      await claim.connect(contestant).contest("justificativa-cid", { value: DEMO_CONFIG.minStake });
      await waitFor(() => events.some((e) => e.name === "VerdictContested"), "a contestação não chegou ao feed");
      const event = events.find((e) => e.name === "VerdictContested")!;
      const alertFor = async (account: { address: string }) =>
        (await getContestAlert({ hub, provider: ethers.provider, account: account.address, event }))?.type ?? null;

      expect(await alertFor(author)).to.equal("author");
      expect(await alertFor(reviewer)).to.equal("panel");
      expect(await alertFor(contestant), "contestante").to.equal(null);
      expect(await alertFor(unaccredited), "não credenciada").to.equal(null);

      const snapshot = await networkHelpers.takeSnapshot();
      await networkHelpers.time.increase(DEMO_CONFIG.reviewWindow);
      expect(await alertFor(reviewer), "prazo encerrado").to.equal(null);
      await snapshot.restore();

      await claim.connect(reviewer).joinPanel();
      expect(await alertFor(anotherReviewer), "painel cheio").to.equal(null);
    } finally {
      await stop();
    }
  });
});
