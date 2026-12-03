import { expect } from "chai";
import { network } from "hardhat";
import { subscribeLiveFeed, type LiveFeedEvent } from "../../frontend/src/lib/live-feed.js";
import { DEMO_CONFIG, deployHub, Verdict, waitFor } from "../helpers/fixtures.js";

// Feed ao vivo (F25): novas checagens e vereditos chegam pelos eventos, sem recarregar.
const { ethers } = await network.create();

describe("dApp · feed ao vivo", function () {
  it("recebe vereditos de casos existentes e de casos criados depois de abrir a página", async function () {
    const { hub, others } = await deployHub(ethers, DEMO_CONFIG);
    const [author, newAuthor] = others;
    await hub.accreditAgency(author.address);
    await hub.accreditAgency(newAuthor.address);
    const existingHash = ethers.id("https://exemplo.com/caso-existente");
    await hub.connect(author).submitClaim(existingHash, "snapshot-cid");

    const events: LiveFeedEvent[] = [];
    const errors: unknown[] = [];
    let ready = false;
    const stop = subscribeLiveFeed({
      hub,
      provider: ethers.provider,
      onEvent: (event) => events.push(event),
      onReady: () => (ready = true),
      onError: (error) => errors.push(error),
    });
    const count = (name: string) => events.filter((e) => e.name === name).length;

    try {
      await waitFor(() => ready, "o feed não ficou pronto");
      const existing = await ethers.getContractAt("ClaimCase", await hub.caseOf(existingHash));
      await existing.connect(author).publishVerdict(Verdict.True, "relatorio-cid");
      await waitFor(() => count("VerdictPublished") === 1, "veredito do caso existente não chegou");

      const newHash = ethers.id("https://exemplo.com/caso-novo");
      await hub.connect(newAuthor).submitClaim(newHash, "snapshot-cid");
      await waitFor(() => count("ClaimSubmitted") === 1, "nova checagem não chegou");
      const created = await ethers.getContractAt("ClaimCase", await hub.caseOf(newHash));
      await created.connect(newAuthor).publishVerdict(Verdict.False, "relatorio-cid");
      await waitFor(() => count("VerdictPublished") === 2, "veredito do caso novo não chegou");

      expect(errors).to.deep.equal([]);
    } finally {
      await stop();
    }
  });
});
