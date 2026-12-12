"use client";

import { useState } from "react";
import type { AgentResponse } from "@/lib/types";
import { Attribution } from "@/components/Attribution";
import { SOURCE_LABEL, formatReceiptJson, groupChecks } from "@/lib/ui";

export function EvidenceReceipt({ response }: { response: AgentResponse }) {
  const assessment = response.assessment;
  const [copied, setCopied] = useState(false);
  if (!assessment) return null;
  const checks = groupChecks(assessment.checks);
  const receipts = new Map(assessment.receipts.map((item) => [item.id, item]));
  const json = formatReceiptJson(response);

  function download() {
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "swapguard-receipt.json";
    link.click();
    URL.revokeObjectURL(url);
  }

  async function copy() {
    await navigator.clipboard.writeText(json);
    setCopied(true);
  }

  return (
    <section className="surface receipt-panel" aria-label="Evidence receipt">
      <div className="panel-heading">
        <h2>Risk signals <span className="check-count">({checks.length})</span></h2>
        <div className="receipt-actions">
          <button type="button" className="text-button" onClick={() => void copy()}>
            {copied ? "Copied" : "Copy"}
          </button>
          <button type="button" className="text-button" onClick={download}>
            Export JSON
          </button>
        </div>
      </div>
      <div>
        {checks.map((check) => {
          const linked = check.receiptIds.map((id) => receipts.get(id)).filter((item) => item !== undefined);
          return (
            <article key={check.id} className="check-row">
              <div className="check-head">
                <p>{check.title}</p>
                <p className={`check-status ${check.status}`}>{check.status}</p>
              </div>
              <p className="check-display">{check.display}</p>
              <p className="check-explanation">{check.explanation}</p>
              {linked.length > 0 ? (
                <details className="receipt-details">
                  <summary>View source data</summary>
                  <ul>
                    {linked.map((receipt) => (
                      <li key={receipt.id}>
                        <p>{SOURCE_LABEL[receipt.source]} · {receipt.field}</p>
                        <p>{receipt.value === null ? "null" : String(receipt.value)}</p>
                        <p>{receipt.endpoint}</p>
                        {receipt.docsUrl ? (
                          <a href={receipt.docsUrl} rel="noreferrer" target="_blank">Docs ↗</a>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                </details>
              ) : null}
            </article>
          );
        })}
      </div>
      <Attribution className="receipt-source" />
    </section>
  );
}
