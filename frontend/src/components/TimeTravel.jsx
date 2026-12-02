// Avanco do relogio do no local, para nao esperar as janelas de contestacao e revisao.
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
    <section className="card local">
      <strong>Nó local</strong> · relógio da cadeia: {formatTime(chainTime)} ·{" "}
      {STEPS.map(([label, s]) => (
        <button key={s} onClick={() => advance(s)}>
          {label}
        </button>
      ))}
    </section>
  );
}
