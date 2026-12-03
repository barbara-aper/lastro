// Avanco do relogio do no local, para nao esperar as janelas de contestacao e revisao.
// So aparece conectado ao no local (ambiente de teste).
import { formatTime, increaseLocalTime } from "../lib/chain.js";

const STEPS = [
  ["+1 min", 60],
  ["+5 min", 5 * 60],
  ["+10 min", 10 * 60],
  ["+1 h", 60 * 60],
];

export function TimeTravel({ chainTime, onDone }) {
  async function advance(seconds) {
    await increaseLocalTime(seconds);
    onDone();
  }

  return (
    <div className="dev-bar" role="region" aria-label="Ferramentas do nó local">
      <span>
        <strong>Ambiente de teste</strong> · relógio da rede: {formatTime(chainTime)}
      </span>
      <span className="row">
        Avançar o tempo:
        {STEPS.map(([label, s]) => (
          <button key={s} className="ghost small" onClick={() => advance(s)}>
            {label}
          </button>
        ))}
      </span>
    </div>
  );
}
