"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AgentTrace } from "@/components/AgentTrace";
import { Attribution } from "@/components/Attribution";
import { ChatInput } from "@/components/ChatInput";
import { DataBanner } from "@/components/DataBanner";
import { EvidenceReceipt } from "@/components/EvidenceReceipt";
import { PolicyPanel } from "@/components/PolicyPanel";
import { PresetChips, type Preset } from "@/components/PresetChips";
import { VerdictCard } from "@/components/VerdictCard";
import { bannerFromResponse } from "@/lib/ui";
import type { AgentResponse } from "@/lib/types";

const MAX_CHARS = 300;

export default function Home() {
  const [presets, setPresets] = useState<Preset[]>([]);
  const [draft, setDraft] = useState("");
  const [response, setResponse] = useState<AgentResponse | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [slow, setSlow] = useState(false);
  const [visible, setVisible] = useState(0);
  const [skip, setSkip] = useState(false);
  const [mode, setMode] = useState<"mock" | "live" | null>(null);

  useEffect(() => {
    void fetch("/api/presets")
      .then((result) => result.json())
      .then((data: Preset[]) => setPresets(data))
      .catch(() => setFormError("The example questions could not be loaded."));
    void fetch("/api/health")
      .then((result) => result.json())
      .then((data: { dataMode?: "mock" | "live" }) => {
        if (data.dataMode === "live" || data.dataMode === "mock") setMode(data.dataMode);
      })
      .catch(() => setMode("mock"));
  }, []);

  useEffect(() => {
    if (!response || pending || skip) return;
    const total = response.trace.length;
    const timer = window.setInterval(() => {
      setVisible((count) => {
        if (count >= total) {
          window.clearInterval(timer);
          return count;
        }
        return count + 1;
      });
    }, 350);
    return () => window.clearInterval(timer);
  }, [response, pending, skip]);

  async function ask(message: string) {
    const text = message.trim();
    if (pending) return;
    if (!text) {
      setFormError("Type a question first.");
      return;
    }
    if (text.length > MAX_CHARS) {
      setFormError("Keep the question under 300 characters.");
      return;
    }
    setPending(true);
    setSlow(false);
    setSkip(false);
    setFormError(null);
    setResponse(null);
    setVisible(0);
    const timer = window.setTimeout(() => setSlow(true), 6000);
    try {
      const result = await fetch("/api/agent", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ message: text }),
      });
      const body = (await result.json()) as AgentResponse & { error?: string };
      if (!result.ok || !body.assessment) {
        setResponse(body.trace ? body : null);
        setFormError(body.error || "That check did not finish. Try one of the examples.");
        return;
      }
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      setVisible(reduce ? body.trace.length : 0);
      setResponse(body);
    } catch {
      setFormError("The check could not be reached. Try one of the examples.");
    } finally {
      window.clearTimeout(timer);
      setPending(false);
      setSlow(false);
    }
  }

  function reset() {
    setDraft("");
    setResponse(null);
    setFormError(null);
    setVisible(0);
    setSkip(false);
  }

  const banner = response
    ? bannerFromResponse(response)
    : mode === "live"
      ? "Live data"
      : "Mock mode: saved fixtures only, until a check shows recorded or synthetic data.";
  const traceDone = !response || visible >= response.trace.length;

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand" aria-label="SwapGuard home">
            <span className="brand-mark" aria-hidden="true">S<span>G</span></span>
            <span className="brand-name">SwapGuard</span>
            <span className="brand-divider" aria-hidden="true" />
            <span className="brand-context">Swap risk intelligence</span>
          </div>
          <nav className="top-nav" aria-label="Primary navigation">
            <Link className="top-nav-link active" aria-current="page" href="/">Assess</Link>
            <Link className="top-nav-link" href="/radar">Risk feed</Link>
          </nav>
          <span className="environment-pill"><span className="environment-dot" />{mode === "live" ? "Live markets" : mode === "mock" ? "Demo data" : "Connecting"}</span>
        </div>
      </header>

      <main className="workspace">
        <div className="page-heading">
          <div>
            <p className="eyebrow">TRADE PRE-FLIGHT</p>
            <h1>Check a swap before you commit.</h1>
            <p className="page-subtitle">An independent read on liquidity, holder concentration, and token controls.</p>
          </div>
          <span className="read-only-note">Read only <span aria-hidden="true">·</span> No wallet required</span>
        </div>

        <div className="workspace-grid">
          <div className="primary-column">
            <section className="surface query-panel" aria-labelledby="query-title">
              <div className="section-heading"><span className="section-index">01</span><h2 id="query-title">New assessment</h2></div>
              <p className="field-label">Describe the swap</p>
              <ChatInput value={draft} disabled={pending} onChange={setDraft} onSubmit={() => void ask(draft)} />
              <div className="input-meta"><span>Include an amount and token symbol.</span><span>{draft.length}/{MAX_CHARS}</span></div>
              <div className="examples-heading"><h3>Try a sample case</h3><button type="button" className="text-button" onClick={reset}>Clear</button></div>
              <PresetChips presets={presets} disabled={pending} onPick={(preset) => { setDraft(preset.query); void ask(preset.query); }} />
            </section>

            <div aria-live="polite" className="result-stack">
              {formError ? <p className="error-message" role="alert">{formError}</p> : null}
              {response?.assessment && traceDone ? <VerdictCard response={response} /> : null}
              {response?.assessment && traceDone ? <EvidenceReceipt response={response} /> : null}
              {!response && !pending ? (
                <section className="surface empty-state" aria-label="Assessment preview">
                  <div className="empty-icon" aria-hidden="true">↗</div>
                  <div><h2>Your assessment appears here</h2><p>Run a check to see the decision, individual risk signals, and a downloadable evidence receipt.</p></div>
                </section>
              ) : null}
            </div>
          </div>

          <aside className="secondary-column" aria-label="Assessment details">
            <section className="surface context-panel">
              <div className="section-heading"><span className="section-index">02</span><h2>Data context</h2></div>
              <DataBanner text={banner} />
              <p className="context-copy">Every decision is tied to the data available for that check. Saved cases are for demonstration and may differ from current markets.</p>
            </section>
            {pending || response ? (
              <AgentTrace events={response?.trace ?? []} visibleCount={pending ? 0 : visible} pending={pending} slow={slow} onSkip={() => { setSkip(true); setVisible(response?.trace.length ?? 0); }} />
            ) : (
              <section className="surface process-panel"><div className="section-heading"><span className="section-index">03</span><h2>What gets checked</h2></div><ol><li>Market depth and trade impact</li><li>Holder concentration and activity</li><li>Mint and freeze authority</li></ol></section>
            )}
            <PolicyPanel />
          </aside>
        </div>
      </main>
      <footer className="footer"><div><span>© SwapGuard</span><span>Research tool. Not financial advice.</span></div><Attribution /></footer>
    </div>
  );
}
