// Agencias ordenadas por reputacao (listAgencies + getAgency). Inclui descredenciadas (D07).
import { useEffect, useState } from "react";
import { describeError, formatTime } from "../lib/chain.js";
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

  return (
    <section className="card">
      <h2>Agências</h2>
      <p className="muted" role="status">
        {ready ? "Ranking atualizado ao vivo por ReputationUpdated." : "Conectando ao ranking de reputação..."}
      </p>
      {error && <p className="warning" role="alert">{error}</p>}
      <table>
        <thead>
          <tr>
            <th>Agência</th>
            <th>Situação</th>
            <th>Reputação</th>
            <th>Publicados</th>
            <th>Mantidos</th>
            <th>Revertidos</th>
            <th>Revisões</th>
            <th>Com a maioria</th>
            <th>Desde</th>
          </tr>
        </thead>
        <tbody>
          {agencies.map((a) => (
            <tr key={a.address}>
              <td>{labelOf(a.address)}</td>
              <td>{a.accredited ? "credenciada" : "descredenciada"}</td>
              <td>
                <strong>{String(a.reputation)}</strong>
              </td>
              <td>{String(a.verdictsPublished)}</td>
              <td>{String(a.verdictsUpheld)}</td>
              <td>{String(a.verdictsReverted)}</td>
              <td>{String(a.reviewsDone)}</td>
              <td>{String(a.reviewsWithMajority)}</td>
              <td>{formatTime(a.accreditedAt)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
