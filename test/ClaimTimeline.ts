import { expect } from "chai";
import { network } from "hardhat";
import { canonicalUrl } from "../shared/canonical-url.js";
import { fetchTimelineEvents } from "../frontend/src/lib/timeline.js";
import { deployHub } from "./helpers/fixtures.js";

const { ethers, networkHelpers } = await network.create();
const CONFIG = {
  contestationWindow: 300n,
  reviewWindow: 600n,
  minStake: 10n ** 15n,
  panelSize: 1n,
  minVotes: 1n,
};

describe("Linha do tempo por URL (F24)", function () {
  it("reconstrói os eventos do caso na ordem dos logs", async function () {
    const { hub, others } = await deployHub(ethers, CONFIG);
    const [author, contestant, reviewer] = others;
    const canonical = canonicalUrl("https://exemplo.com/noticia/?utm_source=teste");
    const contentHash = ethers.id(canonical);

    for (const agency of [author, contestant, reviewer]) await hub.accreditAgency(agency.address);
    await hub.connect(author).submitClaim(contentHash, "snapshot-cid");

    const claim = await ethers.getContractAt("ClaimCase", await hub.caseOf(contentHash));
    await claim.connect(author).publishVerdict(1n, "report-cid");
    await claim.connect(contestant).contest("justification-cid", { value: CONFIG.minStake });
    await claim.connect(reviewer).joinPanel();
    await claim.connect(reviewer).castVote(1n);
    await hub.finalizeCase(contentHash);

    const events = await fetchTimelineEvents({
      hub,
      claim,
      provider: ethers.provider,
      contentHash,
      deploymentBlock: 0,
    });

    expect(events.map((event) => event.name)).to.deep.equal([
      "ClaimSubmitted",
      "VerdictPublished",
      "VerdictContested",
      "PanelJoined",
      "ReviewVoteCast",
      "CaseFinalized",
      "StakeSettled",
    ]);
    expect(events.every((event) => event.timestamp > 0)).to.equal(true);
  });

  it("filtra cada etapa pelo contentHash indexado", async function () {
    const { hub, others } = await deployHub(ethers, CONFIG);
    const [author] = others;
    const contentHash = ethers.id(canonicalUrl("https://exemplo.com/outra-noticia"));

    await hub.accreditAgency(author.address);
    await hub.connect(author).submitClaim(contentHash, "snapshot-cid");
    const claim = await ethers.getContractAt("ClaimCase", await hub.caseOf(contentHash));
    await claim.connect(author).publishVerdict(1n, "report-cid");

    const events = await fetchTimelineEvents({
      hub,
      claim,
      provider: ethers.provider,
      contentHash: ethers.id(canonicalUrl("https://exemplo.com/noticia-diferente")),
      deploymentBlock: 0,
    });

    expect(events).to.deep.equal([]);
  });

  it("consulta blocos em lotes dentro do limite do RPC", async function () {
    const { hub, others } = await deployHub(ethers, CONFIG);
    const [author] = others;
    const contentHash = ethers.id(canonicalUrl("https://exemplo.com/lotes"));

    await hub.accreditAgency(author.address);
    await hub.connect(author).submitClaim(contentHash, "snapshot-cid");
    const claim = await ethers.getContractAt("ClaimCase", await hub.caseOf(contentHash));
    await networkHelpers.mine(50_001);

    const events = await fetchTimelineEvents({
      hub,
      claim,
      provider: ethers.provider,
      contentHash,
      deploymentBlock: 0,
    });

    expect(events.map((event) => event.name)).to.deep.equal(["ClaimSubmitted"]);
  });
});
