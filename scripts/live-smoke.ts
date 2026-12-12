import { loadLocalEnv } from "./load-env";

loadLocalEnv();

async function main(): Promise<void> {
  if (!process.env.COINGECKO_API_KEY?.trim() || !process.env.JUPITER_API_KEY?.trim()) {
    throw new Error("Set COINGECKO_API_KEY and JUPITER_API_KEY before running the live smoke check.");
  }
  process.env.DATA_MODE = "live";
  process.env.LLM_PROVIDER = "none";

  const { MINTS, isMintAddress } = await import("../src/lib/mints");
  const { guardSwap } = await import("../src/lib/guard");
  const mint = process.argv[2] || MINTS.JUP;
  if (!isMintAddress(mint)) throw new Error("Pass a valid Solana mint address.");

  const decision = await guardSwap({ mint, inputSymbol: "USDC", amount: 10 });
  const sources = new Set(
    decision.receipts
      .filter((item) => item.dataMode === "live")
      .map((item) => item.source),
  );
  const required = ["coingecko", "solana-rpc", "jupiter"] as const;
  const missing = required.filter((source) => !sources.has(source));
  console.log(JSON.stringify({
    dataMode: decision.dataMode,
    verdict: decision.verdict,
    allow: decision.allow,
    liveSources: [...sources].sort(),
    checks: decision.checks.map(({ id, status }) => ({ id, status })),
    receipts: decision.receipts.length,
  }, null, 2));
  if (decision.dataMode !== "live" || missing.length > 0) {
    throw new Error(`Live evidence missing from: ${missing.join(", ") || "data mode"}`);
  }
  if (decision.allow !== (decision.verdict === "ALLOW")) {
    throw new Error("Guard approval does not match its verdict.");
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Live smoke check failed");
  process.exitCode = 1;
});
