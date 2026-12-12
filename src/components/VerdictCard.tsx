import type { AgentResponse } from "@/lib/types";
import { jupiterSwapUrl, numbersBadge, showJupiterLink, tradeLine, verdictView } from "@/lib/ui";

export function VerdictCard({ response }: { response: AgentResponse }) {
  const assessment = response.assessment;
  if (!assessment) return null;
  const view = verdictView(assessment.verdict);
  const badge = numbersBadge(response.explanation);
  const jupiter = showJupiterLink(assessment.verdict);
  const mainSignal =
    assessment.checks.find((check) => check.status === "BLOCK") ??
    assessment.checks.find((check) => check.status === "WARN") ??
    (assessment.verdict === "INCONCLUSIVE"
      ? assessment.checks.find((check) => check.id === "price_sanity" && check.status === "SKIPPED")
      : undefined) ??
    assessment.checks.find((check) => check.status === "UNAVAILABLE") ??
    assessment.checks[0];

  return (
    <section className={`surface verdict-panel ${view.tone}`} aria-label="Verdict">
      <div className="verdict-top"><span className="verdict-kicker">ASSESSMENT RESULT</span><span className="verdict-badge">{view.label}</span></div>
      <h2>{view.headline}</h2>
      <p className="trade-line">
        {assessment.token.name} · {tradeLine(assessment.input, assessment.token.symbol)}
      </p>
      <p className="verdict-summary">
        {mainSignal ? <><strong>{mainSignal.display}</strong> — {mainSignal.explanation}</> : response.explanation.text}
      </p>
      {mainSignal ? (
        <details className="full-note">
          <summary>Read full analysis</summary>
          <p>{response.explanation.text}</p>
        </details>
      ) : null}
      <div className="verdict-meta"><span>{badge.text}</span>
      {jupiter ? (
        <a href={jupiterSwapUrl(assessment.token.mint)} rel="noreferrer" target="_blank">View pair on Jupiter ↗</a>
      ) : null}
      </div>
    </section>
  );
}
