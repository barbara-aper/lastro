// Lista de casos (mais novo primeiro) lida com listCases + getSummary de cada caso.
// Casos em Aberto aparecem destacados como "aguardando veredito" (D12).
import { useEffect, useState } from "react";
import { OUTCOMES, STATES, State, VERDICTS, caseContract, formatTime } from "../lib/chain.js";

export function CaseList({ app, selected, onSelect }) {
  const { hub, wallet, version, labelOf } = app;
  const [cases, setCases] = useState([]);

  useEffect(() => {
    let active = true;
    (async () => {
      const count = await hub.casesCount();
      const addresses = await hub.listCases(0n, count);
      const summaries = await Promise.all(addresses.map((a) => caseContract(a, wallet.provider).getSummary()));
      if (active) setCases(summaries.toReversed());
    })();
    return () => {
      active = false;
    };
  }, [hub.target, version]);

  return (
    <section className="card">
      <h2>Casos ({cases.length})</h2>
      {cases.length === 0 ? (
        <p className="muted">Nenhum caso ainda.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Caso</th>
              <th>Autor</th>
              <th>Estado</th>
              <th>Veredito</th>
              <th>Resultado</th>
              <th>Próximo prazo</th>
            </tr>
          </thead>
          <tbody>
            {cases.map((c) => {
              const state = Number(c.state);
              const deadline =
                state === State.Published ? c.contestationEndsAt : state === State.Contested || state === State.InReview ? c.reviewDeadline : 0;
              return (
                <tr
                  key={c.claimCase}
                  className={`${c.claimCase === selected ? "selected" : ""} ${state === State.Open ? "waiting" : ""}`}
                  onClick={() => onSelect(c.claimCase)}
                >
                  <td>
                    <code>{c.claimCase.slice(0, 10)}…</code>
                  </td>
                  <td>{labelOf(c.author)}</td>
                  <td>{state === State.Open ? "Aguardando veredito" : STATES[state]}</td>
                  <td>{VERDICTS[Number(c.finalVerdict) || Number(c.originalVerdict)]}</td>
                  <td>{OUTCOMES[Number(c.outcome)]}</td>
                  <td>{formatTime(deadline)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </section>
  );
}
