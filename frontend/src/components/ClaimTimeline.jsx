import { useEffect, useMemo, useState } from "react";
import { formatEther, id, ZeroAddress } from "ethers";
import { canonicalUrl } from "../../../shared/canonical-url.js";
import {
  OUTCOMES,
  VERDICTS,
  caseContract,
  describeError,
  formatTime,
  hubContract,
  short,
} from "../lib/chain.js";
import { buildClaimReview } from "../lib/claim-review.js";
import { fetchTimelineEvents } from "../lib/timeline.js";

const EVENT_TITLES = {
  ClaimSubmitted: "Checagem submetida",
  VerdictPublished: "Veredito publicado",
  VerdictContested: "Veredito contestado",
  PanelJoined: "Agência entrou no painel",
  ReviewVoteCast: "Voto registrado",
  CaseFinalized: "Caso finalizado",
  StakeSettled: "Caução liquidada",
};

export function ClaimTimeline({ hubAddress, provider, networkLabel, deploymentBlock }) {
  const hub = useMemo(() => (hubAddress && provider ? hubContract(hubAddress, provider) : null), [hubAddress, provider]);
  const [url, setUrl] = useState("");
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setResult(null);
    setError("");
  }, [hubAddress, networkLabel, provider]);

  async function search(e) {
    e.preventDefault();
    setResult(null);
    setError("");

    let canonical;
    try {
      canonical = canonicalUrl(url);
    } catch (err) {
      setError(`URL inválida: ${err.message}`);
      return;
    }

    if (!hub) {
      setError(`Não há Hub configurado para a consulta na rede ${networkLabel}.`);
      return;
    }

    setLoading(true);
    try {
      const contentHash = id(canonical);
      const address = await hub.caseOf(contentHash);
      if (address === ZeroAddress) {
        setResult({ canonical, contentHash, address: null, events: [] });
        return;
      }

      const claim = caseContract(address, provider);
      const [events, { chainId }] = await Promise.all([
        fetchTimelineEvents({ hub, claim, provider, contentHash, deploymentBlock }),
        provider.getNetwork(),
      ]);
      const claimReview = buildClaimReview({ canonicalUrl: canonical, contentHash, claimCase: address, chainId, events });
      setResult({ canonical, contentHash, address, events, claimReview });
    } catch (err) {
      setError(`Não foi possível consultar a linha do tempo: ${describeError(err)}`);
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="card">
      <h2>Consultar alegação pela URL</h2>
      <p className="muted">
        {networkLabel === "Sepolia"
          ? "Consulta pública na Sepolia; não é preciso conectar uma carteira."
          : "Consulta no nó local para validação."}
      </p>
      <form onSubmit={search}>
        <div className="row">
          <input
            aria-label="URL da alegação"
            placeholder="URL do conteúdo"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
          />
          <button type="submit" disabled={loading || !url.trim()}>
            {loading ? "Consultando..." : "Consultar"}
          </button>
        </div>
      </form>

      {error && <p className="warning" role="alert">{error}</p>}
      {result && (
        <div className="timeline-result" aria-live="polite">
          <p className="muted">
            URL canônica: <code>{result.canonical}</code>
            <br />
            contentHash: <code>{result.contentHash}</code>
          </p>
          {!result.address ? (
            <p className="muted">Nenhum caso encontrado para esta URL.</p>
          ) : (
            <>
              <p>
                Caso: <code>{result.address}</code>
              </p>
              {result.events.length === 0 ? (
                <p className="warning">O caso existe, mas não foram encontrados eventos para sua linha do tempo.</p>
              ) : (
                <ol className="timeline-events">
                  {result.events.map((event) => (
                    <li key={`${event.transactionHash}-${event.logIndex}`}>
                      <time>{formatTime(event.timestamp)}</time>
                      <strong>{EVENT_TITLES[event.name] ?? event.name}</strong>
                      <p>{describeEvent(event)}</p>
                    </li>
                  ))}
                </ol>
              )}
              {result.claimReview ? (
                <ClaimReviewExport review={result.claimReview} contentHash={result.contentHash} />
              ) : (
                <p className="muted">Exportação ClaimReview disponível quando o caso for finalizado.</p>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
}

function describeEvent(event) {
  const args = event.args;
  switch (event.name) {
    case "ClaimSubmitted":
      return `Autor ${short(args.author)} · snapshot ${args.snapshotCid}`;
    case "VerdictPublished":
      return `Agência ${short(args.agency)} · ${VERDICTS[Number(args.verdict)]} · relatório ${args.reportCid}`;
    case "VerdictContested":
      return `Contestante ${short(args.contestant)} · caução ${formatEther(args.stake)} ETH · ${args.justificationCid}`;
    case "PanelJoined":
      return `Revisor ${short(args.reviewer)} · ${args.panelCount} membro(s) no painel`;
    case "ReviewVoteCast":
      return `Revisor ${short(args.reviewer)} votou ${VERDICTS[Number(args.vote)]}`;
    case "CaseFinalized":
      return `${OUTCOMES[Number(args.outcome)]} · veredito final ${VERDICTS[Number(args.finalVerdict)]}`;
    case "StakeSettled":
      return `Valor liquidado: ${formatEther(args.amount)} ETH · ${OUTCOMES[Number(args.outcome)]}`;
    default:
      return "";
  }
}

/// JSON-LD do ClaimReview (F31): mostra o documento e oferece o download do arquivo.
function ClaimReviewExport({ review, contentHash }) {
  const json = JSON.stringify(review, null, 2);

  function download() {
    const blob = new Blob([json], { type: "application/ld+json" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `claimreview-${contentHash.slice(2, 10)}.jsonld`;
    link.click();
    URL.revokeObjectURL(link.href);
  }

  return (
    <details className="claim-review">
      <summary>ClaimReview (schema.org, JSON-LD)</summary>
      <button onClick={download}>Baixar JSON-LD</button>
      <pre>{json}</pre>
    </details>
  );
}
