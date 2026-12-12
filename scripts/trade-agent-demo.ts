import { guardTrade } from "../src/lib/guardClient";

async function main(): Promise<void> {
  const [mint, amountText] = process.argv.slice(2);
  const amount = Number(amountText);
  if (!mint || !Number.isFinite(amount) || amount <= 0) {
    throw new Error("Usage: npm run agent:preflight -- <Solana mint> <USDC amount>");
  }

  const baseUrl = process.env.GUARD_BASE_URL ?? "http://localhost:3000";
  const result = await guardTrade(
    { mint, inputSymbol: "USDC", amount },
    async () => { console.log("SIMULATED EXECUTION: the trading callback was invoked; no transaction was signed or sent."); },
    baseUrl,
  );
  console.log(`Verdict: ${result.decision.verdict}`);
  console.log(`Data: ${result.decision.dataMode}`);
  console.log(`Agent action: ${result.executed ? "simulation callback invoked" : "trade stopped"}`);
  console.log(`Reason: ${result.decision.explanation}`);
  console.log(`Evidence receipts: ${result.decision.receipts.length}`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Preflight failed");
  process.exitCode = 1;
});
