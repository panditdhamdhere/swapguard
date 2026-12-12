import { runAgent } from "@/lib/agent";
import { getConfig } from "@/lib/config";
import { policyVersion } from "@/lib/watch";
import type { Assessment, Verdict } from "@/lib/types";

export async function guardSwap(input: {
  mint: string;
  inputSymbol: "USDC" | "USDT" | "SOL";
  amount: number;
}): Promise<{
  verdict: Verdict;
  allow: boolean;
  checks: Array<{ id: string; status: string; display: string }>;
  receipts: Assessment["receipts"];
  explanation: string;
  policyVersion: string;
  dataMode: "mock" | "live";
  error?: string;
}> {
  const config = getConfig();
  const response = await runAgent(
    `Can I safely swap ${input.amount} ${input.inputSymbol} into ${input.mint}?`,
  );
  const assessment = response.assessment;
  if (!assessment) {
    return {
      verdict: "INCONCLUSIVE",
      allow: false,
      checks: [],
      receipts: [],
      explanation: response.error ?? "INCONCLUSIVE: do not trade on this",
      policyVersion: policyVersion(),
      dataMode: config.dataMode,
      error: response.error,
    };
  }
  const verdict = config.dataMode === "mock" && assessment.verdict === "ALLOW"
    ? "INCONCLUSIVE"
    : assessment.verdict;
  return {
    verdict,
    allow: verdict === "ALLOW",
    checks: assessment.checks.map((item) => ({
      id: item.id,
      status: item.status,
      display: item.display,
    })),
    receipts: assessment.receipts,
    explanation: config.dataMode === "mock" && assessment.verdict === "ALLOW"
      ? "INCONCLUSIVE: mock fixtures cannot authorize a real swap."
      : response.explanation.text,
    policyVersion: policyVersion(),
    dataMode: config.dataMode,
  };
}
