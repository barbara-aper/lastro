// Painel do dono: credenciar, descredenciar e alterar a configuracao (vale para casos novos).
// O endereco e validado antes da transacao (F41) e pode ser escolhido entre as agencias ja
// registradas (F40).
import { useEffect, useState } from "react";
import { formatEther, isAddress, parseEther } from "ethers";
import { loadAgencyRanking } from "../lib/reputation-ranking.js";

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

  const trimmed = agency.trim();
  const addressError =
    trimmed && !isAddress(trimmed) ? "Endereço inválido: use o formato 0x seguido de 40 caracteres hexadecimais." : "";
  const canSendAgency = trimmed !== "" && !addressError;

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

  function saveConfig(e) {
    e.preventDefault();
    send("Alterar configuracao", () =>
      hub.setConfig({
        contestationWindow: BigInt(form.contestationWindow),
        reviewWindow: BigInt(form.reviewWindow),
        minStake: parseEther(form.minStake),
        panelSize: BigInt(form.panelSize),
        minVotes: BigInt(form.minVotes),
      }),
    );
  }

  const field = (name, label) => (
    <label>
      {label}
      <input value={form[name]} onChange={(e) => setForm({ ...form, [name]: e.target.value })} />
    </label>
  );

  return (
    <section className="card">
      <h2>Painel do dono</h2>
      <div className="row">
        <input
          aria-label="Endereço da agência"
          placeholder="Endereço da agência (0x...)"
          value={agency}
          onChange={(e) => setAgency(e.target.value)}
        />
        <select aria-label="Agências registradas" value="" onChange={(e) => setAgency(e.target.value)}>
          <option value="">Agências registradas…</option>
          {registered.map((a) => (
            <option key={a.address} value={a.address}>
              {labelOf(a.address)} · {a.accredited ? "credenciada" : "descredenciada"}
            </option>
          ))}
        </select>
        <button disabled={!canSendAgency} onClick={() => send("Credenciar", () => hub.accreditAgency(trimmed))}>
          Credenciar
        </button>
        <button disabled={!canSendAgency} onClick={() => send("Descredenciar", () => hub.revokeAgency(trimmed))}>
          Descredenciar
        </button>
      </div>
      {addressError && <p className="warning" role="alert">{addressError}</p>}
      {form && (
        <form className="row" onSubmit={saveConfig}>
          {field("contestationWindow", "Contestação (s)")}
          {field("reviewWindow", "Revisão (s)")}
          {field("minStake", "Caução mínima (ETH)")}
          {field("panelSize", "Painel")}
          {field("minVotes", "Quórum")}
          <button type="submit">Salvar configuração</button>
        </form>
      )}
    </section>
  );
}
