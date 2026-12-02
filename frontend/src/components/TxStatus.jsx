// Mensagem da ultima transacao (pendente, confirmada ou erro decodificado).
export function TxStatus({ tx, onClose }) {
  if (!tx) return null;
  return (
    <div className={`tx tx-${tx.state}`}>
      <span>{tx.message}</span>
      {tx.state !== "pending" && <button onClick={onClose}>×</button>}
    </div>
  );
}
