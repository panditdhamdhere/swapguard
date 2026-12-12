# Deploy and verify

1. Merge the stacked PRs in order. Connect `panditdhamdhere/swapguard` to a Vercel Next.js project and wait for the production build to pass.
2. For a labelled demo preview, leave `DATA_MODE=mock`. Check `/api/health`, run one sample assessment, and confirm the data banner says saved or synthetic data.
3. For live mode, set `DATA_MODE=live`, `COINGECKO_API_KEY`, `COINGECKO_API_PLAN=pro`, `JUPITER_API_KEY`, and optionally `SOLANA_RPC_URL` in Vercel project environment variables. Do not expose keys through `NEXT_PUBLIC_*` variables. Redeploy, then run the manual **Live smoke** GitHub workflow with matching repository secrets. It must report live receipts from CoinGecko, Solana RPC, and Jupiter.
4. Connect Upstash Redis to the Vercel project. Set `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, and a random `WATCH_SECRET` in Vercel. In GitHub, set repository variable `WATCH_BASE_URL` to the production origin and repository secret `WATCH_SECRET` to the same random value. Run **Watch Solana pools** manually once and check `/api/watch/latest` for a recent `finishedAt` and `dataMode=live`. The workflow then requests a new cycle every 15 minutes; GitHub may delay scheduled starts.
5. Record and publish the [three-minute demo](DEMO_SCRIPT.md). Add its public URL and the verified live app URL to the hackathon submission. Do not present a mock screenshot as a live result.

If a live smoke run fails, check the source names and check statuses it prints. A missing source means the live path is not verified; BLOCK or WARN with all three live sources still proves that the integrations returned evidence. The guard will never authorize a trade from mock data.
