import { z } from "zod";

const decisionSchema = z.object({
  verdict: z.enum(["ALLOW", "WARN", "BLOCK", "INCONCLUSIVE"]),
  allow: z.boolean(),
  dataMode: z.enum(["mock", "live"]),
  explanation: z.string(),
  checks: z.array(z.object({ id: z.string(), status: z.string(), display: z.string() })),
  receipts: z.array(z.unknown()),
});

export type SwapIntent = {
  mint: string;
  inputSymbol: "USDC" | "USDT" | "SOL";
  amount: number;
};

export type GuardDecision = z.infer<typeof decisionSchema>;

export async function guardTrade(
  intent: SwapIntent,
  execute: (intent: SwapIntent) => Promise<void>,
  baseUrl = "http://localhost:3000",
  fetcher: typeof fetch = fetch,
): Promise<{ executed: boolean; decision: GuardDecision }> {
  const response = await fetcher(new URL("/api/guard", baseUrl), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(intent),
  });
  if (!response.ok) throw new Error(`SwapGuard returned HTTP ${response.status}`);
  const decision = decisionSchema.parse(await response.json());
  const approved = decision.dataMode === "live" && decision.verdict === "ALLOW" && decision.allow;
  if (!approved) return { executed: false, decision };
  await execute(intent);
  return { executed: true, decision };
}
