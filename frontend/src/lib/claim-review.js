// Exporta o veredito de um caso finalizado no formato ClaimReview (schema.org, JSON-LD).
// Tudo vem dos eventos da linha do tempo (F24) e da URL canonica digitada na consulta: a URL
// nao fica na cadeia, so o contentHash (keccak256 da URL canonica).
import { OUTCOMES, VERDICTS } from "./labels.js";

const OUTCOME_REVERTED = 2;
const SEPOLIA_CHAIN_ID = 11155111;

/// Monta o ClaimReview a partir dos eventos do caso. Devolve null se o caso nao foi finalizado.
/// Autor: a agencia que publicou o veredito; se o painel reverteu, os revisores que votaram no
/// veredito final.
export function buildClaimReview({ canonicalUrl, contentHash, claimCase, chainId, events }) {
  const finalized = events.find((e) => e.name === "CaseFinalized");
  const published = events.find((e) => e.name === "VerdictPublished");
  if (!finalized || !published) return null;

  const finalVerdict = Number(finalized.args.finalVerdict);
  const outcome = Number(finalized.args.outcome);
  const authors =
    outcome === OUTCOME_REVERTED
      ? events
          .filter((e) => e.name === "ReviewVoteCast" && Number(e.args.vote) === finalVerdict)
          .map((e) => e.args.reviewer)
      : [published.args.agency];

  const review = {
    "@context": "https://schema.org",
    "@type": "ClaimReview",
    datePublished: new Date(finalized.timestamp * 1000).toISOString(),
    claimReviewed: `Conteúdo publicado em ${canonicalUrl}`,
    itemReviewed: {
      "@type": "Claim",
      appearance: { "@type": "CreativeWork", url: canonicalUrl },
    },
    author: authors.map((address) => ({ "@type": "Organization", name: `Agência ${address}`, identifier: address })),
    reviewRating: { "@type": "Rating", alternateName: VERDICTS[finalVerdict] },
    reviewBody:
      `Resultado on-chain: ${OUTCOMES[outcome]}. Veredito original: ${VERDICTS[Number(published.args.verdict)]}` +
      ` (relatório ipfs://${published.args.reportCid}). Caso ${claimCase}, rede ${chainId}, contentHash ${contentHash}.`,
    identifier: contentHash,
  };
  if (Number(chainId) === SEPOLIA_CHAIN_ID) review.url = `https://sepolia.etherscan.io/address/${claimCase}`;
  return review;
}
