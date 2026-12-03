// Administracao: credenciar, descredenciar e alterar a configuracao (vale para casos novos).
// O endereco e validado antes da transacao (F41) e pode ser escolhido entre as agencias ja
// registradas (F40). Credenciar e Descredenciar so ficam habilitados quando fazem sentido para a
// situacao atual da agencia (D34), e a configuracao e validada antes de enviar.
import { useEffect, useState } from "react";
import { formatEther, isAddress, parseEther } from "ethers";
import { loadAgencyRanking } from "../lib/reputation-ranking.js";
import { ConfirmButton } from "./ui.jsx";

export function OwnerPanel({ app }) {
  const { hub, send, config, version, labelOf } = app;
  const [agency, setAgency] = useState("");
  const [form, setForm] = useState(null);
  const [registered, setRegistered] = useState([]);

  useEffect(() => {
    let active = true;
    loadAgencyRanking(hub)
      .then((ranking) => active && setRegistered(ranking))
      .catch(() => active && setRegistered([]));
    return () => {
      active = false;
    };
  }, [hub.target, version]);

  // Formulario comeca com a configuracao vigente.
  useEffect(() => {
    setForm({
      contestationWindow: String(config.contestationWindow),
      reviewWindow: String(config.reviewWindow),
      minStake: formatEther(config.minStake),
      panelSize: String(config.panelSize),
      minVotes: String(config.minVotes),
    });
  }, [config]);

  const trimmed = agency.trim();
  const valid = trimmed !== "" && isAddress(trimmed);
  const known = valid ? registered.find((a) => a.address.toLowerCase() === trimmed.toLowerCase()) : null;
  const status = !valid ? null : known?.accredited ? "credenciada" : known ? "descredenciada" : "nova";

  async function act(label, call) {
    if (await send(label, call)) setAgency("");
  }

  return (
    <div className="stack">
      <section className="card">
        <h2>Credenciamento de agências</h2>
        <p className="muted">Agências credenciadas podem submeter alegações, publicar vereditos, contestar e revisar casos.</p>
        <div className="form-grid">
          <label>
            Agência já registrada
            <select value={known ? known.address : ""} onChange={(e) => setAgency(e.target.value)}>
              <option value="">Escolher…</option>
              {registered.map((a) => (
                <option key={a.address} value={a.address}>
                  {labelOf(a.address)} · {a.accredited ? "credenciada" : "descredenciada"}
                </option>
              ))}
            </select>
          </label>
          <label>
            Ou o endereço de uma nova agência
            <input placeholder="0x…" value={agency} onChange={(e) => setAgency(e.target.value)} aria-invalid={trimmed !== "" && !valid} />
          </label>
        </div>
        {trimmed && !valid && (
          <p className="field-error" role="alert">
            Endereço inválido: use o formato 0x seguido de 40 caracteres hexadecimais.
          </p>
        )}
        {status && (
          <p className="hint">
            {status === "credenciada"
              ? "Esta agência está credenciada."
              : status === "descredenciada"
                ? "Esta agência foi descredenciada. Ao credenciá-la de novo, ela mantém a reputação que tinha."
                : "Agência nova: começa com reputação 100."}
          </p>
        )}
        <div className="row">
          <button className="primary" disabled={!valid || status === "credenciada"} onClick={() => act("Credenciar", () => hub.accreditAgency(trimmed))}>
            Credenciar
          </button>
          <ConfirmButton
            className="danger"
            disabled={status !== "credenciada"}
            confirm="Descredenciar esta agência? Ela deixa de poder submeter, publicar, contestar e votar. A reputação é mantida."
            onConfirm={() => act("Descredenciar", () => hub.revokeAgency(trimmed))}
          >
            Descredenciar
          </ConfirmButton>
        </div>
      </section>

      {form && <ConfigForm form={form} setForm={setForm} onSave={(cfg) => send("Alterar configuração", () => hub.setConfig(cfg))} />}
    </div>
  );
}

/// Configuracao dos casos novos, com as mesmas regras de _validateConfig do Hub.
function ConfigForm({ form, setForm, onSave }) {
  const int = (v) => (/^\d+$/.test(v.trim()) ? BigInt(v.trim()) : null);
  const contestation = int(form.contestationWindow);
  const review = int(form.reviewWindow);
  const panel = int(form.panelSize);
  const votes = int(form.minVotes);
  let stake = null;
  try {
    stake = parseEther(form.minStake.trim() || "x");
  } catch {
    stake = null;
  }

  const errors = [];
  if (!contestation || !review) errors.push("Os prazos precisam ser números inteiros de segundos maiores que zero.");
  if (stake === null) errors.push("Informe a caução mínima em ETH, por exemplo 0.001.");
  if (!panel || panel > 255n) errors.push("O painel precisa ter entre 1 e 255 agências.");
  if (!votes || (panel && votes > panel)) errors.push("O quórum precisa estar entre 1 e o tamanho do painel.");

  function save(e) {
    e.preventDefault();
    if (errors.length) return;
    onSave({ contestationWindow: contestation, reviewWindow: review, minStake: stake, panelSize: panel, minVotes: votes });
  }

  const field = (name, label, hint) => (
    <label>
      {label}
      <input value={form[name]} inputMode="decimal" onChange={(e) => setForm({ ...form, [name]: e.target.value })} />
      {hint && <span className="hint">{hint}</span>}
    </label>
  );

  return (
    <section className="card">
      <h2>Configuração dos novos casos</h2>
      <p className="muted">Vale só para casos submetidos depois da alteração; os casos existentes mantêm a configuração com que foram criados.</p>
      <form onSubmit={save}>
        <div className="form-grid">
          {field("contestationWindow", "Janela de contestação (segundos)", contestation ? humanDuration(contestation) : "")}
          {field("reviewWindow", "Prazo de revisão (segundos)", review ? humanDuration(review) : "")}
          {field("minStake", "Caução mínima (ETH)")}
          {field("panelSize", "Agências no painel")}
          {field("minVotes", "Quórum (votos mínimos)")}
        </div>
        {errors.map((msg) => (
          <p key={msg} className="field-error">
            {msg}
          </p>
        ))}
        <button type="submit" className="primary" disabled={errors.length > 0}>
          Salvar configuração
        </button>
      </form>
    </section>
  );
}

function humanDuration(seconds) {
  const s = Number(seconds);
  if (s < 60) return `${s} s`;
  if (s < 3600) return `${Math.round((s / 60) * 10) / 10} min`;
  return `${Math.round((s / 3600) * 10) / 10} h`;
}
