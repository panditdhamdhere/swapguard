# SwapGuard

SwapGuard is a chat agent for the Long Tail hackathon. Ask whether a swap such as "Can I safely swap 500 USDC into a token?" looks safe. CoinGecko on-chain data, Solana RPC, and an optional Jupiter quote feed a deterministic rules engine that returns ALLOW, WARN, or BLOCK with an evidence receipt. An LLM only explains that verdict, and every number in the explanation is checked against the receipt.

Status: in development. No swap is ever signed or sent. This is not financial advice. Data by CoinGecko API where CoinGecko data is shown.

## Quickstart

```bash
npm i
cp .env.example .env.local
npm run dev
```

On Windows PowerShell, copy the example env with `Copy-Item .env.example .env.local`. Leave `DATA_MODE=mock` to run on labelled synthetic fixtures with no network calls. Open http://localhost:3000.

## Autonomous mode

SwapGuard can watch new Solana pools without anyone typing a question. `npm run watch` checks the newest pools every `WATCH_INTERVAL_MINUTES` (default 5). `npm run watch:once` checks once. For each new pool it skips SOL, USDC, and USDT, then runs the same safety checks as the chat agent for a 500 USDC trade and records ALLOW, WARN, BLOCK, or INCONCLUSIVE with the evidence receipts. It never signs or sends a transaction.

Each cycle is appended as one JSON line in `data/watch-log.jsonl` on this computer (that file is not committed). On Vercel, connect Upstash Redis and set `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` to persist the latest report and prevent overlapping runs across function instances. Live Vercel watch fails if storage is missing. `POST /api/watch/run` runs one cycle; on Vercel it requires the `x-watch-secret` header matching `WATCH_SECRET`. `GET /api/watch/latest` returns the stored report.

The `Watch Solana pools` GitHub Actions workflow calls the deployed endpoint every 15 minutes and can also be run manually. Set the repository variable `WATCH_BASE_URL` to the production app URL and the repository secret `WATCH_SECRET` to the same value configured on Vercel. GitHub schedules can be delayed, so the report's `finishedAt` timestamp is the source of truth for freshness. The schedule and persistence start working only after the deployment, Redis connection, and secrets are configured.

Other agents can call `POST /api/guard` with a mint and an amount before they swap. `allow` is true only when the verdict is ALLOW. See `docs/AGENT_INTEGRATION.md`. Live watching needs a CoinGecko API key. Mock mode uses the labelled synthetic fixture and needs no key.

The pre-trade verdict is fail-closed: missing pool liquidity, mint/freeze authority evidence, or a skipped/unavailable quote comparison prevents ALLOW. It gives INCONCLUSIVE unless another check already warns or blocks. A live ALLOW therefore needs a Jupiter API key and successful CoinGecko and Solana RPC reads. The guard API turns a mock ALLOW example into INCONCLUSIVE; mock data can never authorize a real swap.

## Trading-agent preflight demo (added 12 Dec 2026)

Start the app with `npm run dev`, then run `npm run agent:preflight -- <Solana mint> 500` in another terminal. The demo sends a proposed 500 USDC trade to `/api/guard`, prints the verdict and evidence count, and calls a **simulation-only** trading callback only for a live ALLOW. It never signs or sends a transaction. In mock mode every proposal stops; this is expected. Use `GUARD_BASE_URL` to point the demo at another SwapGuard deployment. The reusable client is in `src/lib/guardClient.ts`.

## Live smoke check

Set `COINGECKO_API_KEY` and `JUPITER_API_KEY` in `.env.local`, then run `npm run live:smoke` (or append a Solana mint). It checks a 10 USDC intent and fails unless the decision contains live CoinGecko, Solana RPC, and Jupiter receipts. It prints only the verdict, source names, check statuses, and receipt count; it never signs or sends a transaction. A BLOCK or WARN can be a valid smoke result because this checks evidence availability, not whether a token is safe. The GitHub **Live smoke** workflow can be run manually after adding both keys as repository secrets. Do not use mock fixtures as evidence that the live path works.
