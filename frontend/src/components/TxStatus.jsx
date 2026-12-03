// Aviso da ultima transacao, fixo no canto da tela: confirmar na carteira, registrando na
// blockchain, pronto (some sozinho) ou erro (fica ate ser fechado).
import { useEffect } from "react";

const TITLES = {
  signing: "Confirme na carteira",
  pending: "Registrando na blockchain…",
  ok: "Pronto",
  error: "Não deu certo",
};

export function TxStatus({ tx, onClose }) {
  useEffect(() => {
    if (tx?.state !== "ok") return;
    const timer = window.setTimeout(onClose, 4_000);
    return () => window.clearTimeout(timer);
  }, [tx]);

  if (!tx) return null;
  const busy = tx.state === "signing" || tx.state === "pending";
  return (
    <div className={`toast toast-${tx.state}`} role={tx.state === "error" ? "alert" : "status"} aria-live="polite">
      {busy && <span className="spinner" aria-hidden="true" />}
      <div>
        <strong>
          {TITLES[tx.state]}
          {tx.label && ` · ${tx.label}`}
        </strong>
        {tx.message && <p>{tx.message}</p>}
      </div>
      {!busy && (
        <button className="ghost close" onClick={onClose} aria-label="Fechar aviso">
          ×
        </button>
      )}
    </div>
  );
}
