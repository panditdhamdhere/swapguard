# Three-minute demo

Use a deployed app only after the live smoke check passes. Until then, say plainly that the UI cases are saved examples. Never imply that a demo verdict describes today's market.

## 0:00–0:35 — Problem and user

An agent about to swap into a long-tail Solana token needs a second opinion before it calls its trading tool. Show the assessment workspace and enter a 500 USDC swap. Point out the data-mode label.

## 0:35–1:15 — Grounded decision

Choose the INUX sample. Show BLOCK, the 209.9% pool-liquidity signal, the recorded snapshot date, and the underlying source fields in the receipt. Explain that the same policy decides the verdict; the explanation cannot override it.

## 1:15–1:50 — Missing evidence

Choose the JUP missing-data sample. Show INCONCLUSIVE and the skipped Jupiter quote. A missing quote never becomes an approval. Export the JSON receipt.

## 1:50–2:25 — Agent and autonomy

In a terminal, run `npm run agent:preflight -- JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN 500` against the demo app. Show that mock data stops the simulated trading callback. Open `/radar` to show the latest cycle, scan time, and a token's evidence. Explain that the scheduled watcher checks new Solana pools without a user prompt; only claim scheduled operation if the deployed workflow and Redis are configured and a recent report exists.

## 2:25–3:00 — Live proof and limits

If live credentials are available, show the successful `npm run live:smoke` output and a current report timestamp. Otherwise state that the live check is pending. Close with the exact scope: SwapGuard researches and gates proposed swaps; it never signs or sends them.
