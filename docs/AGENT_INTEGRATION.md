# Calling SwapGuard before a swap

`POST /api/guard` is the pre-trade check for another agent. It returns the same rules verdict as the chat agent. Swap only when `allow` is true. `allow` is true only for ALLOW. WARN, BLOCK, and INCONCLUSIVE all set `allow` to false. No transaction is signed or sent. This is not financial advice. Data by CoinGecko API when CoinGecko fields are present.

An ALLOW requires pool liquidity, mint and freeze authority evidence, and a successful CoinGecko-to-Jupiter quote comparison. If any of those checks are unavailable or skipped, the verdict is INCONCLUSIVE unless another check already warns or blocks. Set `DATA_MODE=live`, `COINGECKO_API_KEY`, and `JUPITER_API_KEY` for live checks. The guard API turns a mock ALLOW example into INCONCLUSIVE; `allow` is always false in mock mode.

`src/lib/guardClient.ts` provides `guardTrade(intent, execute, baseUrl)`. It calls this endpoint, validates the response, and invokes the supplied trading callback only when `dataMode=live`, `verdict=ALLOW`, and `allow=true`. If the request fails or the response is malformed, it throws without calling the callback. `npm run agent:preflight -- <mint> <USDC amount>` demonstrates this with a callback that only prints a message.

```bash
curl -s -X POST http://localhost:3000/api/guard ^
  -H "content-type: application/json" ^
  -d "{\"mint\":\"9RUGXyN3xQ4oRsT6uV8wXyZaB5cDeFgHiJkMnPqRsTvW\",\"inputSymbol\":\"USDC\",\"amount\":500}"
```

```ts
type GuardResponse = {
  verdict: "ALLOW" | "WARN" | "BLOCK" | "INCONCLUSIVE";
  allow: boolean;
  checks: Array<{ id: string; status: string; display: string }>;
  explanation: string;
};

export async function swapIfAllowed(mint: string, amount: number): Promise<void> {
  const response = await fetch("http://localhost:3000/api/guard", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ mint, inputSymbol: "USDC", amount }),
  });
  if (!response.ok) throw new Error("SwapGuard refused to score this swap");
  const guard = (await response.json()) as GuardResponse;
  if (!guard.allow) {
    throw new Error(`Swap blocked: ${guard.verdict}. ${guard.explanation}`);
  }
  // The trading agent may quote a swap here. SwapGuard never sends one.
}
```
