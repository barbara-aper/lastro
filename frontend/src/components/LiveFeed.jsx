// Feed ao vivo (eventos do Hub e dos casos) e alertas para a conta conectada. O hook
// useLiveFeed assina os eventos uma vez; a coluna lateral mostra o feed e o topo da pagina
// mostra os alertas.
import { useEffect, useMemo, useState } from "react";
import { describeError, hubContract, short, VERDICTS } from "../lib/chain.js";
import { getContestAlert } from "../lib/contest-alerts.js";
import { subscribeLiveFeed } from "../lib/live-feed.js";

const EVENT_TITLES = {
  ClaimSubmitted: "Nova alegação submetida",
  VerdictPublished: "Veredito publicado",
  VerdictContested: "Veredito contestado",
};

const MAX_EVENTS = 20;

export function useLiveFeed({ hubAddress, provider, account }) {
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
              if (active) setError(`Não foi possível verificar os alertas: ${describeError(cause)}`);
            });
        }
      },
      onReady: () => {
        if (active) setReady(true);
      },
      onError: (cause) => {
        if (active) setError(`O feed parou de atualizar: ${describeError(cause)}`);
      },
    });

    return () => {
      active = false;
      stop().catch((cause) => console.error("Falha ao remover listeners do feed:", cause));
    };
  }, [hub, provider, account]);

  const dismissAlert = (id) => setAlerts((current) => current.filter((a) => a.id !== id));
  return { events, alerts, error, ready, dismissAlert };
}

/// Coluna lateral com as atividades recentes.
export function LiveFeedPanel({ feed, networkLabel, onOpenCase }) {
  const { events, error, ready } = feed;
  return (
    <section className="card feed" aria-label="Atividade recente">
      <h2>
        Atividade{" "}
        <span
          className={`dot ${ready ? "live" : ""}`}
          role="status"
          aria-label={ready ? `Ao vivo, ${networkLabel}` : "Conectando"}
          title={ready ? `Ao vivo · ${networkLabel}` : "Conectando…"}
        />
      </h2>
      {error && <p className="notice error" role="alert">{error}</p>}
      {events.length === 0 ? (
        <p className="muted small">Sem atividade ainda.</p>
      ) : (
        <ol className="feed-list" aria-live="polite">
          {events.map((event) => (
            <li key={event.id}>
              <button className="feed-item" onClick={() => onOpenCase(event.claimCase)}>
                <strong>{EVENT_TITLES[event.name]}</strong>
                <span>{describeEvent(event)}</span>
                <time>bloco {event.blockNumber}</time>
              </button>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

/// Avisos para a conta conectada (veredito contestado ou convite para o painel).
export function AlertsBanner({ feed, onOpenCase }) {
  const { alerts, dismissAlert } = feed;
  if (alerts.length === 0) return null;
  return (
    <section className="alerts" aria-live="polite" aria-label="Alertas para você">
      {alerts.map((alert) => (
        <div key={alert.id} className="alert">
          <div>
            <strong>{alert.type === "author" ? "Seu veredito foi contestado" : "Você pode revisar um caso"}</strong>
            <p>
              {alert.type === "author"
                ? `A agência ${short(alert.contestant)} contestou o caso ${short(alert.claimCase)}.`
                : `O caso ${short(alert.claimCase)} foi contestado e precisa de agências no painel de revisão.`}
            </p>
          </div>
          <div className="row">
            <button
              className="primary"
              onClick={() => {
                onOpenCase(alert.claimCase);
                dismissAlert(alert.id);
              }}
            >
              Abrir caso
            </button>
            <button className="ghost" onClick={() => dismissAlert(alert.id)} aria-label="Dispensar alerta">
              Dispensar
            </button>
          </div>
        </div>
      ))}
    </section>
  );
}

function describeEvent(event) {
  if (event.name === "ClaimSubmitted") return `Agência ${short(event.author)} abriu o caso ${short(event.claimCase)}.`;
  if (event.name === "VerdictPublished") return `Agência ${short(event.agency)} publicou "${VERDICTS[event.verdict]}".`;
  return `Agência ${short(event.contestant)} contestou o caso ${short(event.claimCase)}.`;
}
