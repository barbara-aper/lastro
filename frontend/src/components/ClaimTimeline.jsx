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
    } catch {
      setError("Esta URL não é válida: use um endereço completo, começando com http:// ou https://.");
      return;
    }

    if (!hub) {
      setError(`A consulta não está disponível na rede ${networkLabel}.`);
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
      // D32: o RPC publico pode nao ter o historico antigo; a falha aparece explicada.
      describeError(err);
      setError(
        "Não foi possível carregar o histórico deste caso. O serviço público da rede pode não guardar eventos antigos ou estar fora do ar; tente de novo em instantes.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="card narrow">
      <h2>Consultar uma URL</h2>
      <p className="muted">
        {networkLabel === "Sepolia"
          ? "Veja se um conteúdo já foi checado e todo o histórico do caso. Não é preciso conectar uma carteira."
          : "Consulta no nó local (ambiente de teste)."}
      </p>
      <form onSubmit={search}>
        <div className="row">
          <input
            aria-label="URL da alegação"
            placeholder="URL do conteúdo"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
          />
          <button type="submit" className="primary" disabled={loading || !url.trim()}>
            {loading ? "Consultando…" : "Consultar"}
          </button>
        </div>
      </form>

      {error && <p className="notice error" role="alert">{error}</p>}
      {result && (
        <div className="timeline-result" aria-live="polite">
          {!result.address ? (
            <p className="notice">Este conteúdo ainda não foi checado por nenhuma agência.</p>
          ) : (
            <>
              <VerdictSummary events={result.events} />
              <h3>Histórico do caso</h3>
              {result.events.length === 0 ? (
                <p className="notice warning">O caso existe, mas o histórico dele não foi encontrado na rede.</p>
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
                <p className="muted">A exportação no formato ClaimReview fica disponível quando o caso for finalizado.</p>
              )}
            </>
          )}
          <details className="technical">
            <summary>Dados técnicos</summary>
            <dl>
              <dt>URL normalizada</dt>
              <dd>
                <code>{result.canonical}</code>
              </dd>
              <dt>Hash do conteúdo</dt>
              <dd>
                <code>{result.contentHash}</code>
              </dd>
              {result.address && (
                <>
                  <dt>Contrato do caso</dt>
                  <dd>
                    <code>{result.address}</code>
                  </dd>
                </>
              )}
            </dl>
          </details>
        </div>
      )}
    </section>
  );
}

/// Resposta direta para quem consultou: o veredito atual do conteudo, tirado dos eventos.
function VerdictSummary({ events }) {
  const last = (name) => events.filter((e) => e.name === name).at(-1);
  const published = last("VerdictPublished");
  const contested = last("VerdictContested");
  const finalized = last("CaseFinalized");

  let status;
  let verdict = 0;
  if (finalized) {
    verdict = Number(finalized.args.finalVerdict);
    status = `Caso encerrado · resultado: ${OUTCOMES[Number(finalized.args.outcome)]}`;
  } else if (contested) {
    verdict = Number(published?.args.verdict ?? 0);
    status = "Veredito contestado, em revisão por outras agências";
  } else if (published) {
    verdict = Number(published.args.verdict);
    status = "Veredito publicado; ainda pode ser contestado até o fim da janela";
  } else {
    status = "Em checagem: a agência ainda não publicou o veredito";
  }

  return (
    <div className={`verdict-summary ${finalized ? "final" : ""}`}>
      <span className="muted small">{finalized ? "Veredito final" : "Veredito atual"}</span>
      <strong>{verdict ? VERDICTS[verdict] : "Aguardando veredito"}</strong>
      <span className="small">{status}</span>
    </div>
  );
}

function describeEvent(event) {
  const args = event.args;
  switch (event.name) {
    case "ClaimSubmitted":
      return `Agência ${short(args.author)} registrou o conteúdo para checagem.`;
    case "VerdictPublished":
      return `Agência ${short(args.agency)} publicou o veredito "${VERDICTS[Number(args.verdict)]}".`;
    case "VerdictContested":
      return `Agência ${short(args.contestant)} contestou, com caução de ${formatEther(args.stake)} ETH.`;
    case "PanelJoined":
      return `Agência ${short(args.reviewer)} entrou no painel (${args.panelCount} no painel).`;
    case "ReviewVoteCast":
      return `Agência ${short(args.reviewer)} votou "${VERDICTS[Number(args.vote)]}".`;
    case "CaseFinalized":
      return `Resultado: ${OUTCOMES[Number(args.outcome)]} · veredito final "${VERDICTS[Number(args.finalVerdict)]}".`;
    case "StakeSettled":
      return args.amount > 0n
        ? `Caução de ${formatEther(args.amount)} ETH distribuída conforme o resultado.`
        : "Encerrado sem caução a distribuir.";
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
      <summary>Exportar veredito (ClaimReview, schema.org)</summary>
      <button onClick={download}>Baixar arquivo JSON-LD</button>
      <pre>{json}</pre>
    </details>
  );
}
