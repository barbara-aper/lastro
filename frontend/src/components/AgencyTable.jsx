// Agencias ordenadas por reputacao (listAgencies + getAgency). Inclui descredenciadas (D07).
import { useEffect, useState } from "react";
import { describeError, formatTime } from "../lib/chain.js";
import { CopyButton } from "./ui.jsx";
import { loadAgencyRanking, subscribeReputationRanking } from "../lib/reputation-ranking.js";

export function AgencyTable({ app }) {
  const { hub, version, labelOf } = app;
  const [agencies, setAgencies] = useState([]);
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    loadAgencyRanking(hub)
      .then((ranking) => {
        if (!active) return;
        setAgencies(ranking);
        setError("");
      })
      .catch((cause) => {
        if (active) setError(`Não foi possível carregar as agências: ${describeError(cause)}`);
      });
    return () => {
      active = false;
    };
  }, [hub.target, version]);

  useEffect(() => {
    let active = true;
    setReady(false);
    const stop = subscribeReputationRanking({
      hub,
      onUpdate: (ranking) => {
        if (!active) return;
        setAgencies(ranking);
        setError("");
      },
      onReady: () => {
        if (active) setReady(true);
      },
      onError: (cause) => {
        if (active) setError(`Não foi possível acompanhar a reputação: ${describeError(cause)}`);
      },
    });
    return () => {
      active = false;
      stop().catch((cause) => console.error("Falha ao remover listener do ranking:", cause));
    };
  }, [hub.target, hub.runner]);

  const maxReputation = Math.max(100, ...agencies.map((a) => Number(a.reputation)));

  return (
    <section className="card">
      <h2>Agências</h2>
      <p className="muted" role="status">
        Ordenadas por reputação, que começa em 100. Sobe quando o veredito da agência é mantido, quando a contestação dela é
        aceita ou quando ela vota com a maioria do painel; cai quando o veredito é revertido ou a contestação é rejeitada.{" "}
        <span className="small">
          <span className={`dot ${ready ? "live" : ""}`} aria-hidden="true" />
          {ready ? "Atualizado automaticamente." : "Conectando…"}
        </span>
      </p>
      {error && <p className="notice error" role="alert">{error}</p>}
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>#</th>
              <th>Agência</th>
              <th>Situação</th>
              <th className="num">Reputação</th>
              <th className="num" title="Vereditos publicados">Publicados</th>
              <th className="num" title="Vereditos mantidos após contestação ou sem contestação">Mantidos</th>
              <th className="num" title="Vereditos revertidos pelo painel">Revertidos</th>
              <th className="num" title="Participações em painéis de revisão">Revisões</th>
              <th className="num" title="Votos alinhados com a maioria do painel">Com a maioria</th>
              <th>Credenciada em</th>
            </tr>
          </thead>
          <tbody>
            {agencies.length === 0 && (
              <tr>
                <td colSpan={10} className="empty">
                  Nenhuma agência credenciada ainda.
                </td>
              </tr>
            )}
            {agencies.map((a, i) => (
              <tr key={a.address} className={a.accredited ? "" : "inactive"}>
                <td className="muted">{i + 1}</td>
                <td>
                  <AgencyAddress address={a.address} label={labelOf(a.address)} />
                </td>
                <td>
                  <span className={`badge ${a.accredited ? "ok" : "muted-badge"}`}>{a.accredited ? "Credenciada" : "Descredenciada"}</span>
                </td>
                <td className="num">
                  <ReputationBar value={Number(a.reputation)} max={maxReputation} />
                </td>
                <td className="num">{String(a.verdictsPublished)}</td>
                <td className="num">{String(a.verdictsUpheld)}</td>
                <td className="num">{String(a.verdictsReverted)}</td>
                <td className="num">{String(a.reviewsDone)}</td>
                <td className="num">{String(a.reviewsWithMajority)}</td>
                <td>{formatTime(a.accreditedAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/// Reputacao com uma barra proporcional a maior reputacao da lista (100 no minimo).
function ReputationBar({ value, max }) {
  const width = Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <span className="rep">
      <span className="rep-bar" aria-hidden="true">
        <span style={{ width: `${width}%` }} className={value < 100 ? "low" : ""} />
      </span>
      <strong>{value}</strong>
    </span>
  );
}

/// Endereco completo da agencia com botao de copiar (F40). O rotulo "#n" so aparece no no local.
function AgencyAddress({ address, label }) {
  const tag = label.startsWith("#") ? label.split(" ")[0] : "";
  return (
    <span className="address">
      {tag && <span className="muted">{tag} </span>}
      <code>{address}</code> <CopyButton text={address} />
    </span>
  );
}
