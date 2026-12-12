import { describe, expect, it } from "vitest";
import presets from "@/data/presets.json";
import { runAgent } from "@/lib/agent";
import {
  bannerText,
  formatReceiptJson,
  groupChecks,
  numbersBadge,
  presetChipLabel,
  showJupiterLink,
  verdictView,
} from "@/lib/ui";
import type { Check } from "@/lib/types";

const checks: Check[] = [
  { id: "a", title: "Liquidity", status: "OK", value: 1, display: "1", explanation: "fine", receiptIds: [] },
  { id: "b", title: "Honeypot", status: "BLOCK", value: "yes", display: "yes", explanation: "blocked", receiptIds: [] },
  { id: "c", title: "Age", status: "WARN", value: 2, display: "2", explanation: "young", receiptIds: [] },
  { id: "d", title: "Holders", status: "UNAVAILABLE", value: null, display: "unavailable", explanation: "plan", receiptIds: [] },
  { id: "e", title: "Quote", status: "SKIPPED", value: null, display: "skipped", explanation: "no key", receiptIds: [] },
];

describe("ui helpers", () => {
  it("maps each verdict to a label, tone, and headline", () => {
    expect(verdictView("ALLOW")).toMatchObject({ headline: "Looks OK to swap", tone: "green" });
    expect(verdictView("WARN")).toMatchObject({ headline: "Proceed with care", tone: "amber" });
    expect(verdictView("BLOCK")).toMatchObject({ headline: "Do not swap", tone: "red" });
    expect(verdictView("INCONCLUSIVE").headline).toContain("do not trade");
  });

  it("groups failing checks before passing ones", () => {
    expect(groupChecks(checks).map((item) => item.status)).toEqual(["BLOCK", "WARN", "UNAVAILABLE", "SKIPPED", "OK"]);
  });

  it("formats a receipt as JSON", () => {
    const json = formatReceiptJson({
      query: "Can I safely swap 500 USDC into JUP?",
      generatedAt: "2026-12-09T00:00:00.000Z",
      dataMode: "mock",
      explanation: { text: "ALLOW", source: "template", numbersChecked: 2, numbersVerified: true },
      assessment: null,
    });
    expect(json).toContain("JUP");
    expect(JSON.parse(json).verdict).toBeNull();
  });

  it("writes an honest banner for each data mode", () => {
    expect(bannerText({ dataMode: "live", receiptDataModes: ["live"], recordedAt: null })).toBe("Live data");
    expect(bannerText({ dataMode: "mock", receiptDataModes: ["synthetic"], recordedAt: null })).toBe(
      "Sample data (synthetic): not real market data",
    );
    expect(
      bannerText({ dataMode: "mock", receiptDataModes: ["recorded"], recordedAt: "2026-12-09T08:05:50.921Z" }),
    ).toBe("Recorded snapshot of real CoinGecko data from 2026-12-09");
  });

  it("labels presets and hides Jupiter after a block", () => {
    expect(presetChipLabel({ expected: "ALLOW", symbol: "JUP" })).toBe("Safe example · JUP");
    expect(presetChipLabel({ expected: "WARN", symbol: "BERN" })).toBe("Risky example · BERN");
    expect(presetChipLabel({ expected: "BLOCK", symbol: "INUX" })).toBe("Dangerous example · INUX");
    expect(presetChipLabel({ expected: "INCONCLUSIVE", symbol: "JUP" })).toBe("Missing data example · JUP");
    expect(showJupiterLink("ALLOW")).toBe(true);
    expect(showJupiterLink("WARN")).toBe(true);
    expect(showJupiterLink("BLOCK")).toBe(false);
    expect(showJupiterLink("INCONCLUSIVE")).toBe(false);
    expect(numbersBadge({ text: "", source: "template", numbersChecked: 4, numbersVerified: true }).text).toContain("4 of 4");
    expect(numbersBadge({ text: "", source: "template", numbersChecked: 1, numbersVerified: false }).text).toBe(
      "Template explanation used",
    );
  });
});

describe("presets in mock mode", () => {
  it("covers ALLOW, INCONCLUSIVE, WARN, and BLOCK", async () => {
    process.env.DATA_MODE = "mock";
    process.env.LLM_PROVIDER = "none";
    delete process.env.COINGECKO_API_KEY;
    for (const preset of presets) {
      const response = await runAgent(preset.query);
      expect(response.assessment?.verdict).toBe(preset.expected);
    }
  });
});
