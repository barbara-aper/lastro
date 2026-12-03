// Pagina de um caso: dados do getSummary, painel com votos e as acoes do estado atual.
// As acoes aparecem pelo estado, nao pelo papel da conta: se a conta nao puder agir, o
// contrato reverte e a mensagem mostra o erro (util para validar as regras de acesso).
// Acoes com prazo encerrado ficam desabilitadas com a explicacao (D31).
import { useEffect, useState } from "react";
import { formatEther, parseEther } from "ethers";
import { OUTCOMES, STATES, State, VERDICTS, caseContract, formatTime } from "../lib/chain.js";
import { CONTEST_CLOSED, REVIEW_CLOSED, closedDeadlines } from "../lib/deadlines.js";

export function CaseDetail({ app, address, onClose }) {
  const { hub, wallet, version, send, labelOf, chainTime } = app;
  const claim = caseContract(address, wallet.signer);
  const [data, setData] = useState(null);
  const now = useTickingTime(chainTime);

  useEffect(() => {
    let active = true;
    (async () => {
      const [summary, config, panel, canFinalize, credits] = await Promise.all([
        claim.getSummary(),
        claim.config(),
        claim.getPanel(),
        claim.canFinalize(),
        claim.credits(wallet.account),
      ]);
      const votes = await Promise.all(panel.map((r) => claim.voteOf(r)));
      if (active) setData({ summary, config, panel, votes, canFinalize, credits });
    })();
    return () => {
      active = false;
    };
  }, [address, wallet.account, version]);

  if (!data) return null;
  const { summary: s, config, panel, votes, canFinalize, credits } = data;
  const state = Number(s.state);
  const closed = closedDeadlines({ state, contestationEndsAt: s.contestationEndsAt, reviewDeadline: s.reviewDeadline, now });

  return (
    <section className="card case">
      <div className="row between">
        <h2>
          Caso <code>{address}</code>
        </h2>
        <button onClick={onClose}>Fechar</button>
      </div>

      <dl>
        <dt>Estado</dt>
        <dd>{STATES[state]}</dd>
        <dt>contentHash</dt>
        <dd>
          <code>{s.contentHash}</code>
        </dd>
        <dt>Autor</dt>
        <dd>{labelOf(s.author)}</dd>
        <dt>Snapshot</dt>
        <dd>{s.snapshotCid}</dd>
        <dt>Veredito original</dt>
        <dd>
          {VERDICTS[Number(s.originalVerdict)]} {s.reportCid && <span className="muted">(relatório {s.reportCid})</span>}
        </dd>
        <dt>Fim da contestação</dt>
        <dd>
          <Deadline at={s.contestationEndsAt} now={now} active={state === State.Published} />
        </dd>
        <dt>Contestante</dt>
        <dd>
          {s.contestant === "0x0000000000000000000000000000000000000000" ? "—" : labelOf(s.contestant)}{" "}
          {s.stake > 0n && `· caução ${formatEther(s.stake)} ETH`} {s.contestationCid && <span className="muted">({s.contestationCid})</span>}
        </dd>
        <dt>Prazo da revisão</dt>
        <dd>
          <Deadline at={s.reviewDeadline} now={now} active={state === State.Contested || state === State.InReview} />
        </dd>
        <dt>Painel</dt>
        <dd>
          {panel.length}/{String(config.panelSize)} membros · {String(s.votesCast)} votos (quórum {String(config.minVotes)})
          <ul>
            {panel.map((r, i) => (
              <li key={r}>
                {labelOf(r)}: {Number(votes[i]) ? VERDICTS[Number(votes[i])] : "não votou"}
              </li>
            ))}
          </ul>
        </dd>
        <dt>Resultado</dt>
        <dd>
          {OUTCOMES[Number(s.outcome)]} {Number(s.finalVerdict) > 0 && `· veredito final ${VERDICTS[Number(s.finalVerdict)]}`}
        </dd>
      </dl>

      <h3>Ações</h3>
      {state === State.Open && <PublishForm onSend={(v, cid) => send("Publicar veredito", () => claim.publishVerdict(v, cid))} />}
      {state === State.Published && (
        <ContestForm
          minStake={config.minStake}
          closed={closed.contest}
          onSend={(cid, value) => send("Contestar", () => claim.contest(cid, { value }))}
        />
      )}
      {state === State.Contested && (
        <button disabled={closed.review} onClick={() => send("Entrar no painel", () => claim.joinPanel())}>
          Entrar no painel
        </button>
      )}
      {state === State.InReview && <VoteForm closed={closed.review} onSend={(v) => send("Votar", () => claim.castVote(v))} />}
      {closed.contest && <p className="muted">{CONTEST_CLOSED}</p>}
      {closed.review && <p className="muted">{REVIEW_CLOSED}</p>}
      {canFinalize && (
        <button className="primary" onClick={() => send("Finalizar caso", () => hub.finalizeCase(s.contentHash))}>
          Finalizar caso (qualquer conta)
        </button>
      )}
      {credits > 0n && (
        <button className="primary" onClick={() => send("Sacar", () => claim.withdraw())}>
          Sacar {formatEther(credits)} ETH
        </button>
      )}
      {state === State.Finalized && credits === 0n && <p className="muted">Caso finalizado; esta conta não tem saldo a sacar.</p>}
    </section>
  );
}

/// Relogio da cadeia estimado: parte do timestamp do ultimo bloco e anda um segundo por segundo
/// ate chegar o proximo bloco, que o reancora.
function useTickingTime(chainTime) {
  const [now, setNow] = useState(Number(chainTime));
  useEffect(() => {
    setNow(Number(chainTime));
    const timer = window.setInterval(() => setNow((t) => t + 1), 1_000);
    return () => window.clearInterval(timer);
  }, [chainTime]);
  return now;
}

/// Prazo; no prazo que esta correndo, mostra quanto falta pelo relogio da cadeia.
function Deadline({ at, now, active }) {
  const deadline = Number(at);
  if (deadline === 0) return "—";
  const left = Math.max(0, deadline - now);
  const minutes = String(Math.floor(left / 60)).padStart(2, "0");
  const seconds = String(left % 60).padStart(2, "0");
  return (
    <>
      {formatTime(at)}{" "}
      {active && (
        <span className="muted countdown" role="timer">
          ({left > 0 ? `faltam ${minutes}:${seconds}` : "00:00 · prazo encerrado, pode finalizar"})
        </span>
      )}
    </>
  );
}

function VerdictSelect({ value, onChange, disabled }) {
  return (
    <select value={value} disabled={disabled} onChange={(e) => onChange(Number(e.target.value))}>
      {VERDICTS.map((label, i) => i > 0 && <option key={i} value={i}>{label}</option>)}
    </select>
  );
}

function PublishForm({ onSend }) {
  const [verdict, setVerdict] = useState(1);
  const [cid, setCid] = useState("");
  return (
    <div className="row">
      <VerdictSelect value={verdict} onChange={setVerdict} />
      <input placeholder="CID do relatório" value={cid} onChange={(e) => setCid(e.target.value)} />
      <button onClick={() => onSend(verdict, cid)}>Publicar veredito</button>
    </div>
  );
}

function ContestForm({ minStake, closed, onSend }) {
  const [cid, setCid] = useState("");
  const [stake, setStake] = useState(formatEther(minStake));
  return (
    <div className="row">
      <input placeholder="CID da justificativa" value={cid} disabled={closed} onChange={(e) => setCid(e.target.value)} />
      <label>
        Caução (ETH) <input value={stake} disabled={closed} onChange={(e) => setStake(e.target.value)} />
      </label>
      <button disabled={closed} onClick={() => onSend(cid, parseEther(stake || "0"))}>
        Contestar
      </button>
    </div>
  );
}

function VoteForm({ closed, onSend }) {
  const [verdict, setVerdict] = useState(1);
  return (
    <div className="row">
      <VerdictSelect value={verdict} onChange={setVerdict} disabled={closed} />
      <button disabled={closed} onClick={() => onSend(verdict)}>
        Votar
      </button>
    </div>
  );
}
