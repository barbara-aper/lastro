// Painel do dono: credenciar, descredenciar e alterar a configuracao (vale para casos novos).
import { useEffect, useState } from "react";
import { formatEther, parseEther } from "ethers";

export function OwnerPanel({ app }) {
  const { hub, send, config } = app;
  const [agency, setAgency] = useState("");
  const [form, setForm] = useState(null);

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
        <input placeholder="Endereço da agência (0x...)" value={agency} onChange={(e) => setAgency(e.target.value)} />
        <button onClick={() => send("Credenciar", () => hub.accreditAgency(agency))}>Credenciar</button>
        <button onClick={() => send("Descredenciar", () => hub.revokeAgency(agency))}>Descredenciar</button>
      </div>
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
