// Submissao de alegacao: normaliza a URL (D13), mostra o contentHash e avisa se ja existe caso.
import { useEffect, useState } from "react";
import { ZeroAddress, id } from "ethers";
import { canonicalUrl } from "../../../shared/canonical-url.js";

export function SubmitClaim({ app, onOpenCase }) {
  const { hub, send, version } = app;
  const [url, setUrl] = useState("");
  const [cid, setCid] = useState("");
  const [existing, setExisting] = useState(null);

  let canonical = "";
  let error = "";
  try {
    canonical = url ? canonicalUrl(url) : "";
  } catch (err) {
    error = err.message;
  }
  const hash = canonical ? id(canonical) : "";

  // Consulta caseOf(hash) para avisar antes de submeter (ClaimAlreadyExists).
  useEffect(() => {
    if (!hash) return setExisting(null);
    hub.caseOf(hash).then((addr) => setExisting(addr === ZeroAddress ? null : addr));
  }, [hash, version]);

  async function submit(e) {
    e.preventDefault();
    const ok = await send("Submeter alegacao", () => hub.submitClaim(hash, cid));
    if (ok) {
      onOpenCase(await hub.caseOf(hash)); // fluxo guiado (D12): abre o caso para publicar o veredito
      setUrl("");
      setCid("");
    }
  }

  return (
    <section className="card">
      <h2>Submeter alegação</h2>
      <form onSubmit={submit}>
        <div className="row">
          <input placeholder="URL do conteúdo" value={url} onChange={(e) => setUrl(e.target.value)} />
          <input placeholder="CID do snapshot (IPFS)" value={cid} onChange={(e) => setCid(e.target.value)} />
          <button type="submit" disabled={!hash || !cid}>
            Submeter
          </button>
        </div>
        {error && <p className="warning">URL inválida: {error}</p>}
        {canonical && (
          <p className="muted">
            URL canônica: <code>{canonical}</code>
            <br />
            contentHash: <code>{hash}</code>
          </p>
        )}
        {existing && (
          <p className="warning">
            Já existe caso para esta URL.{" "}
            <button type="button" onClick={() => onOpenCase(existing)}>
              Abrir caso
            </button>
          </p>
        )}
      </form>
    </section>
  );
}
