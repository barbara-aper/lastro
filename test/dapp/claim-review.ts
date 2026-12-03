import { expect } from "chai";
import { network } from "hardhat";
import { canonicalUrl } from "../../shared/canonical-url.js";
import { buildClaimReview } from "../../frontend/src/lib/claim-review.js";
import { fetchTimelineEvents } from "../../frontend/src/lib/timeline.js";
import { DEMO_CONFIG, deployHub, Verdict } from "../helpers/fixtures.js";

// Exportacao do veredito no formato ClaimReview (F31), montada a partir dos eventos do caso.
const { ethers, networkHelpers } = await network.create();

/// Caso com veredito "Verdadeiro" publicado; review() monta o ClaimReview do estado atual.
async function casoPublicado(url: string) {
  const { hub, others } = await deployHub(ethers, DEMO_CONFIG);
  const [author, contestant, reviewer] = others;
  for (const agency of [author, contestant, reviewer]) await hub.accreditAgency(agency.address);

  const canonical = canonicalUrl(url);
  const contentHash = ethers.id(canonical);
  await hub.connect(author).submitClaim(contentHash, "snapshot-cid");
  const claim = await ethers.getContractAt("ClaimCase", await hub.caseOf(contentHash));
  await claim.connect(author).publishVerdict(Verdict.True, "relatorio-cid");

  const review = async () => {
    const events = await fetchTimelineEvents({
      hub,
      claim,
      provider: ethers.provider,
      contentHash,
      deploymentBlock: 0,
    });
    const { chainId } = await ethers.provider.getNetwork();
    return buildClaimReview({
      canonicalUrl: canonical,
      contentHash,
      claimCase: await claim.getAddress(),
      chainId,
      events,
    });
  };
  return { hub, claim, author, contestant, reviewer, canonical, contentHash, review };
}

describe("dApp · exportação ClaimReview (JSON-LD)", function () {
  it("só exporta caso finalizado, com veredito, autora, URL e data", async function () {
    const { hub, author, canonical, contentHash, review } = await casoPublicado(
      "https://exemplo.com/noticia?utm_source=x"
    );
    expect(await review(), "antes da finalização").to.equal(null);

    await networkHelpers.time.increase(DEMO_CONFIG.contestationWindow);
    await hub.finalizeCase(contentHash);
    const finalizedAt = await networkHelpers.time.latest();

    const json = (await review())!;
    expect(json["@context"]).to.equal("https://schema.org");
    expect(json["@type"]).to.equal("ClaimReview");
    expect(json.itemReviewed.appearance.url).to.equal(canonical);
    expect(json.reviewRating).to.deep.equal({ "@type": "Rating", alternateName: "Verdadeiro" });
    expect(json.author).to.deep.equal([
      { "@type": "Organization", name: `Agência ${author.address}`, identifier: author.address },
    ]);
    expect(json.datePublished).to.equal(new Date(finalizedAt * 1000).toISOString());
    expect(json.identifier).to.equal(contentHash);
    expect(json.reviewBody).to.contain("Mantido").and.contain("ipfs://relatorio-cid");
    expect(json).to.not.have.property("url"); // link do Etherscan so na Sepolia
  });

  it("caso revertido: veredito do painel, autoria dos revisores que o escolheram", async function () {
    const { hub, claim, contestant, reviewer, contentHash, review } = await casoPublicado(
      "https://exemplo.com/revertido"
    );
    await claim.connect(contestant).contest("justificativa-cid", { value: DEMO_CONFIG.minStake });
    await claim.connect(reviewer).joinPanel();
    await claim.connect(reviewer).castVote(Verdict.False);
    await hub.finalizeCase(contentHash);

    const json = (await review())!;
    expect(json.reviewRating.alternateName).to.equal("Falso");
    expect(json.author.map((a: { identifier: string }) => a.identifier)).to.deep.equal([reviewer.address]);
    expect(json.reviewBody).to.contain("Revertido").and.contain("Veredito original: Verdadeiro");
  });
});
