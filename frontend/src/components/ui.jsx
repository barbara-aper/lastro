// Pecas pequenas de interface usadas por varias telas.
import { useState } from "react";
import { STATES, short } from "../lib/chain.js";

/// Selo colorido com o estado do caso (Aberto, Publicado, ...).
export function StateBadge({ state }) {
  return <span className={`badge state-${state}`}>{STATES[state]}</span>;
}

/// Endereco abreviado com botao de copiar o endereco completo (F40). `label` substitui o
/// texto abreviado (ex.: "#3 0x1234…abcd" no no local).
export function Address({ address, label, full = false }) {
  if (!address) return "—";
  return (
    <span className="address">
      <code title={address}>{full ? address : (label ?? short(address))}</code>
      <CopyButton text={address} />
    </span>
  );
}

export function CopyButton({ text }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1_500);
    } catch {
      window.prompt("Copie o endereço:", text);
    }
  }

  return (
    <button type="button" className="copy" onClick={copy} aria-label={`Copiar endereço ${text}`}>
      {copied ? "Copiado" : "Copiar"}
    </button>
  );
}

/// Botao de acao que pede confirmacao antes de executar: o primeiro clique mostra `confirm`
/// (o que vai acontecer) com Confirmar e Cancelar.
export function ConfirmButton({ children, confirm, onConfirm, disabled, className = "primary" }) {
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <button type="button" className={className} disabled={disabled} onClick={() => setAsking(true)}>
        {children}
      </button>
    );
  }
  return (
    <div className="confirm" role="alertdialog" aria-label="Confirmar ação">
      <p>{confirm}</p>
      <div className="row">
        <button
          type="button"
          className={className}
          onClick={() => {
            setAsking(false);
            onConfirm();
          }}
        >
          Confirmar
        </button>
        <button type="button" className="ghost" onClick={() => setAsking(false)}>
          Cancelar
        </button>
      </div>
    </div>
  );
}
