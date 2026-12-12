import type { AgentEvent } from "@/lib/types";

export function AgentTrace({
  events,
  visibleCount,
  pending,
  slow,
  onSkip,
}: {
  events: AgentEvent[];
  visibleCount: number;
  pending: boolean;
  slow: boolean;
  onSkip: () => void;
}) {
  const shown = events.slice(0, visibleCount);
  const animating = !pending && visibleCount < events.length;

  return (
    <section aria-label="Agent steps" className="surface trace-panel">
      <div className="panel-heading">
        <h2>Assessment activity</h2>
        {animating ? (
          <button
            type="button"
            className="text-button"
            onClick={onSkip}
          >
            Show all
          </button>
        ) : null}
      </div>
      {pending ? (
        <p className="trace-loading" role="status">
          <span className="spinner" aria-hidden="true" />
          {slow ? "Still reading the markets…" : "Checking the pool, holders, and freeze rights…"}
        </p>
      ) : null}
      <ol className="trace-list">
        {shown.map((event) => (
          <li key={event.step}>
            <span className="trace-number">{String(event.step).padStart(2, "0")}</span>
            <div>
              <p className="trace-title">{event.title}</p>
              {event.detail ? <p className="trace-detail">{event.detail}</p> : null}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
