import { useEffect, useMemo, useState } from "react";
import { describeError, hubContract, short, VERDICTS } from "../lib/chain.js";
import { getContestAlert } from "../lib/contest-alerts.js";
import { subscribeLiveFeed } from "../lib/live-feed.js";

const EVENT_TITLES = {
  ClaimSubmitted: "Nova checagem submetida",
  VerdictPublished: "Novo veredito publicado",
  VerdictContested: "Veredito contestado",
};

const MAX_EVENTS = 20;

export function LiveFeed({ hubAddress, provider, networkLabel, account, onOpenCase }) {
  const hub = useMemo(
    () => (hubAddress && provider ? hubContract(hubAddress, provider) : null),
    [hubAddress, provider],
  );
  const [events, setEvents] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setEvents([]);
    setAlerts([]);
    setError("");
    setReady(false);
    if (!hub) return;

    let active = true;
    const stop = subscribeLiveFeed({
      hub,
      provider,
      onEvent: (event) => {
        if (!active) return;
        setEvents((current) => {
          if (current.some((item) => item.id === event.id)) return current;
          return [event, ...current]
            .sort((a, b) => b.blockNumber - a.blockNumber || b.logIndex - a.logIndex)
            .slice(0, MAX_EVENTS);
        });
        if (event.name === "VerdictContested" && account) {
          getContestAlert({ hub, provider, account, event })
            .then((alert) => {
              if (!active || !alert) return;
              setAlerts((current) => {
                if (current.some((item) => item.id === alert.id)) return current;
                return [alert, ...current].slice(0, MAX_EVENTS);
              });
            })
            .catch((cause) => {
              if (active) setError(`Não foi possível verificar o alerta de contestação: ${describeError(cause)}`);
            });
        }
      },
      onReady: () => {
        if (active) setReady(true);
      },
      onError: (cause) => {
        if (active) setError(`Não foi possível acompanhar os eventos: ${describeError(cause)}`);
      },
    });

    return () => {
      active = false;
      stop().catch((cause) => console.error("Falha ao remover listeners do feed:", cause));
    };
  }, [hub, provider, account]);

  return (
    <section className="card">
      <h2>Feed ao vivo</h2>
      <p className="muted" role="status">
        {ready ? `Acompanhando novas atividades: ${networkLabel}.` : "Conectando ao Hub..."}
      </p>
      {error && <p className="warning" role="alert">{error}</p>}
      {alerts.length > 0 && (
        <div className="contest-alerts" aria-live="polite">
          <h3>Alertas para você</h3>
          <ul className="live-feed">
            {alerts.map((alert) => (
              <li key={alert.id}>
                <strong>
                  {alert.type === "author" ? "Seu veredito foi contestado" : "Convocação para o painel"}
                </strong>
                <p>
                  {alert.type === "author"
                    ? `${short(alert.contestant)} contestou o caso ${short(alert.claimCase)}.`
                    : `Você pode revisar o caso contestado por ${short(alert.contestant)}.`}
                </p>
                <button onClick={() => onOpenCase(alert.claimCase)}>Abrir caso</button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {events.length === 0 ? (
        <p className="muted">Aguardando novas checagens e vereditos.</p>
      ) : (
        <ol className="live-feed" aria-live="polite">
          {events.map((event) => (
            <li key={event.id}>
              <time>Bloco {event.blockNumber}</time>
              <strong>{EVENT_TITLES[event.name]}</strong>
              <p>{describeEvent(event)}</p>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function describeEvent(event) {
  if (event.name === "ClaimSubmitted") {
    return `Autor ${short(event.author)} · caso ${short(event.claimCase)} · hash ${event.contentHash}`;
  }
  if (event.name === "VerdictPublished") {
    return `Agência ${short(event.agency)} · ${VERDICTS[event.verdict]} · hash ${event.contentHash}`;
  }
  return `Agência ${short(event.contestant)} contestou o caso ${short(event.claimCase)} · hash ${event.contentHash}`;
}
