// Submissao de alegacao: normaliza a URL (D13), avisa se ja existe caso e, depois de submeter,
// abre o caso para publicar o veredito (fluxo guiado, D12).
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
    canonical = url.trim() ? canonicalUrl(url) : "";
  } catch {
    error = "use um endereço completo, começando com http:// ou https://.";
  }
  const hash = canonical ? id(canonical) : "";

  // Consulta caseOf(hash) para avisar antes de submeter (ClaimAlreadyExists).
  useEffect(() => {
    if (!hash) return setExisting(null);
    hub.caseOf(hash).then((addr) => setExisting(addr === ZeroAddress ? null : addr));
  }, [hash, version]);

  async function submit(e) {
    e.preventDefault();
    const ok = await send("Submeter alegação", () => hub.submitClaim(hash, cid.trim()));
    if (ok) {
      onOpenCase(await hub.caseOf(hash));
      setUrl("");
      setCid("");
    }
  }

  return (
    <section className="card narrow">
      <h2>Nova alegação</h2>
      <p className="muted">
        Registre o conteúdo que sua agência vai checar. Depois de submeter, você publica o veredito na página do caso.
      </p>
      <form onSubmit={submit} className="form-stack">
        <label>
          Endereço (URL) do conteúdo
          <input type="url" placeholder="https://…" value={url} onChange={(e) => setUrl(e.target.value)} aria-invalid={Boolean(error)} />
        </label>
        {error && <p className="field-error">Esta URL não é válida: {error}</p>}
        {existing && (
          <div className="notice warning">
            Já existe um caso para esta URL. Cada conteúdo só pode ser checado uma vez.{" "}
            <button type="button" className="ghost" onClick={() => onOpenCase(existing)}>
              Abrir o caso existente
            </button>
          </div>
        )}
        <label>
          Snapshot do conteúdo (CID no IPFS)
          <input placeholder="bafy…" value={cid} onChange={(e) => setCid(e.target.value)} />
          <span className="hint">Uma cópia do conteúdo guardada no IPFS, para o registro não depender da página original.</span>
        </label>
        <div>
          <button type="submit" className="primary" disabled={!hash || !cid.trim() || Boolean(existing)}>
            Submeter alegação
          </button>
        </div>
        {canonical && (
          <details className="technical">
            <summary>Dados técnicos</summary>
            <dl>
              <dt>URL normalizada</dt>
              <dd>
                <code>{canonical}</code>
              </dd>
              <dt>Hash do conteúdo</dt>
              <dd>
                <code>{hash}</code>
              </dd>
            </dl>
          </details>
        )}
      </form>
    </section>
  );
}
