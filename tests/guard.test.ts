import { beforeEach, describe, expect, it } from "vitest";
import { POST } from "@/app/api/guard/route";

const SAFEX = "7SAFExK1vN2mPqR4sT6uVwXyZ3aBcDeFgHiJkLmNoPqR";
const RUGX = "9RUGXyN3xQ4oRsT6uV8wXyZaB5cDeFgHiJkMnPqRsTvW";

function request(body: unknown, ip = "203.0.113.50"): Request {
  return new Request("http://localhost/api/guard", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-forwarded-for": ip,
    },
    body: JSON.stringify(body),
  });
}

describe("guard API", () => {
  beforeEach(() => {
    process.env.DATA_MODE = "mock";
    process.env.LLM_PROVIDER = "none";
    process.env.COINGECKO_API_KEY = "cg-test-secret-value";
    process.env.JUPITER_API_KEY = "jup-test-secret-value";
    process.env.LLM_API_KEY = "llm-test-secret-value";
    process.env.WATCH_SECRET = "watch-test-secret-value";
  });

  it("never authorizes a swap from mock data", async () => {
    const safe = await POST(request({ mint: SAFEX, amount: 500 }, "203.0.113.51"));
    const blocked = await POST(request({ mint: RUGX, amount: 500 }, "203.0.113.52"));
    expect(safe.status).toBe(200);
    expect(blocked.status).toBe(200);
    const safeBody = (await safe.json()) as { allow: boolean; verdict: string; receipts: unknown[] };
    const blockedText = await blocked.text();
    const blockedBody = JSON.parse(blockedText) as { allow: boolean; verdict: string; receipts: unknown[] };
    expect(safeBody.verdict).toBe("INCONCLUSIVE");
    expect(safeBody.allow).toBe(false);
    expect(blockedBody.verdict).toBe("BLOCK");
    expect(blockedBody.allow).toBe(false);
    expect(blockedBody.receipts.length).toBeGreaterThan(0);
    expect(blockedText).not.toContain("cg-test-secret-value");
    expect(blockedText).not.toContain("jup-test-secret-value");
    expect(blockedText).not.toContain("llm-test-secret-value");
    expect(blockedText).not.toContain("watch-test-secret-value");
  });

  it("rejects invalid input", async () => {
    const response = await POST(request({ mint: "not-a-mint", amount: -1 }, "203.0.113.53"));
    expect(response.status).toBe(400);
  });
});
