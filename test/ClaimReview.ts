import { expect } from "chai";
import { network } from "hardhat";
import { canonicalUrl } from "../shared/canonical-url.js";
import { buildClaimReview } from "../frontend/src/lib/claim-review.js";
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
const VERDADEIRO = 1n;
const FALSO = 2n;

/// Cria um caso com veredito publicado e devolve o necessario para montar o ClaimReview.
async function publishedCase(url: string) {
  const { hub, others } = await deployHub(ethers, CONFIG);
  const [author, contestant, reviewer] = others;
  for (const agency of [author, contestant, reviewer]) await hub.accreditAgency(agency.address);

  const canonical = canonicalUrl(url);
  const contentHash = ethers.id(canonical);
  await hub.connect(author).submitClaim(contentHash, "snapshot-cid");
  const claim = await ethers.getContractAt("ClaimCase", await hub.caseOf(contentHash));
  await claim.connect(author).publishVerdict(VERDADEIRO, "report-cid");

  const review = async () => {
    const events = await fetchTimelineEvents({ hub, claim, provider: ethers.provider, contentHash, deploymentBlock: 0 });
    const { chainId } = await ethers.provider.getNetwork();
    return buildClaimReview({ canonicalUrl: canonical, contentHash, claimCase: await claim.getAddress(), chainId, events });
  };
  return { hub, claim, author, contestant, reviewer, canonical, contentHash, review };
}

describe("Exportação ClaimReview (F31)", function () {
  it("gera o JSON-LD de um caso finalizado com veredito, autor, URL e data", async function () {
    const { hub, author, canonical, contentHash, review } = await publishedCase("https://exemplo.com/noticia?utm_source=x");
    await networkHelpers.time.increase(CONFIG.contestationWindow);
    await hub.finalizeCase(contentHash);
    const finalizedAt = (await ethers.provider.getBlock("latest"))!.timestamp;

    const json = await review();
    expect(json).to.not.equal(null);
    expect(json!["@context"]).to.equal("https://schema.org");
    expect(json!["@type"]).to.equal("ClaimReview");
    expect(json!.itemReviewed.appearance.url).to.equal(canonical);
    expect(json!.reviewRating).to.deep.equal({ "@type": "Rating", alternateName: "Verdadeiro" });
    expect(json!.author).to.deep.equal([
      { "@type": "Organization", name: `Agência ${author.address}`, identifier: author.address },
    ]);
    expect(json!.datePublished).to.equal(new Date(finalizedAt * 1000).toISOString());
    expect(json!.identifier).to.equal(contentHash);
    expect(json!.reviewBody).to.contain("Mantido").and.contain("ipfs://report-cid");
    // Fora da Sepolia nao ha link de explorador.
    expect(json!).to.not.have.property("url");
    // E JSON valido de ponta a ponta.
    expect(JSON.parse(JSON.stringify(json))).to.deep.equal(json);
  });

  it("caso revertido: veredito final do painel e autoria dos revisores que o escolheram", async function () {
    const { hub, claim, contestant, reviewer, contentHash, review } = await publishedCase("https://exemplo.com/revertido");
    await claim.connect(contestant).contest("justificativa", { value: CONFIG.minStake });
    await claim.connect(reviewer).joinPanel();
    await claim.connect(reviewer).castVote(FALSO);
    await hub.finalizeCase(contentHash);

    const json = await review();
    expect(json!.reviewRating.alternateName).to.equal("Falso");
    expect(json!.author.map((a: any) => a.identifier)).to.deep.equal([reviewer.address]);
    expect(json!.reviewBody).to.contain("Revertido").and.contain("Veredito original: Verdadeiro");
  });

  it("não exporta antes da finalização", async function () {
    const { review } = await publishedCase("https://exemplo.com/aberto");
    expect(await review()).to.equal(null);
  });
});
