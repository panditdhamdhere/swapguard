import { Redis } from "@upstash/redis";
import { getConfig } from "@/lib/config";
import type { WatchReport } from "@/lib/watch";

const REPORT_KEY = "swapguard:watch:latest";
const LOCK_KEY = "swapguard:watch:run-lock";

function redis(): Redis | null {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (url && token) return new Redis({ url, token });
  if (process.env.VERCEL === "1" && getConfig().dataMode === "live") {
    throw new Error("Live Vercel watch requires Upstash Redis URL and token");
  }
  return null;
}

export async function loadStoredReport(): Promise<WatchReport | null> {
  const store = redis();
  return store ? store.get<WatchReport>(REPORT_KEY) : null;
}

export async function saveStoredReport(report: WatchReport): Promise<void> {
  const store = redis();
  if (store) await store.set(REPORT_KEY, report);
}

export async function acquireWatchLock(): Promise<boolean> {
  const store = redis();
  if (!store) return true;
  return (await store.set(LOCK_KEY, Date.now(), { nx: true, ex: 300 })) === "OK";
}
