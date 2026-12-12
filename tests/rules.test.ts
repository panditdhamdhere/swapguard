import { describe, expect, it } from "vitest";
import { loadPolicy, type Policy } from "@/lib/policy";
import type { AssessInputs, Section } from "@/lib/rules";
import { assess } from "@/lib/rules";
import type { Receipt } from "@/lib/types";

const policy = loadPolicy();
const NOW = new Date("2026-12-09T12:00:00.000Z");

function receipt(field: string, value: string | number | null): Receipt {
  return {
    id: `test:${field}`,
    source: "coingecko",
    endpoint: "/test",
    field,
    value,
    fetchedAt: "2026-01-01T00:00:00.000Z",
    dataMode: "synthetic",
  };
}

function okSection<T>(data: T, field = "value"): Section<T> {
  return { data, receipts: [receipt(field, typeof data === "number" ? data : "1")] };
}

function base(overrides: Partial<AssessInputs> = {}): AssessInputs {
  return {
    mint: "Mint111111111111111111111111111111111111111",
    symbol: "TEST",
    name: "Test",
    inputSymbol: "USDC",
    amount: 500,
    sizeUsd: 500,
    now: NOW,
    tokenInfo: okSection({
      address: "Mint111111111111111111111111111111111111111",
      name: "Test",
      symbol: "TEST",
      coingeckoCoinId: null,
      gtScore: 80,
      gtVerified: true,
      holdersCount: 1000,
      top10Pct: 10,
      mintAuthority: "no",
      freezeAuthority: "no",
      isHoneypot: "no",
    }, "data.attributes.gt_score"),
    pools: okSection([
      {
        name: "TEST / USDC",
        poolCreatedAt: "2024-01-01T00:00:00.000Z",
        reserveInUsd: 5_000_000,
        volumeH24: 100_000,
        priceChangeH24: 1,
        fdvUsd: 1,
        marketCapUsd: 1,
        baseMint: null,
        quoteMint: null,
        network: "solana",
      },
    ]),
    holders: okSection([]),
    priceUsd: okSection(1),
    rpc: {
      data: { mintAuthority: null, freezeAuthority: null, decimals: 6, supply: "1" },
      receipts: [
        receipt("result.value.data.parsed.info.mintAuthority", null),
        receipt("result.value.data.parsed.info.freezeAuthority", null),
      ],
    },
    quote: { data: { outAmount: "500000000", priceImpactPct: "0", inAmount: "500000000" }, receipts: [] },
    outputDecimals: 6,
    ...overrides,
  };
}

function statusOf(inputs: AssessInputs, id: string) {
  return assess(inputs, policy).checks.find((item) => item.id === id)?.status;
}

describe("threshold boundaries", () => {
  it("flags liquidity at the warn and block ratios", () => {
    expect(statusOf(base({ sizeUsd: 5_000_000 * 0.009 }), "liquidity_depth")).toBe("OK");
    expect(statusOf(base({ sizeUsd: 5_000_000 * 0.01 }), "liquidity_depth")).toBe("WARN");
    expect(statusOf(base({ sizeUsd: 5_000_000 * 0.05 }), "liquidity_depth")).toBe("BLOCK");
  });

  it("flags pool age at 1 hour and 24 hours", () => {
    const young = (hours: number) =>
      base({
        pools: okSection([
          {
            name: "TEST",
            poolCreatedAt: new Date(NOW.getTime() - hours * 3_600_000).toISOString(),
            reserveInUsd: 5_000_000,
            volumeH24: 1,
            priceChangeH24: 0,
            fdvUsd: null,
            marketCapUsd: null,
            baseMint: null,
            quoteMint: null,
            network: "solana",
          },
        ]),
      });
    expect(statusOf(young(0.5), "pool_age")).toBe("BLOCK");
    expect(statusOf(young(1), "pool_age")).toBe("BLOCK");
    expect(statusOf(young(2), "pool_age")).toBe("WARN");
    expect(statusOf(young(24), "pool_age")).toBe("WARN");
    expect(statusOf(young(25), "pool_age")).toBe("OK");
  });

  it("flags holder concentration at 40 and 70 on a shallow pool", () => {
    const holders = (top10Pct: number) =>
      base({
        tokenInfo: okSection({ ...base().tokenInfo.data!, top10Pct }, "distribution_percentage.top_10"),
        pools: okSection([{ ...base().pools.data![0]!, reserveInUsd: 20_000 }]),
      });
    expect(statusOf(holders(39.9), "holder_concentration")).toBe("OK");
    expect(statusOf(holders(40), "holder_concentration")).toBe("WARN");
    expect(statusOf(holders(70), "holder_concentration")).toBe("BLOCK");
  });

  it("does not warn a deep pool until holders reach 70 percent", () => {
    const holders = (top10Pct: number) =>
      base({
        tokenInfo: okSection({ ...base().tokenInfo.data!, top10Pct }, "distribution_percentage.top_10"),
        pools: okSection([{ ...base().pools.data![0]!, reserveInUsd: 1_000_000 }]),
      });
    expect(statusOf(holders(64), "holder_concentration")).toBe("OK");
    expect(statusOf(holders(70), "holder_concentration")).toBe("WARN");
    expect(statusOf(holders(90), "holder_concentration")).toBe("BLOCK");
  });

  it("warns when GT score is under 30 and not at 30", () => {
    const score = (gtScore: number) =>
      base({ tokenInfo: okSection({ ...base().tokenInfo.data!, gtScore }, "gt_score") });
    expect(statusOf(score(30), "token_quality")).toBe("OK");
    expect(statusOf(score(29.9), "token_quality")).toBe("WARN");
  });

  it("warns when volume over liquidity is above 20", () => {
    const activity = (volumeH24: number) =>
      base({
        pools: okSection([{ ...base().pools.data![0]!, volumeH24, reserveInUsd: 1000 }]),
      });
    expect(statusOf(activity(20_000), "market_activity")).toBe("OK");
    expect(statusOf(activity(20_001), "market_activity")).toBe("WARN");
  });

  it("flags price deviation at 2% and 5%", () => {
    const deviation = (pct: number) => {
      const cg = 1;
      const implied = 1 + pct / 100;
      const tokens = 500 / implied;
      return base({
        priceUsd: okSection(cg, "token_prices"),
        quote: { data: { outAmount: String(Math.round(tokens * 1e6)), priceImpactPct: "0", inAmount: "500000000" }, receipts: [] },
      });
    };
    expect(statusOf(deviation(1.9), "price_sanity")).toBe("OK");
    expect(statusOf(deviation(2), "price_sanity")).toBe("WARN");
    expect(statusOf(deviation(5), "price_sanity")).toBe("BLOCK");
  });
});

describe("verdict aggregation", () => {
  it.each([null, "unknown", "unexpected", "  "])(
    "does not allow when honeypot evidence is %s",
    (isHoneypot) => {
      const result = assess(
        base({ tokenInfo: okSection({ ...base().tokenInfo.data!, isHoneypot }, "is_honeypot") }),
        policy,
      );
      expect(result.checks.find((item) => item.id === "honeypot")?.status).toBe("UNAVAILABLE");
      expect(result.verdict).toBe("INCONCLUSIVE");
    },
  );

  it.each(["no", "false", "NO "])("accepts an explicit negative honeypot flag (%s)", (isHoneypot) => {
    const result = assess(
      base({ tokenInfo: okSection({ ...base().tokenInfo.data!, isHoneypot }, "is_honeypot") }),
      policy,
    );
    expect(result.checks.find((item) => item.id === "honeypot")?.status).toBe("OK");
    expect(result.verdict).toBe("ALLOW");
  });

  it("does not allow a swap when the quote check was skipped", () => {
    const result = assess(
      base({ quote: { data: null, receipts: [], skipped: true } }),
      policy,
    );
    expect(result.checks.find((item) => item.id === "price_sanity")?.status).toBe("SKIPPED");
    expect(result.verdict).toBe("INCONCLUSIVE");
  });

  it("does not allow when liquidity or authority evidence is unavailable", () => {
    const missingPool = assess(base({ pools: { data: null, receipts: [], unavailable: true } }), policy);
    const missingAuthority = assess(base({ rpc: { data: null, receipts: [], unavailable: true } }), policy);
    expect(missingPool.verdict).toBe("INCONCLUSIVE");
    expect(missingAuthority.verdict).toBe("INCONCLUSIVE");
  });

  it("returns BLOCK when any check blocks", () => {
    const result = assess(
      base({
        tokenInfo: okSection({ ...base().tokenInfo.data!, isHoneypot: "yes" }, "is_honeypot"),
      }),
      policy,
    );
    expect(result.verdict).toBe("BLOCK");
  });

  it("returns INCONCLUSIVE when three checks are unavailable and nothing warns", () => {
    const result = assess(
      base({
        tokenInfo: { data: null, receipts: [], unavailable: true },
        pools: { data: null, receipts: [], unavailable: true },
        quote: { data: null, receipts: [], unavailable: true },
        priceUsd: { data: null, receipts: [], unavailable: true },
      }),
      policy,
    );
    expect(result.verdict).toBe("INCONCLUSIVE");
    expect(result.checks.filter((item) => item.status === "UNAVAILABLE").length).toBeGreaterThanOrEqual(3);
  });

  it("warns for a trusted issuer freeze authority and blocks everyone else", () => {
    const frozen = (mint: string) =>
      assess(
        base({
          mint,
          rpc: {
            data: { mintAuthority: null, freezeAuthority: "Freeze111", decimals: 6, supply: "1" },
            receipts: [receipt("freezeAuthority", "Freeze111")],
          },
          tokenInfo: okSection(
            { ...base().tokenInfo.data!, freezeAuthority: "yes", mintAuthority: "no" },
            "freeze_authority",
          ),
        }),
        policy,
      );
    expect(frozen(policy.trustedIssuers[0]!.mint).checks.find((item) => item.id === "token_authorities")?.status).toBe("WARN");
    expect(frozen("Mint111111111111111111111111111111111111111").verdict).toBe("BLOCK");
  });

  it("warns when CoinGecko and RPC disagree about mint authority", () => {
    const result = assess(
      base({
        rpc: {
          data: { mintAuthority: null, freezeAuthority: null, decimals: 6, supply: "1" },
          receipts: [receipt("mintAuthority", null)],
        },
        tokenInfo: okSection({ ...base().tokenInfo.data!, mintAuthority: "yes" }, "mint_authority"),
      }),
      policy,
    );
    const authority = result.checks.find((item) => item.id === "token_authorities");
    expect(authority?.status).toBe("WARN");
    expect(authority?.display).toContain("disagree");
  });
});

describe("policy shape", () => {
  it("loads the default thresholds", () => {
    const loaded: Policy = policy;
    expect(loaded.liquidity_ratio).toEqual({ warn: 0.01, block: 0.05 });
  });
});
