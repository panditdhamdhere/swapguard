import { createHash } from "node:crypto";
import { appendFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { runAgent } from "@/lib/agent";
import { getConfig } from "@/lib/config";
import { decisionReason } from "@/lib/explain";
import { MINTS } from "@/lib/mints";
import { loadPolicy } from "@/lib/policy";
import { getNewPools, type PoolRow } from "@/lib/providers/coingecko";
import { receipt } from "@/lib/providers/receipts";
import type { Assessment, Verdict } from "@/lib/types";
import { loadStoredReport, saveStoredReport } from "@/lib/watchStore";

const SKIPPED_BASES = new Set<string>([MINTS.SOL, MINTS.USDC, MINTS.USDT]);
const LIVE_GAP_MS = 400;

export type WatchResult = {
  mint: string;
  symbol: string;
  poolName: string | null;
  poolCreatedAt: string | null;
  verdict: Verdict;
  topReasons: string[];
  reason: string;
  receiptsCount: number;
  assessment: Assessment | null;
};

export type WatchReport = {
  cycleId: string;
  startedAt: string;
  finishedAt: string;
  dataMode: "mock" | "live";
  policyVersion: string;
  scanned: number;
  results: WatchResult[];
  counts: Record<Verdict, number>;
};

let latestReport: WatchReport | null = null;

export async function getLatestWatchReport(): Promise<WatchReport | null> {
  return (await loadStoredReport()) ?? latestReport;
}

export function policyVersion(): string {
  const raw = JSON.stringify(loadPolicy());
  return createHash("sha256").update(raw).digest("hex").slice(0, 12);
}

export function pickWatchTargets(
  pools: PoolRow[],
  maxTokens: number,
): Array<{ mint: string; poolName: string | null; poolCreatedAt: string | null }> {
  const seen = new Set<string>();
  const picked: Array<{ mint: string; poolName: string | null; poolCreatedAt: string | null }> = [];
  for (const pool of pools) {
    const mint = pool.baseMint;
    if (!mint || SKIPPED_BASES.has(mint) || seen.has(mint)) continue;
    seen.add(mint);
    picked.push({
      mint,
      poolName: pool.name,
      poolCreatedAt: pool.poolCreatedAt,
    });
    if (picked.length >= maxTokens) break;
  }
  return picked;
}

export async function persistWatchReport(report: WatchReport): Promise<void> {
  await saveStoredReport(report);
  if (process.env.VERCEL === "1") return;
  const file =
    process.env.WATCH_LOG_PATH ??
    path.join(process.cwd(), "data", "watch-log.jsonl");
  try {
    mkdirSync(path.dirname(file), { recursive: true });
    appendFileSync(file, `${JSON.stringify(report)}\n`, "utf8");
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (
      code === "EROFS" ||
      code === "EPERM" ||
      code === "EACCES" ||
      code === "EISDIR" ||
      code === "ENOSPC"
    ) {
      return;
    }
    throw error;
  }
}

function emptyCounts(): Record<Verdict, number> {
  return { ALLOW: 0, WARN: 0, BLOCK: 0, INCONCLUSIVE: 0 };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function runWatchCycle(options?: {
  maxTokens?: number;
  sizeUsd?: number;
}): Promise<WatchReport> {
  const maxTokens = options?.maxTokens ?? 10;
  const sizeUsd = options?.sizeUsd ?? 500;
  const config = getConfig();
  const startedAt = new Date().toISOString();
  const pools = await getNewPools();
  const targets = pickWatchTargets(pools.data ?? [], maxTokens);
  const results: WatchResult[] = [];

  for (let index = 0; index < targets.length; index += 1) {
    if (index > 0 && config.dataMode === "live") await sleep(LIVE_GAP_MS);
    const target = targets[index];
    if (!target) continue;
    const amount = sizeUsd;
    const response = await runAgent(
      `Can I safely swap ${amount} USDC into ${target.mint}?`,
    );
    const assessment = response.assessment;
    if (!assessment) {
      results.push({
        mint: target.mint,
        symbol: "token",
        poolName: target.poolName,
        poolCreatedAt: target.poolCreatedAt,
        verdict: "INCONCLUSIVE",
        topReasons: ["Could not score this token"],
        reason: "INCONCLUSIVE: do not trade on this",
        receiptsCount: 0,
        assessment: null,
      });
      continue;
    }
    const decided = decisionReason(assessment);
    const decision = receipt({
      source: "user",
      endpoint: "watch/decision",
      field: `decision:${target.mint}`,
      value: decided.text,
      fetchedAt: new Date().toISOString(),
      dataMode: config.dataMode === "live" ? "live" : "synthetic",
    });
    assessment.receipts.push(decision);
    const failing = assessment.checks.filter(
      (item) => item.status === "BLOCK" || item.status === "WARN",
    );
    results.push({
      mint: target.mint,
      symbol: assessment.token.symbol,
      poolName: target.poolName,
      poolCreatedAt: target.poolCreatedAt,
      verdict: assessment.verdict,
      topReasons: failing.slice(0, 3).map((item) => item.display),
      reason: decided.text,
      receiptsCount: assessment.receipts.length,
      assessment,
    });
  }

  const counts = emptyCounts();
  for (const result of results) counts[result.verdict] += 1;
  const report: WatchReport = {
    cycleId: createHash("sha256")
      .update(`${startedAt}:${results.map((item) => item.mint).join(",")}`)
      .digest("hex")
      .slice(0, 16),
    startedAt,
    finishedAt: new Date().toISOString(),
    dataMode: config.dataMode,
    policyVersion: policyVersion(),
    scanned: pools.data?.length ?? 0,
    results,
    counts,
  };
  await persistWatchReport(report);
  latestReport = report;
  return report;
}
