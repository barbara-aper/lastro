// Pagina de um caso: dados do getSummary, painel com votos e as acoes do estado atual.
// As acoes aparecem pelo estado, nao pelo papel da conta: se a conta nao puder agir, o
// contrato reverte e a mensagem mostra o erro (util para validar as regras de acesso).
import { useEffect, useState } from "react";
import { formatEther, parseEther } from "ethers";
import { OUTCOMES, STATES, State, VERDICTS, caseContract, formatTime } from "../lib/chain.js";

export function CaseDetail({ app, address, onClose }) {
  const { hub, wallet, version, send, labelOf, chainTime } = app;
  const claim = caseContract(address, wallet.signer);
  const [data, setData] = useState(null);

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
          <Deadline at={s.contestationEndsAt} now={chainTime} active={state === State.Published} />
        </dd>
        <dt>Contestante</dt>
        <dd>
          {s.contestant === "0x0000000000000000000000000000000000000000" ? "—" : labelOf(s.contestant)}{" "}
          {s.stake > 0n && `· caução ${formatEther(s.stake)} ETH`} {s.contestationCid && <span className="muted">({s.contestationCid})</span>}
        </dd>
        <dt>Prazo da revisão</dt>
        <dd>
          <Deadline at={s.reviewDeadline} now={chainTime} active={state === State.Contested || state === State.InReview} />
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
        <ContestForm minStake={config.minStake} onSend={(cid, value) => send("Contestar", () => claim.contest(cid, { value }))} />
      )}
      {state === State.Contested && <button onClick={() => send("Entrar no painel", () => claim.joinPanel())}>Entrar no painel</button>}
      {state === State.InReview && <VoteForm onSend={(v) => send("Votar", () => claim.castVote(v))} />}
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

/// Prazo; no prazo que esta correndo, mostra quanto falta pelo relogio da cadeia.
function Deadline({ at, now, active }) {
  const deadline = Number(at);
  const chainTime = Number(now);
  const [currentTime, setCurrentTime] = useState(chainTime);

  useEffect(() => {
    setCurrentTime(chainTime);
    if (!active || deadline <= chainTime) return;

    const timer = window.setInterval(() => {
      setCurrentTime((current) => {
        const next = Math.min(current + 1, deadline);
        if (next === deadline) window.clearInterval(timer);
        return next;
      });
    }, 1_000);
    return () => window.clearInterval(timer);
  }, [active, chainTime, deadline]);

  if (deadline === 0) return "—";
  const left = Math.max(0, deadline - currentTime);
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

function VerdictSelect({ value, onChange }) {
  return (
    <select value={value} onChange={(e) => onChange(Number(e.target.value))}>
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

function ContestForm({ minStake, onSend }) {
  const [cid, setCid] = useState("");
  const [stake, setStake] = useState(formatEther(minStake));
  return (
    <div className="row">
      <input placeholder="CID da justificativa" value={cid} onChange={(e) => setCid(e.target.value)} />
      <label>
        Caução (ETH) <input value={stake} onChange={(e) => setStake(e.target.value)} />
      </label>
      <button onClick={() => onSend(cid, parseEther(stake || "0"))}>Contestar</button>
    </div>
  );
}

function VoteForm({ onSend }) {
  const [verdict, setVerdict] = useState(1);
  return (
    <div className="row">
      <VerdictSelect value={verdict} onChange={setVerdict} />
      <button onClick={() => onSend(verdict)}>Votar</button>
    </div>
  );
}
