import { expect } from "chai";
import { network } from "hardhat";
import { subscribeLiveFeed, type LiveFeedEvent } from "../frontend/src/lib/live-feed.js";
import { deployHub } from "./helpers/fixtures.js";

const { ethers } = await network.create();
const CONFIG = {
  contestationWindow: 300n,
  reviewWindow: 600n,
  minStake: 10n ** 15n,
  panelSize: 1n,
  minVotes: 1n,
};

describe("Feed ao vivo (F25)", function () {
  it("mostra submissões e vereditos novos sem recarregar", async function () {
    const { hub, others } = await deployHub(ethers, CONFIG);
    const [existingAuthor, newAuthor] = others;
    const existingHash = ethers.id("https://exemplo.com/caso-existente");
    const newHash = ethers.id("https://exemplo.com/caso-novo");

    await hub.accreditAgency(existingAuthor.address);
    await hub.accreditAgency(newAuthor.address);
    await hub.connect(existingAuthor).submitClaim(existingHash, "snapshot-existente");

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
      const existingCase = await ethers.getContractAt("ClaimCase", await hub.caseOf(existingHash));
      await existingCase.connect(existingAuthor).publishVerdict(1n, "report-existente");
      await waitFor(() => events.some((event) => event.name === "VerdictPublished"));

      await hub.connect(newAuthor).submitClaim(newHash, "snapshot-novo");
      await waitFor(() => events.some((event) => event.name === "ClaimSubmitted"));
      const newCase = await ethers.getContractAt("ClaimCase", await hub.caseOf(newHash));
      await newCase.connect(newAuthor).publishVerdict(2n, "report-novo");
      await waitFor(() => events.filter((event) => event.name === "VerdictPublished").length === 2);

      expect(errors).to.deep.equal([]);
      expect(events.map((event) => event.name)).to.include.members([
        "ClaimSubmitted",
        "VerdictPublished",
      ]);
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
  expect(predicate()).to.equal(true, "o evento esperado não chegou ao feed");
}
