// Lista de casos (mais novo primeiro) lida com listCases + getSummary de cada caso, com filtro
// por etapa. Casos em Aberto aparecem como "aguardando veredito" (D12).
import { useEffect, useState } from "react";
import { OUTCOMES, State, VERDICTS, caseContract, formatTime } from "../lib/chain.js";
import { StateBadge } from "./ui.jsx";

const FILTERS = [
  ["todos", "Todos", () => true],
  ["andamento", "Em andamento", (s) => s !== State.Finalized],
  ["finalizados", "Finalizados", (s) => s === State.Finalized],
];

export function CaseList({ app, selected, onSelect }) {
  const { hub, wallet, version, labelOf } = app;
  const [cases, setCases] = useState(null);
  const [filter, setFilter] = useState("todos");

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

  const matches = FILTERS.find(([key]) => key === filter)[2];
  const shown = (cases ?? []).filter((c) => matches(Number(c.state)));

  return (
    <section className="card case-list" aria-label="Casos">
      <div className="row between">
        <h2>Casos {cases && <span className="count">{cases.length}</span>}</h2>
        <div className="chips" role="group" aria-label="Filtrar casos">
          {FILTERS.map(([key, label]) => (
            <button key={key} className={`chip ${filter === key ? "active" : ""}`} aria-pressed={filter === key} onClick={() => setFilter(key)}>
              {label}
            </button>
          ))}
        </div>
      </div>
      {cases === null ? (
        <p className="muted">Carregando casos…</p>
      ) : shown.length === 0 ? (
        <p className="muted">{cases.length === 0 ? "Nenhuma alegação submetida ainda." : "Nenhum caso neste filtro."}</p>
      ) : (
        <ul className="case-items">
          {shown.map((c) => {
            const state = Number(c.state);
            const verdict = Number(c.finalVerdict) || Number(c.originalVerdict);
            const deadline = state === State.Published ? c.contestationEndsAt : state === State.Contested || state === State.InReview ? c.reviewDeadline : 0n;
            return (
              <li key={c.claimCase}>
                <button
                  className={`case-item ${c.claimCase === selected ? "selected" : ""}`}
                  aria-current={c.claimCase === selected ? "true" : undefined}
                  onClick={() => onSelect(c.claimCase)}
                >
                  <span className="case-item-top">
                    <StateBadge state={state} />
                    <strong>{state === State.Open ? "Aguardando veredito" : VERDICTS[verdict]}</strong>
                  </span>
                  <span className="muted small">
                    Caso {labelOf(c.claimCase)} · agência {labelOf(c.author)}
                  </span>
                  <span className="muted small">
                    {state === State.Finalized ? `Resultado: ${OUTCOMES[Number(c.outcome)]}` : deadline > 0n ? `Prazo: ${formatTime(deadline)}` : "Sem prazo correndo"}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
