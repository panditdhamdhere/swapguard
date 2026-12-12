import { describe, expect, it, vi } from "vitest";
import { guardTrade, type SwapIntent } from "@/lib/guardClient";

const intent: SwapIntent = {
  mint: "7SAFExK1vN2mPqR4sT6uVwXyZ3aBcDeFgHiJkLmNoPqR",
  inputSymbol: "USDC",
  amount: 500,
};

function reply(verdict: string, allow: boolean, dataMode: string): typeof fetch {
  return vi.fn(async () => Response.json({ verdict, allow, dataMode, explanation: "test", checks: [], receipts: [] })) as typeof fetch;
}

describe("trading agent preflight", () => {
  it("invokes the trading callback only for a live ALLOW", async () => {
    const execute = vi.fn(async () => {});
    const fetcher = reply("ALLOW", true, "live");
    const result = await guardTrade(intent, execute, "http://localhost:3000", fetcher);
    expect(result.executed).toBe(true);
    expect(execute).toHaveBeenCalledExactlyOnceWith(intent);
    expect(fetcher).toHaveBeenCalledWith(new URL("http://localhost:3000/api/guard"), expect.objectContaining({ method: "POST" }));
  });

  it.each([
    ["BLOCK", false, "live"],
    ["WARN", false, "live"],
    ["INCONCLUSIVE", false, "live"],
    ["ALLOW", true, "mock"],
    ["BLOCK", true, "live"],
  ])("stops a %s decision with allow=%s in %s mode", async (verdict, allow, dataMode) => {
    const execute = vi.fn(async () => {});
    const result = await guardTrade(intent, execute, undefined, reply(verdict, allow, dataMode));
    expect(result.executed).toBe(false);
    expect(execute).not.toHaveBeenCalled();
  });

  it("does not execute when the guard fails or returns malformed data", async () => {
    const execute = vi.fn(async () => {});
    const failed = vi.fn(async () => Response.json({ error: "failed" }, { status: 500 })) as typeof fetch;
    await expect(guardTrade(intent, execute, undefined, failed)).rejects.toThrow("HTTP 500");
    await expect(guardTrade(intent, execute, undefined, reply("UNKNOWN", true, "live"))).rejects.toThrow();
    expect(execute).not.toHaveBeenCalled();
  });
});
