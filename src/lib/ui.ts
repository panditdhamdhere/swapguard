import type { AgentResponse, Check, Receipt, Status, Verdict } from "@/lib/types";

export type VerdictTone = "green" | "amber" | "red" | "grey";

export type VerdictView = {
  verdict: Verdict;
  label: string;
  headline: string;
  tone: VerdictTone;
};

const VERDICTS: Record<Verdict, VerdictView> = {
  ALLOW: { verdict: "ALLOW", label: "ALLOW", headline: "Looks OK to swap", tone: "green" },
  WARN: { verdict: "WARN", label: "WARN", headline: "Proceed with care", tone: "amber" },
  BLOCK: { verdict: "BLOCK", label: "BLOCK", headline: "Do not swap", tone: "red" },
  INCONCLUSIVE: {
    verdict: "INCONCLUSIVE",
    label: "INCONCLUSIVE",
    headline: "Not enough data: do not trade",
    tone: "grey",
  },
};

const STATUS_ORDER: Record<Status, number> = {
  BLOCK: 0,
  WARN: 1,
  UNAVAILABLE: 2,
  SKIPPED: 3,
  OK: 4,
};

export const SOURCE_LABEL: Record<Receipt["source"], string> = {
  coingecko: "CoinGecko",
  "solana-rpc": "Solana RPC",
  jupiter: "Jupiter",
  user: "you",
};

export function verdictView(verdict: Verdict): VerdictView {
  return VERDICTS[verdict];
}

export function groupChecks(checks: Check[]): Check[] {
  return [...checks].sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || a.title.localeCompare(b.title));
}

export function formatReceiptJson(response: Pick<AgentResponse, "query" | "assessment" | "generatedAt" | "dataMode" | "explanation">): string {
  return JSON.stringify(
    {
      query: response.query,
      generatedAt: response.generatedAt,
      dataMode: response.dataMode,
      verdict: response.assessment?.verdict ?? null,
      token: response.assessment?.token ?? null,
      input: response.assessment?.input ?? null,
      explanation: response.explanation,
      checks: response.assessment?.checks ?? [],
      receipts: response.assessment?.receipts ?? [],
    },
    null,
    2,
  );
}

export function bannerText(input: {
  dataMode: "mock" | "live";
  receiptDataModes: Array<Receipt["dataMode"]>;
  recordedAt: string | null;
}): string {
  if (input.dataMode === "live") return "Live data";
  if (input.receiptDataModes.includes("recorded")) {
    const date = formatDay(input.recordedAt);
    return `Recorded snapshot of real CoinGecko data from ${date}`;
  }
  return "Sample data (synthetic): not real market data";
}

export function bannerFromResponse(response: AgentResponse): string {
  const receipts = response.assessment?.receipts ?? [];
  const recorded = receipts.filter((item) => item.dataMode === "recorded");
  const recordedAt = recorded.map((item) => item.fetchedAt).sort()[0] ?? null;
  return bannerText({
    dataMode: response.dataMode,
    receiptDataModes: receipts.map((item) => item.dataMode),
    recordedAt,
  });
}

export function numbersBadge(explanation: AgentResponse["explanation"]): { verified: boolean; text: string } {
  if (explanation.numbersVerified) {
    const count = explanation.numbersChecked;
    return { verified: true, text: `Numbers verified: ${count} of ${count} matched the evidence` };
  }
  return { verified: false, text: "Template explanation used" };
}

export function showJupiterLink(verdict: Verdict): boolean {
  return verdict === "ALLOW" || verdict === "WARN";
}

export function jupiterSwapUrl(outputMint: string): string {
  return `https://jup.ag/swap/USDC-${outputMint}`;
}

export function presetChipLabel(preset: { expected: string; symbol: string }): string {
  const name =
    preset.expected === "ALLOW"
      ? "Safe example"
      : preset.expected === "WARN"
        ? "Risky example"
        : preset.expected === "BLOCK"
          ? "Dangerous example"
          : "Missing data example";
  return `${name} · ${preset.symbol}`;
}

export function tradeLine(input: { amount: number; symbol: string }, outputSymbol: string): string {
  return `${input.amount} ${input.symbol} into ${outputSymbol}`;
}

export type PolicyView = {
  liquidity_ratio: { warn: number; block: number };
  pool_age_hours: { warn: number; block: number };
  top10_holders_pct: { warn: number; block: number };
  gt_score_min: { warn: number };
  volume_to_liquidity_max: { warn: number };
  price_deviation_pct: { warn: number; block: number };
  trustedIssuers: { symbol: string; mint: string }[];
};

export function policySummary(policy: PolicyView): { label: string; value: string }[] {
  return [
    { label: "Trade size / pool liquidity", value: `warn ${policy.liquidity_ratio.warn}, block ${policy.liquidity_ratio.block}` },
    { label: "Pool age (hours)", value: `warn under ${policy.pool_age_hours.warn}, block under ${policy.pool_age_hours.block}` },
    { label: "Top 10 holders", value: `warn ${policy.top10_holders_pct.warn}%, block ${policy.top10_holders_pct.block}%` },
    { label: "GeckoTerminal score", value: `warn below ${policy.gt_score_min.warn}` },
    { label: "24h volume / liquidity", value: `warn above ${policy.volume_to_liquidity_max.warn}` },
    { label: "Price deviation", value: `warn ${policy.price_deviation_pct.warn}%, block ${policy.price_deviation_pct.block}%` },
    { label: "Honeypot", value: "yes = block" },
    { label: "Mint authority still set", value: "warn" },
    { label: "Freeze authority still set", value: `block (warn for ${policy.trustedIssuers.map((item) => item.symbol).join(", ")})` },
  ];
}

function formatDay(iso: string | null): string {
  if (!iso) return "an unknown date";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toISOString().slice(0, 10);
}
