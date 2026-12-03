import { expect } from "chai";
import { network } from "hardhat";
import { canonicalUrl } from "../../shared/canonical-url.js";
import { fetchTimelineEvents } from "../../frontend/src/lib/timeline.js";
import { DEMO_CONFIG, deployHub, Verdict } from "../helpers/fixtures.js";

// Linha do tempo da consulta por URL (F24): reconstruida so com os eventos da cadeia.
const { ethers, networkHelpers } = await network.create();

async function casoSubmetido(url: string) {
  const { hub, others } = await deployHub(ethers, DEMO_CONFIG);
  const [author, contestant, reviewer] = others;
  for (const agency of [author, contestant, reviewer]) await hub.accreditAgency(agency.address);
  const contentHash = ethers.id(canonicalUrl(url));
  await hub.connect(author).submitClaim(contentHash, "snapshot-cid");
  const claim = await ethers.getContractAt("ClaimCase", await hub.caseOf(contentHash));
  const timeline = (hash = contentHash) =>
    fetchTimelineEvents({ hub, claim, provider: ethers.provider, contentHash: hash, deploymentBlock: 0 });
  return { hub, claim, contentHash, author, contestant, reviewer, timeline };
}

describe("dApp · linha do tempo por URL", function () {
  it("reconstrói todas as etapas do caso na ordem e ignora outros contentHash", async function () {
    const { hub, claim, contentHash, author, contestant, reviewer, timeline } = await casoSubmetido(
      "https://exemplo.com/noticia/?utm_source=teste"
    );
    await claim.connect(author).publishVerdict(Verdict.True, "relatorio-cid");
    await claim.connect(contestant).contest("justificativa-cid", { value: DEMO_CONFIG.minStake });
    await claim.connect(reviewer).joinPanel();
    await claim.connect(reviewer).castVote(Verdict.True);
    await hub.finalizeCase(contentHash);

    const events = await timeline();
    expect(events.map((e) => e.name)).to.deep.equal([
      "ClaimSubmitted",
      "VerdictPublished",
      "VerdictContested",
      "PanelJoined",
      "ReviewVoteCast",
      "CaseFinalized",
      "StakeSettled",
    ]);
    expect(events.every((e) => e.timestamp > 0)).to.equal(true);
    expect(await timeline(ethers.id(canonicalUrl("https://exemplo.com/outra")))).to.deep.equal([]);
  });

  it("consulta os logs em lotes de até 50 mil blocos (limite do RPC público)", async function () {
    const { timeline } = await casoSubmetido("https://exemplo.com/lotes");
    await networkHelpers.mine(50_001);
    expect((await timeline()).map((e) => e.name)).to.deep.equal(["ClaimSubmitted"]);
  });
});
