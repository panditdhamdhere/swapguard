import { afterEach, describe, expect, it } from "vitest";
import { POST } from "@/app/api/watch/run/route";
import { acquireWatchLock, loadStoredReport } from "@/lib/watchStore";

const previous = {
  VERCEL: process.env.VERCEL,
  DATA_MODE: process.env.DATA_MODE,
  WATCH_SECRET: process.env.WATCH_SECRET,
  UPSTASH_REDIS_REST_URL: process.env.UPSTASH_REDIS_REST_URL,
  UPSTASH_REDIS_REST_TOKEN: process.env.UPSTASH_REDIS_REST_TOKEN,
};

afterEach(() => {
  for (const [key, value] of Object.entries(previous)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

describe("deployed watch safeguards", () => {
  it("rejects an unprotected run on Vercel", async () => {
    process.env.VERCEL = "1";
    process.env.DATA_MODE = "mock";
    delete process.env.WATCH_SECRET;
    const response = await POST(new Request("https://example.test/api/watch/run", { method: "POST" }));
    expect(response.status).toBe(401);
  });

  it("refuses live Vercel operation without durable storage", async () => {
    process.env.VERCEL = "1";
    process.env.DATA_MODE = "live";
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
    await expect(acquireWatchLock()).rejects.toThrow("Upstash Redis");
    await expect(loadStoredReport()).rejects.toThrow("Upstash Redis");
  });
});
