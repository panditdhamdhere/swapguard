import { beforeEach, describe, expect, it } from "vitest";
import { POST } from "@/app/api/agent/route";
import { GET as presets } from "@/app/api/presets/route";

function request(body: unknown, ip = "203.0.113.10"): Request {
  return new Request("http://localhost/api/agent", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-forwarded-for": ip,
    },
    body: JSON.stringify(body),
  });
}

describe("agent API", () => {
  beforeEach(() => {
    process.env.DATA_MODE = "mock";
    process.env.LLM_PROVIDER = "none";
    process.env.COINGECKO_API_KEY = "cg-test-secret-value";
    process.env.JUPITER_API_KEY = "jup-test-secret-value";
    process.env.LLM_API_KEY = "llm-test-secret-value";
  });

  it("rejects a missing message", async () => {
    const response = await POST(request({}));
    expect(response.status).toBe(400);
  });

  it("rejects a message longer than 300 characters", async () => {
    const response = await POST(request({ message: "a".repeat(301) }));
    expect(response.status).toBe(400);
  });

  it("returns an assessment without secret values", async () => {
    const response = await POST(
      request({ message: "Can I safely swap 500 USDC into SAFEX?" }, "203.0.113.20"),
    );
    expect(response.status).toBe(200);
    const text = await response.text();
    const body = JSON.parse(text) as { assessment: { verdict: string }; trace: unknown[] };
    expect(body.assessment.verdict).toBe("ALLOW");
    expect(body.trace.length).toBeGreaterThanOrEqual(6);
    expect(text).not.toContain("cg-test-secret-value");
    expect(text).not.toContain("jup-test-secret-value");
    expect(text).not.toContain("llm-test-secret-value");
  });
});

describe("presets API", () => {
  it("returns the preset list", async () => {
    const response = await presets();
    const body = (await response.json()) as Array<{ symbol: string }>;
    expect(body.map((item) => item.symbol)).toEqual(["SAFEX", "JUP", "BERN", "INUX"]);
  });
});
