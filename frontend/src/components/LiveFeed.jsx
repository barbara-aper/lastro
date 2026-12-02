import { useEffect, useMemo, useState } from "react";
import { describeError, hubContract, short, VERDICTS } from "../lib/chain.js";
import { subscribeLiveFeed } from "../lib/live-feed.js";

const EVENT_TITLES = {
  ClaimSubmitted: "Nova checagem submetida",
  VerdictPublished: "Novo veredito publicado",
};

const MAX_EVENTS = 20;

export function LiveFeed({ hubAddress, provider, networkLabel }) {
  const hub = useMemo(
    () => (hubAddress && provider ? hubContract(hubAddress, provider) : null),
    [hubAddress, provider],
  );
  const [events, setEvents] = useState([]);
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setEvents([]);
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
  }, [hub, provider]);

  return (
    <section className="card">
      <h2>Feed ao vivo</h2>
      <p className="muted" role="status">
        {ready ? `Acompanhando novas atividades: ${networkLabel}.` : "Conectando ao Hub..."}
      </p>
      {error && <p className="warning" role="alert">{error}</p>}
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
  return `Agência ${short(event.agency)} · ${VERDICTS[event.verdict]} · hash ${event.contentHash}`;
}
