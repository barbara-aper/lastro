// Pagina de um caso: o que ele espera agora, o que a conta conectada pode fazer, o resumo e os
// dados tecnicos recolhidos. As acoes seguem o papel da conta (D34, lib/permissions.js): o que
// a conta nao pode fazer aparece desabilitado com o motivo, em vez de reverter na carteira.
// Acoes com prazo encerrado tambem ficam desabilitadas com a explicacao (D31).
import { useEffect, useState } from "react";
import { formatEther, parseEther } from "ethers";
import { OUTCOMES, State, VERDICTS, caseContract, formatTime } from "../lib/chain.js";
import { closedDeadlines } from "../lib/deadlines.js";
import { caseActions, nextStep } from "../lib/permissions.js";
import { Address, ConfirmButton, StateBadge } from "./ui.jsx";

const ZERO = "0x0000000000000000000000000000000000000000";
const STEPS = ["Aberto", "Publicado", "Contestado", "Em revisão", "Finalizado"];

export function CaseDetail({ app, address, onClose }) {
  const { hub, wallet, version, send, labelOf, chainTime, accredited } = app;
  const claim = caseContract(address, wallet.signer);
  const [data, setData] = useState(null);
  const now = useTickingTime(chainTime);

  useEffect(() => {
    let active = true;
    setData(null);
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

  if (!data) {
    return (
      <section className="card case-detail" aria-busy="true" aria-label="Carregando o caso">
        <div className="skeleton line w40" />
        <div className="skeleton line w100" />
        <div className="skeleton block" />
        <div className="skeleton line w60" />
        <div className="skeleton line w80" />
      </section>
    );
  }

  const { summary: s, config, panel, votes, canFinalize, credits } = data;
  const state = Number(s.state);
  const closed = closedDeadlines({ state, contestationEndsAt: s.contestationEndsAt, reviewDeadline: s.reviewDeadline, now });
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
  const hasContestant = s.contestant !== ZERO;
  const finalVerdict = Number(s.finalVerdict);
  const anyAction = Object.values(actions).some((a) => a.show);

  return (
    <section className="card case-detail" aria-label="Detalhes do caso">
      <div className="row between">
        <div className="case-title">
          <StateBadge state={state} />
          <h2>Caso {labelOf(address)}</h2>
        </div>
        <button className="ghost" onClick={onClose} aria-label="Fechar caso">
          Fechar
        </button>
      </div>

      <ol className="stepper" aria-label="Etapas do caso">
        {STEPS.map((label, i) => (
          <li key={label} className={i < state ? "done" : i === state ? "current" : ""} aria-current={i === state ? "step" : undefined}>
            {label}
          </li>
        ))}
      </ol>

      <p className="next-step">{nextStep({ state, panel, panelSize: config.panelSize, votesCast: s.votesCast, minVotes: config.minVotes, canFinalize })}</p>

      {anyAction && (
        <div className="actions">
          <h3>O que você pode fazer</h3>
          {actions.publish.show && (
            <ActionBlock title="Publicar o veredito" action={actions.publish}>
              <PublishForm disabled={!actions.publish.enabled} onSend={(v, cid) => send("Publicar veredito", () => claim.publishVerdict(v, cid))} />
            </ActionBlock>
          )}
          {actions.contest.show && (
            <ActionBlock title="Contestar o veredito" action={actions.contest}>
              <ContestForm
                minStake={config.minStake}
                disabled={!actions.contest.enabled}
                onSend={(cid, value) => send("Contestar", () => claim.contest(cid, { value }))}
              />
            </ActionBlock>
          )}
          {actions.joinPanel.show && (
            <ActionBlock title="Revisar o caso" action={actions.joinPanel}>
              <p className="hint">Entre no painel de revisão para votar no veredito correto quando o painel estiver completo.</p>
              <button className="primary" disabled={!actions.joinPanel.enabled} onClick={() => send("Entrar no painel", () => claim.joinPanel())}>
                Entrar no painel
              </button>
            </ActionBlock>
          )}
          {actions.vote.show && (
            <ActionBlock title="Votar" action={actions.vote}>
              <VoteForm disabled={!actions.vote.enabled} onSend={(v) => send("Votar", () => claim.castVote(v))} />
            </ActionBlock>
          )}
          {actions.finalize.show && (
            <ActionBlock title="Finalizar o caso" action={actions.finalize}>
              <p className="hint">Apura o resultado e atualiza a reputação das agências. Qualquer conta pode fazer isso.</p>
              <button className="primary" onClick={() => send("Finalizar caso", () => hub.finalizeCase(s.contentHash))}>
                Finalizar caso
              </button>
            </ActionBlock>
          )}
          {actions.withdraw.show && (
            <ActionBlock title="Sacar seu saldo" action={actions.withdraw}>
              <button className="primary" onClick={() => send("Sacar", () => claim.withdraw())}>
                Sacar {formatEther(credits)} ETH
              </button>
            </ActionBlock>
          )}
        </div>
      )}

      <h3>Resumo</h3>
      <dl>
        <dt>Agência autora</dt>
        <dd>
          <Address address={s.author} label={labelOf(s.author)} />
        </dd>
        <dt>Veredito publicado</dt>
        <dd>{Number(s.originalVerdict) ? VERDICTS[Number(s.originalVerdict)] : "ainda não publicado"}</dd>
        {state === State.Published && (
          <>
            <dt>Contestação até</dt>
            <dd>
              <Deadline at={s.contestationEndsAt} now={now} />
            </dd>
          </>
        )}
        {hasContestant && (
          <>
            <dt>Contestada por</dt>
            <dd>
              <Address address={s.contestant} label={labelOf(s.contestant)} /> · caução de {formatEther(s.stake)} ETH
            </dd>
          </>
        )}
        {(state === State.Contested || state === State.InReview) && (
          <>
            <dt>Revisão até</dt>
            <dd>
              <Deadline at={s.reviewDeadline} now={now} />
            </dd>
          </>
        )}
        {hasContestant && (
          <>
            <dt>Painel de revisão</dt>
            <dd>
              {panel.length} de {String(config.panelSize)} agências · {String(s.votesCast)} voto(s), quórum de {String(config.minVotes)}
              {panel.length > 0 && (
                <ul>
                  {panel.map((r, i) => (
                    <li key={r}>
                      {labelOf(r)}: {Number(votes[i]) ? VERDICTS[Number(votes[i])] : "ainda não votou"}
                    </li>
                  ))}
                </ul>
              )}
            </dd>
          </>
        )}
        {state === State.Finalized && (
          <>
            <dt>Resultado</dt>
            <dd>
              <strong>{OUTCOMES[Number(s.outcome)]}</strong>
              {finalVerdict > 0 && ` · veredito final: ${VERDICTS[finalVerdict]}`}
            </dd>
          </>
        )}
      </dl>

      <details className="technical">
        <summary>Dados técnicos</summary>
        <dl>
          <dt>Contrato do caso</dt>
          <dd>
            <Address address={address} full />
          </dd>
          <dt>Hash do conteúdo</dt>
          <dd>
            <code>{s.contentHash}</code>
          </dd>
          <dt>Snapshot (IPFS)</dt>
          <dd>{s.snapshotCid || "—"}</dd>
          <dt>Relatório (IPFS)</dt>
          <dd>{s.reportCid || "—"}</dd>
          <dt>Justificativa (IPFS)</dt>
          <dd>{s.contestationCid || "—"}</dd>
          <dt>Fim da contestação</dt>
          <dd>{formatTime(s.contestationEndsAt)}</dd>
          <dt>Prazo da revisão</dt>
          <dd>{formatTime(s.reviewDeadline)}</dd>
        </dl>
      </details>
    </section>
  );
}

/// Bloco de uma acao: titulo, motivo quando indisponivel e o formulario.
function ActionBlock({ title, action, children }) {
  return (
    <div className={`action ${action.enabled ? "" : "unavailable"}`}>
      <h4>{title}</h4>
      {action.reason && <p className="reason">{action.reason}</p>}
      {children}
    </div>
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

/// Prazo com quanto falta pelo relogio da cadeia.
function Deadline({ at, now }) {
  const deadline = Number(at);
  if (deadline === 0) return "—";
  const left = Math.max(0, deadline - now);
  const minutes = String(Math.floor(left / 60)).padStart(2, "0");
  const seconds = String(left % 60).padStart(2, "0");
  return (
    <>
      {formatTime(at)}{" "}
      <span className={`countdown ${left > 0 ? "" : "ended"}`} role="timer">
        {left > 0 ? `faltam ${minutes}:${seconds}` : "prazo encerrado"}
      </span>
    </>
  );
}

function VerdictSelect({ value, onChange, disabled, label }) {
  return (
    <label>
      {label}
      <select value={value} disabled={disabled} onChange={(e) => onChange(Number(e.target.value))}>
        {VERDICTS.map((text, i) => i > 0 && <option key={i} value={i}>{text}</option>)}
      </select>
    </label>
  );
}

function PublishForm({ disabled, onSend }) {
  const [verdict, setVerdict] = useState(1);
  const [cid, setCid] = useState("");
  const ready = cid.trim() !== "";
  return (
    <div className="form-grid">
      <VerdictSelect label="Veredito" value={verdict} onChange={setVerdict} disabled={disabled} />
      <label>
        Relatório da checagem (CID no IPFS)
        <input placeholder="bafy…" value={cid} disabled={disabled} onChange={(e) => setCid(e.target.value)} />
      </label>
      <ConfirmButton
        disabled={disabled || !ready}
        confirm={`Publicar o veredito "${VERDICTS[verdict]}"? Depois de publicado, ele não pode ser alterado.`}
        onConfirm={() => onSend(verdict, cid.trim())}
      >
        Publicar veredito
      </ConfirmButton>
    </div>
  );
}

function ContestForm({ minStake, disabled, onSend }) {
  const [cid, setCid] = useState("");
  const [stake, setStake] = useState(formatEther(minStake));
  let value = null;
  try {
    value = parseEther(stake.trim() || "0");
  } catch {
    value = null;
  }
  const stakeError = value === null ? "Informe um valor em ETH, por exemplo 0.001." : value < minStake ? `A caução mínima é ${formatEther(minStake)} ETH.` : "";
  const ready = cid.trim() !== "" && !stakeError;
  return (
    <div className="form-grid">
      <label>
        Justificativa da contestação (CID no IPFS)
        <input placeholder="bafy…" value={cid} disabled={disabled} onChange={(e) => setCid(e.target.value)} />
      </label>
      <label>
        Caução (ETH)
        <input value={stake} disabled={disabled} inputMode="decimal" onChange={(e) => setStake(e.target.value)} />
      </label>
      {!disabled && stakeError && <p className="field-error">{stakeError}</p>}
      <p className="hint">A caução volta para você se o veredito for revertido ou o resultado for inconclusivo. Se o painel mantiver o veredito, ela é dividida entre os revisores da maioria.</p>
      <ConfirmButton
        disabled={disabled || !ready}
        confirm={`Contestar este veredito depositando ${stake.trim()} ETH de caução?`}
        onConfirm={() => onSend(cid.trim(), value)}
      >
        Contestar
      </ConfirmButton>
    </div>
  );
}

function VoteForm({ disabled, onSend }) {
  const [verdict, setVerdict] = useState(1);
  return (
    <div className="form-grid">
      <VerdictSelect label="Seu voto" value={verdict} onChange={setVerdict} disabled={disabled} />
      <ConfirmButton
        disabled={disabled}
        confirm={`Votar "${VERDICTS[verdict]}"? O voto não pode ser alterado.`}
        onConfirm={() => onSend(verdict)}
      >
        Votar
      </ConfirmButton>
    </div>
  );
}
