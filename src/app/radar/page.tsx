"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Attribution } from "@/components/Attribution";
import { groupChecks, SOURCE_LABEL } from "@/lib/ui";
import type { WatchReport, WatchResult } from "@/lib/watch";

function timestamp(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Unknown time" : date.toISOString().replace("T", " ").slice(0, 16) + " UTC";
}

function firstReason(result: WatchResult): string {
  return result.topReasons[0] ?? result.reason;
}

async function fetchReport(signal?: AbortSignal): Promise<WatchReport | null> {
  const response = await fetch("/api/watch/latest", { cache: "no-store", signal });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error("The latest scan could not be loaded.");
  return (await response.json()) as WatchReport;
}

export default function RadarPage() {
  const [report, setReport] = useState<WatchReport | null>(null);
  const [pending, setPending] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [stale, setStale] = useState(false);

  async function load() {
    setPending(true);
    setError(null);
    try {
      const next = await fetchReport();
      setReport(next);
      setStale(next ? Date.now() - Date.parse(next.finishedAt) > 30 * 60_000 : false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The latest scan could not be loaded.");
    } finally {
      setPending(false);
    }
  }

  useEffect(() => {
    const controller = new AbortController();
    void fetchReport(controller.signal)
      .then((next) => {
        if (controller.signal.aborted) return;
        setReport(next);
        setStale(next ? Date.now() - Date.parse(next.finishedAt) > 30 * 60_000 : false);
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "The latest scan could not be loaded.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setPending(false);
      });
    return () => controller.abort();
  }, []);

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand"><span className="brand-mark" aria-hidden="true">S<span>G</span></span><span className="brand-name">SwapGuard</span><span className="brand-divider" aria-hidden="true" /><span className="brand-context">Swap risk intelligence</span></div>
          <nav className="top-nav" aria-label="Primary navigation"><Link className="top-nav-link" href="/">Assess</Link><Link className="top-nav-link active" aria-current="page" href="/radar">Risk feed</Link></nav>
          <span className="environment-pill"><span className="environment-dot" />{report?.dataMode === "live" ? "Live markets" : "Demo data"}</span>
        </div>
      </header>
      <main className="workspace radar-workspace">
        <div className="page-heading">
          <div><p className="eyebrow">AUTONOMOUS MONITORING</p><h1>Risk feed</h1><p className="page-subtitle">New Solana pools, assessed against the same policy used before a swap.</p></div>
          <button className="radar-refresh" type="button" disabled={pending} onClick={() => void load()}>Refresh report</button>
        </div>
        {pending && !report ? <p className="surface radar-message" role="status">Loading the latest scan…</p> : null}
        {error ? <p className="error-message" role="alert">{error}</p> : null}
        {!pending && !error && !report ? <div className="surface radar-message"><h2>No watch report yet</h2><p>A scheduled scan has not completed. Check the watch workflow and deployment configuration.</p></div> : null}
        {report ? (
          <>
            <section className="surface radar-summary" aria-label="Scan summary">
              <div><p className="eyebrow">LATEST CYCLE</p><h2>{timestamp(report.finishedAt)}</h2><p className="radar-muted">{report.dataMode === "live" ? "Live market scan" : "Synthetic demo scan"}{stale ? " · Older than 30 minutes" : ""}</p></div>
              <div className="radar-stats"><div><strong>{report.scanned}</strong><span>Pools scanned</span></div><div><strong>{report.results.length}</strong><span>Tokens checked</span></div><div><strong>{report.counts.BLOCK}</strong><span>Blocked</span></div></div>
            </section>
            <p className="radar-disclosure">{report.dataMode === "mock" ? "Demo mode uses synthetic pool data and saved examples. These verdicts do not describe current markets." : "Each result is based on data available at the scan time. Review source fields before acting."}</p>
            <section className="radar-list" aria-label="Scanned tokens">
              {report.results.length === 0 ? <p className="surface radar-message">No new tokens were checked in this cycle.</p> : report.results.map((item) => (
                <article className="surface radar-item" key={item.mint}>
                  <div className="radar-item-main"><div><div className="radar-item-heading"><h2>{item.symbol}</h2><span className={`radar-verdict ${item.verdict.toLowerCase()}`}>{item.verdict}</span></div><p className="radar-mint">{item.mint}</p><p className="radar-reason">{firstReason(item)}</p></div><span className="radar-receipts">{item.receiptsCount} receipts</span></div>
                  {item.assessment ? (
                    <details className="radar-details"><summary>Inspect evidence</summary><div className="radar-evidence">
                      {groupChecks(item.assessment.checks).map((check) => {
                        const linked = item.assessment?.receipts.filter((receipt) => check.receiptIds.includes(receipt.id)) ?? [];
                        return <div className="radar-check" key={check.id}><div><strong>{check.title}</strong><span className={`check-status ${check.status}`}>{check.status}</span></div><p>{check.display}</p>{linked.length > 0 ? <ul>{linked.map((receipt) => <li key={receipt.id}>{SOURCE_LABEL[receipt.source]} · {receipt.field}: {String(receipt.value)} · {receipt.dataMode} · {timestamp(receipt.fetchedAt)}{receipt.docsUrl ? <> · <a href={receipt.docsUrl} rel="noreferrer" target="_blank">Source docs ↗</a></> : null}</li>)}</ul> : null}</div>;
                      })}
                    </div></details>
                  ) : <p className="radar-muted">No assessment or evidence was returned for this token.</p>}
                </article>
              ))}
            </section>
          </>
        ) : null}
      </main>
      <footer className="footer"><div><span>© SwapGuard</span><span>Research tool. Not financial advice.</span></div><Attribution /></footer>
    </div>
  );
}
