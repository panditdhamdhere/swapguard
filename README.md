# SwapGuard

**A pre-trade safety agent for Solana swaps.** Give it a token and trade size; it checks market depth, token controls, holder concentration, and quote sanity, then returns a verdict with source-level receipts. Agents can call the guard before invoking a trading callback. SwapGuard never signs or sends a transaction.

![SwapGuard assessment workspace](docs/screenshots/assessment-empty.jpg)

## Hackathon demo

This entry targets the [Long Tail: AI Agents with CoinGecko Data](https://superteam.fun/earn/listing/long-tail-ai-agents-with-coingecko-data) track. The three screenshots below use labelled demo fixtures. They are examples of the interface, **not live market verdicts**.

| Blocked swap | Missing evidence |
| --- | --- |
| ![A blocked INUX swap with liquidity evidence](docs/screenshots/assessment-block.jpg) | ![An inconclusive JUP swap when required evidence is missing](docs/screenshots/assessment-inconclusive.jpg) |

The [three-minute demo script](docs/DEMO_SCRIPT.md) covers the product, its autonomous watcher, the agent preflight, and evidence provenance. A public demo video and live deployment URL must be added before submission; neither is claimed here.

SwapGuard is a chat agent for the Long Tail hackathon. Ask whether a swap such as "Can I safely swap 500 USDC into a token?" looks safe. CoinGecko on-chain data, Solana RPC, and an optional Jupiter quote feed a deterministic rules engine that returns ALLOW, WARN, or BLOCK with an evidence receipt. An LLM only explains that verdict, and every number in the explanation is checked against the receipt.

Status: in development. No swap is ever signed or sent. This is not financial advice. Data by CoinGecko API where CoinGecko data is shown.

## What was built for this hackathon

The new feature in this fork is a fail-closed guard for agent trades, with a simulation-only trading-agent preflight. This work also adds a focused assessment UI, an opt-in live smoke check, and scheduling and durable storage support for the existing watcher. These changes were made from 12 Dec 2026 onward; see the pull request history for the exact diff.

## How CoinGecko API is used

In live mode, CoinGecko's Solana onchain endpoints provide token information and security flags, top pools and their liquidity, top holders, token price, and new pools for the watcher. These values drive the policy checks and appear in evidence receipts with source fields and timestamps. Missing data yields WARN, BLOCK, or INCONCLUSIVE according to the policy; it is never invented. See [API notes](docs/API_NOTES.md) for endpoint and field details.

## How Solana is used

SwapGuard reads Solana mint accounts through `getAccountInfo` with `jsonParsed` encoding to check mint and freeze authorities. The autonomous watcher discovers new Solana pools and evaluates their base tokens. The guard accepts Solana mint addresses for proposed trades. It does not connect a wallet, sign, or send transactions.

## Quickstart

```bash
npm i
cp .env.example .env.local
npm run dev
```

On Windows PowerShell, copy the example env with `Copy-Item .env.example .env.local`. Leave `DATA_MODE=mock` to run on labelled synthetic fixtures with no network calls. Open http://localhost:3000.

## Deployment

The app can be deployed as a Next.js project on Vercel. Follow the [deployment and activation steps](docs/DEPLOYMENT.md). A mock-mode preview can show the UI, but it does not establish that the live agent or scheduled watcher works.

## Autonomous mode

SwapGuard can watch new Solana pools without anyone typing a question. `npm run watch` checks the newest pools every `WATCH_INTERVAL_MINUTES` (default 5). `npm run watch:once` checks once. For each new pool it skips SOL, USDC, and USDT, then runs the same safety checks as the chat agent for a 500 USDC trade and records ALLOW, WARN, BLOCK, or INCONCLUSIVE with the evidence receipts. It never signs or sends a transaction.

Open `/radar` to see the latest cycle, its completion time, per-token verdicts, and the evidence behind each result. In mock mode the feed is labelled as a synthetic demo; in live mode it shows the most recently stored report.

Each cycle is appended as one JSON line in `data/watch-log.jsonl` on this computer (that file is not committed). On Vercel, connect Upstash Redis and set `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` to persist the latest report and prevent overlapping runs across function instances. Live Vercel watch fails if storage is missing. `POST /api/watch/run` runs one cycle; on Vercel it requires the `x-watch-secret` header matching `WATCH_SECRET`. `GET /api/watch/latest` returns the stored report.

The `Watch Solana pools` GitHub Actions workflow calls the deployed endpoint every 15 minutes and can also be run manually. Set the repository variable `WATCH_BASE_URL` to the production app URL and the repository secret `WATCH_SECRET` to the same value configured on Vercel. GitHub schedules can be delayed, so the report's `finishedAt` timestamp is the source of truth for freshness. The schedule and persistence start working only after the deployment, Redis connection, and secrets are configured.

Other agents can call `POST /api/guard` with a mint and an amount before they swap. `allow` is true only when the verdict is ALLOW. See `docs/AGENT_INTEGRATION.md`. Live watching needs a CoinGecko API key. Mock mode uses the labelled synthetic fixture and needs no key.

The pre-trade verdict is fail-closed: missing pool liquidity, mint/freeze authority evidence, or a skipped/unavailable quote comparison prevents ALLOW. It gives INCONCLUSIVE unless another check already warns or blocks. A live ALLOW therefore needs a Jupiter API key and successful CoinGecko and Solana RPC reads. The guard API turns a mock ALLOW example into INCONCLUSIVE; mock data can never authorize a real swap.

## Trading-agent preflight demo (added 12 Dec 2026)

Start the app with `npm run dev`, then run `npm run agent:preflight -- <Solana mint> 500` in another terminal. The demo sends a proposed 500 USDC trade to `/api/guard`, prints the verdict and evidence count, and calls a **simulation-only** trading callback only for a live ALLOW. It never signs or sends a transaction. In mock mode every proposal stops; this is expected. Use `GUARD_BASE_URL` to point the demo at another SwapGuard deployment. The reusable client is in `src/lib/guardClient.ts`.

## Live smoke check

Set `COINGECKO_API_KEY` and `JUPITER_API_KEY` in `.env.local`, then run `npm run live:smoke` (or append a Solana mint). It checks a 10 USDC intent and fails unless the decision contains live CoinGecko, Solana RPC, and Jupiter receipts. It prints only the verdict, source names, check statuses, and receipt count; it never signs or sends a transaction. A BLOCK or WARN can be a valid smoke result because this checks evidence availability, not whether a token is safe. The GitHub **Live smoke** workflow can be run manually after adding both keys as repository secrets. Do not use mock fixtures as evidence that the live path works.
