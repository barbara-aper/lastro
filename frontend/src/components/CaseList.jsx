// Lista de casos (mais novo primeiro) lida com listCases + getSummary de cada caso, com filtro
// por etapa. Casos em Aberto aparecem como "aguardando veredito" (D12). Os casos em que a
// conta conectada tem algo a fazer (publicar, votar, sacar) ganham o selo "Aguarda você", pelas
// mesmas regras da pagina do caso (lib/permissions.js).
import { useEffect, useState } from "react";
import { OUTCOMES, State, VERDICTS, caseContract, formatTime } from "../lib/chain.js";
import { closedDeadlines } from "../lib/deadlines.js";
import { caseActions } from "../lib/permissions.js";
import { StateBadge } from "./ui.jsx";

const FILTERS = [
  ["todos", "Todos", () => true],
  ["voce", "Aguarda você", (c) => c.mine],
  ["andamento", "Em andamento", (c) => c.state !== State.Finalized],
  ["finalizados", "Finalizados", (c) => c.state === State.Finalized],
];

export function CaseList({ app, selected, onSelect }) {
  const { hub, wallet, version, labelOf, accredited, chainTime } = app;
  const [cases, setCases] = useState(null);
  const [filter, setFilter] = useState("todos");

  useEffect(() => {
    let active = true;
    (async () => {
      const count = await hub.casesCount();
      const addresses = await hub.listCases(0n, count);
      const loaded = await Promise.all(addresses.map((a) => loadCase(a, wallet, accredited, chainTime)));
      if (active) setCases(loaded.toReversed());
    })();
    return () => {
      active = false;
    };
  }, [hub.target, wallet.account, accredited, version]);

  const matches = FILTERS.find(([key]) => key === filter)[2];
  const shown = (cases ?? []).filter(matches);
  const mineCount = (cases ?? []).filter((c) => c.mine).length;

  return (
    <section className="card case-list" aria-label="Casos">
      <div className="row between">
        <h2>Casos {cases && <span className="count">{cases.length}</span>}</h2>
      </div>
      <div className="chips" role="group" aria-label="Filtrar casos">
        {FILTERS.map(([key, label]) => (
          <button key={key} className={`chip ${filter === key ? "active" : ""}`} aria-pressed={filter === key} onClick={() => setFilter(key)}>
            {label}
            {key === "voce" && mineCount > 0 && <span className="chip-count">{mineCount}</span>}
          </button>
        ))}
      </div>
      {cases === null ? (
        <ul className="case-items" aria-busy="true" aria-label="Carregando casos">
          {[0, 1, 2].map((i) => (
            <li key={i} className="skeleton case-skeleton" />
          ))}
        </ul>
      ) : shown.length === 0 ? (
        <EmptyState total={cases.length} filter={filter} />
      ) : (
        <ul className="case-items">
          {shown.map((c) => (
            <li key={c.address}>
              <button
                className={`case-item ${c.address === selected ? "selected" : ""} ${c.mine ? "mine" : ""}`}
                aria-current={c.address === selected ? "true" : undefined}
                onClick={() => onSelect(c.address)}
              >
                <span className="case-item-top">
                  <StateBadge state={c.state} />
                  <strong>{c.state === State.Open ? "Aguardando veredito" : VERDICTS[c.verdict]}</strong>
                  {c.mine && <span className="badge you">Aguarda você</span>}
                </span>
                <span className="muted small">
                  Caso {labelOf(c.address)} · agência {labelOf(c.author)}
                </span>
                <span className="muted small">
                  {c.state === State.Finalized
                    ? `Resultado: ${OUTCOMES[c.outcome]}`
                    : c.canFinalize
                      ? "Pronto para finalizar"
                      : c.deadline > 0n
                        ? `Prazo: ${formatTime(c.deadline)}`
                        : "Sem prazo correndo"}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function EmptyState({ total, filter }) {
  const text =
    total === 0
      ? "Nenhuma alegação submetida ainda. Quando uma agência submeter um conteúdo para checagem, ele aparece aqui."
      : filter === "voce"
        ? "Nenhum caso esperando por você agora."
        : "Nenhum caso neste filtro.";
  return <p className="empty">{text}</p>;
}

/// Resumo do caso para a lista, com o calculo de "aguarda voce".
async function loadCase(address, wallet, accredited, chainTime) {
  const claim = caseContract(address, wallet.provider);
  const [s, panel, canFinalize, credits, config] = await Promise.all([
    claim.getSummary(),
    claim.getPanel(),
    claim.canFinalize(),
    claim.credits(wallet.account),
    claim.config(),
  ]);
  const votes = await Promise.all(panel.map((r) => claim.voteOf(r)));
  const state = Number(s.state);
  const closed = closedDeadlines({ state, contestationEndsAt: s.contestationEndsAt, reviewDeadline: s.reviewDeadline, now: chainTime });
  const actions = caseActions({
    state,
    account: wallet.account,
    author: s.author,
    contestant: s.contestant,
    panel,
    votes,
    panelSize: config.panelSize,
    accredited,
    closed,
    canFinalize,
    credits,
  });
  return {
    address,
    state,
    author: s.author,
    verdict: Number(s.finalVerdict) || Number(s.originalVerdict),
    outcome: Number(s.outcome),
    deadline: state === State.Published ? s.contestationEndsAt : state === State.Contested || state === State.InReview ? s.reviewDeadline : 0n,
    canFinalize,
    mine: actions.publish.enabled || actions.vote.enabled || actions.withdraw.enabled,
  };
}
