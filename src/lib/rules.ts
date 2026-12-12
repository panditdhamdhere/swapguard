import type { Policy } from "@/lib/policy";
import type { HolderRow, PoolRow, TokenInfoData } from "@/lib/providers/coingecko";
import type { QuoteData } from "@/lib/providers/jupiter";
import type { MintAuthorities } from "@/lib/providers/solanaRpc";
import type { Assessment, Check, Receipt, Status, Verdict } from "@/lib/types";

export type Section<T> = {
  data: T | null;
  receipts: Receipt[];
  unavailable?: boolean;
  skipped?: boolean;
};

export type AssessInputs = {
  mint: string;
  symbol: string;
  name: string;
  inputSymbol: string;
  amount: number;
  sizeUsd: number;
  now?: Date;
  tokenInfo: Section<TokenInfoData>;
  pools: Section<PoolRow[]>;
  holders: Section<HolderRow[]>;
  priceUsd: Section<number>;
  rpc: Section<MintAuthorities>;
  quote: Section<QuoteData>;
  outputDecimals: number | null;
};

export function formatPlain(value: number): string {
  if (!Number.isFinite(value)) return "0";
  const abs = Math.abs(value);
  const digits = abs >= 100 ? 1 : abs >= 1 ? 2 : 4;
  const fixed = value.toFixed(digits);
  return fixed.replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, "");
}

export function formatLiquidity(ratio: number): string {
  return `${formatPlain(ratio * 100)}% of pool liquidity`;
}

export function formatPoolAge(hours: number): string {
  return `${formatPlain(hours)} hours old`;
}

export function formatHolders(pct: number): string {
  return `${formatPlain(pct)}% held by the top 10`;
}

export function formatActivity(ratio: number): string {
  return `${formatPlain(ratio)}x 24h volume over liquidity`;
}

export function formatDeviation(pct: number): string {
  return `${formatPlain(pct)}% from the CoinGecko price`;
}

export function formatGtScore(score: number, verified: boolean | null): string {
  const flag =
    verified === true ? "verified" : verified === false ? "not verified" : "verification unknown";
  return `GT score ${formatPlain(score)}, ${flag}`;
}

function check(input: Check): Check {
  return input;
}

const REQUIRED_CHECKS = new Set(["liquidity_depth", "token_authorities", "honeypot", "price_sanity"]);

function worst(checks: Check[]): Verdict {
  const statuses = checks.map((item) => item.status);
  if (statuses.includes("BLOCK")) return "BLOCK";
  if (statuses.includes("WARN")) return "WARN";
  if (checks.some((item) => REQUIRED_CHECKS.has(item.id) && (item.status === "UNAVAILABLE" || item.status === "SKIPPED"))) {
    return "INCONCLUSIVE";
  }
  const unavailable = statuses.filter((status) => status === "UNAVAILABLE").length;
  if (unavailable >= 3) return "INCONCLUSIVE";
  return "ALLOW";
}

function higherIsWorse(
  value: number,
  warn: number,
  block?: number,
): Status {
  if (block !== undefined && value >= block) return "BLOCK";
  if (value >= warn) return "WARN";
  return "OK";
}

function authoritySet(value: string | null | undefined): boolean | null {
  if (value === null || value === undefined) return null;
  const text = value.trim().toLowerCase();
  if (text === "" || text === "no" || text === "null" || text === "none") return false;
  if (text === "yes") return true;
  return true;
}

export function assess(inputs: AssessInputs, policy: Policy): Assessment {
  const receipts = [
    ...inputs.tokenInfo.receipts,
    ...inputs.pools.receipts,
    ...inputs.holders.receipts,
    ...inputs.priceUsd.receipts,
    ...inputs.rpc.receipts,
    ...inputs.quote.receipts,
  ];
  const checks: Check[] = [
    liquidityCheck(inputs, policy),
    poolAgeCheck(inputs, policy),
    holderCheck(inputs, policy),
    authorityCheck(inputs, policy),
    honeypotCheck(inputs),
    qualityCheck(inputs, policy),
    activityCheck(inputs, policy),
    priceCheck(inputs, policy),
  ];
  return {
    verdict: worst(checks),
    checks,
    receipts,
    token: { mint: inputs.mint, symbol: inputs.symbol, name: inputs.name },
    input: {
      symbol: inputs.inputSymbol,
      amount: inputs.amount,
      sizeUsd: inputs.sizeUsd,
    },
    policy: { ...policy },
  };
}

function topPool(inputs: AssessInputs): PoolRow | null {
  const rows = inputs.pools.data;
  if (!rows || rows.length === 0) return null;
  return rows[0] ?? null;
}

function liquidityCheck(inputs: AssessInputs, policy: Policy): Check {
  const pool = topPool(inputs);
  const reserve = pool?.reserveInUsd ?? null;
  const ids = receiptIds(inputs.pools.receipts, "reserve_in_usd");
  if (inputs.pools.unavailable || reserve === null || reserve <= 0) {
    return check({
      id: "liquidity_depth",
      title: "Liquidity depth",
      status: "UNAVAILABLE",
      value: null,
      display: "Pool liquidity unavailable",
      threshold: `warn at ${policy.liquidity_ratio.warn * 100}% of the pool, block at ${policy.liquidity_ratio.block * 100}%`,
      explanation: "The top pool reserve was not available, so trade size could not be compared with liquidity.",
      receiptIds: ids,
    });
  }
  const ratio = inputs.sizeUsd / reserve;
  const status = higherIsWorse(ratio, policy.liquidity_ratio.warn, policy.liquidity_ratio.block);
  return check({
    id: "liquidity_depth",
    title: "Liquidity depth",
    status,
    value: ratio,
    display: formatLiquidity(ratio),
    threshold: `warn at ${policy.liquidity_ratio.warn * 100}% of the pool, block at ${policy.liquidity_ratio.block * 100}%`,
    explanation:
      status === "BLOCK"
        ? "This trade is large relative to the deepest pool."
        : status === "WARN"
          ? "This trade is big enough to move the deepest pool."
          : "This trade is small relative to the deepest pool.",
    receiptIds: ids,
  });
}

function poolAgeCheck(inputs: AssessInputs, policy: Policy): Check {
  const created = topPool(inputs)?.poolCreatedAt ?? null;
  const ids = receiptIds(inputs.pools.receipts, "pool_created_at");
  const createdMs = created ? Date.parse(created) : Number.NaN;
  if (inputs.pools.unavailable || !Number.isFinite(createdMs)) {
    return check({
      id: "pool_age",
      title: "Pool age",
      status: "UNAVAILABLE",
      value: null,
      display: "Pool age unavailable",
      threshold: `block under ${policy.pool_age_hours.block} hour, warn under ${policy.pool_age_hours.warn} hours`,
      explanation: "The top pool creation time was not available.",
      receiptIds: ids,
    });
  }
  const hours = ((inputs.now ?? new Date()).getTime() - createdMs) / 3_600_000;
  const age = Math.max(0, hours);
  let status: Status = "OK";
  if (age <= policy.pool_age_hours.block) status = "BLOCK";
  else if (age <= policy.pool_age_hours.warn) status = "WARN";
  return check({
    id: "pool_age",
    title: "Pool age",
    status,
    value: age,
    display: formatPoolAge(age),
    threshold: `block under ${policy.pool_age_hours.block} hour, warn under ${policy.pool_age_hours.warn} hours`,
    explanation:
      status === "BLOCK"
        ? "The deepest pool was created very recently."
        : status === "WARN"
          ? "The deepest pool is still new."
          : "The deepest pool is older than the warning window.",
    receiptIds: ids,
  });
}

function holderCheck(inputs: AssessInputs, policy: Policy): Check {
  const fromInfo = inputs.tokenInfo.data?.top10Pct ?? null;
  const infoIds = receiptIds(inputs.tokenInfo.receipts, "top_10");
  let pct = fromInfo;
  let ids = infoIds;
  if (pct === null && inputs.holders.data && inputs.holders.data.length > 0) {
    const top = inputs.holders.data.slice(0, 10);
    const values = top
      .map((holder) => holder.percentage)
      .filter((value): value is number => value !== null);
    if (values.length > 0) {
      pct = values.reduce((sum, value) => sum + value, 0);
      ids = inputs.holders.receipts.map((item) => item.id);
    }
  }
  if (pct === null) {
    return check({
      id: "holder_concentration",
      title: "Holder concentration",
      status: "UNAVAILABLE",
      value: null,
      display: "Top 10 holder share unavailable",
      threshold: `warn at ${policy.top10_holders_pct.warn}%, block at ${policy.top10_holders_pct.block}%`,
      explanation: "Holder distribution was not available.",
      receiptIds: ids,
    });
  }
  const reserve = topPool(inputs)?.reserveInUsd ?? 0;
  const deepPool = reserve >= 250_000;
  const warnAt = deepPool
    ? Math.max(policy.top10_holders_pct.warn, 70)
    : policy.top10_holders_pct.warn;
  const blockAt = deepPool
    ? Math.max(policy.top10_holders_pct.block, 90)
    : policy.top10_holders_pct.block;
  const status = higherIsWorse(pct, warnAt, blockAt);
  return check({
    id: "holder_concentration",
    title: "Holder concentration",
    status,
    value: pct,
    display: formatHolders(pct),
    threshold: deepPool
      ? `deep pool: warn at ${warnAt}%, block at ${blockAt}%`
      : `warn at ${warnAt}%, block at ${blockAt}%`,
    explanation:
      status === "BLOCK"
        ? "The top 10 holders control most of the supply."
        : status === "WARN"
          ? "The top 10 holders control a large share of the supply."
          : "The top 10 holders do not control most of the supply.",
    receiptIds: ids,
  });
}

function authorityCheck(inputs: AssessInputs, policy: Policy): Check {
  const rpc = inputs.rpc.data;
  const info = inputs.tokenInfo.data;
  const ids = [
    ...receiptIds(inputs.rpc.receipts, "mintAuthority"),
    ...receiptIds(inputs.rpc.receipts, "freezeAuthority"),
    ...receiptIds(inputs.tokenInfo.receipts, "mint_authority"),
    ...receiptIds(inputs.tokenInfo.receipts, "freeze_authority"),
  ];
  const rpcMint = rpc ? rpc.mintAuthority !== null : null;
  const rpcFreeze = rpc ? rpc.freezeAuthority !== null : null;
  const cgMint = authoritySet(info?.mintAuthority);
  const cgFreeze = authoritySet(info?.freezeAuthority);
  if (!rpc) {
    return check({
      id: "token_authorities",
      title: "Mint and freeze authorities",
      status: "UNAVAILABLE",
      value: null,
      display: "Authority data unavailable",
      explanation: "Solana RPC did not provide the mint and freeze authority state.",
      receiptIds: ids,
    });
  }
  const disagree =
    (rpcMint !== null && cgMint !== null && rpcMint !== cgMint) ||
    (rpcFreeze !== null && cgFreeze !== null && rpcFreeze !== cgFreeze);
  const mintSet = rpcMint ?? cgMint ?? false;
  const freezeSet = rpcFreeze ?? cgFreeze ?? false;
  const trusted = policy.trustedIssuers.some((issuer) => issuer.mint === inputs.mint);
  let status: Status = "OK";
  if (freezeSet) status = trusted ? "WARN" : "BLOCK";
  else if (mintSet || disagree) status = "WARN";
  if (disagree && status === "OK") status = "WARN";
  const parts: string[] = [];
  parts.push(mintSet ? "Mint authority is still set" : "Mint authority is renounced");
  parts.push(
    freezeSet
      ? trusted
        ? "Freeze authority is set on a trusted issuer"
        : "Freeze authority is still set"
      : "Freeze authority is renounced",
  );
  if (disagree) parts.push("CoinGecko and RPC disagree");
  return check({
    id: "token_authorities",
    title: "Mint and freeze authorities",
    status,
    value: freezeSet ? "freeze" : mintSet ? "mint" : "renounced",
    display: parts.join(". "),
    threshold: "mint authority warns; freeze authority blocks unless the mint is a trusted issuer",
    explanation: parts.join(". ") + ".",
    receiptIds: ids,
  });
}

function honeypotCheck(inputs: AssessInputs): Check {
  const raw = inputs.tokenInfo.data?.isHoneypot ?? null;
  const ids = receiptIds(inputs.tokenInfo.receipts, "is_honeypot");
  if (inputs.tokenInfo.unavailable || raw === null) {
    return check({
      id: "honeypot",
      title: "Honeypot",
      status: "UNAVAILABLE",
      value: null,
      display: "Honeypot flag unavailable",
      explanation: "CoinGecko did not return is_honeypot.",
      receiptIds: ids,
    });
  }
  const text = String(raw).trim().toLowerCase();
  let status: Status = "UNAVAILABLE";
  let display = "Honeypot status unknown";
  if (text === "yes" || text === "true") {
    status = "BLOCK";
    display = "Flagged as a honeypot";
  } else if (text === "no" || text === "false") {
    status = "OK";
    display = "Not flagged as a honeypot";
  }
  return check({
    id: "honeypot",
    title: "Honeypot",
    status,
    value: text,
    display,
    threshold: "honeypot yes blocks",
    explanation: display,
    receiptIds: ids,
  });
}

function qualityCheck(inputs: AssessInputs, policy: Policy): Check {
  const score = inputs.tokenInfo.data?.gtScore ?? null;
  const verified = inputs.tokenInfo.data?.gtVerified ?? null;
  const ids = receiptIds(inputs.tokenInfo.receipts, "gt_score");
  if (inputs.tokenInfo.unavailable || score === null) {
    return check({
      id: "token_quality",
      title: "Token quality",
      status: "UNAVAILABLE",
      value: null,
      display: "GT score unavailable",
      threshold: `warn under ${policy.gt_score_min.warn}`,
      explanation: "CoinGecko did not return gt_score.",
      receiptIds: ids,
    });
  }
  const status: Status = score < policy.gt_score_min.warn ? "WARN" : "OK";
  return check({
    id: "token_quality",
    title: "Token quality",
    status,
    value: score,
    display: formatGtScore(score, verified),
    threshold: `warn under ${policy.gt_score_min.warn}`,
    explanation:
      status === "WARN"
        ? "The GeckoTerminal score is below the warning line."
        : "The GeckoTerminal score is at or above the warning line.",
    receiptIds: ids,
  });
}

function activityCheck(inputs: AssessInputs, policy: Policy): Check {
  const pool = topPool(inputs);
  const ids = [
    ...receiptIds(inputs.pools.receipts, "volume_usd.h24"),
    ...receiptIds(inputs.pools.receipts, "reserve_in_usd"),
  ];
  const volume = pool?.volumeH24 ?? null;
  const reserve = pool?.reserveInUsd ?? null;
  if (inputs.pools.unavailable || volume === null || reserve === null || reserve <= 0) {
    return check({
      id: "market_activity",
      title: "Market activity",
      status: "UNAVAILABLE",
      value: null,
      display: "24h volume unavailable",
      threshold: `warn above ${policy.volume_to_liquidity_max.warn}x liquidity`,
      explanation: "24h volume or pool liquidity was missing.",
      receiptIds: ids,
    });
  }
  const ratio = volume / reserve;
  const status: Status = ratio > policy.volume_to_liquidity_max.warn ? "WARN" : "OK";
  return check({
    id: "market_activity",
    title: "Market activity",
    status,
    value: ratio,
    display: formatActivity(ratio),
    threshold: `warn above ${policy.volume_to_liquidity_max.warn}x liquidity`,
    explanation:
      status === "WARN"
        ? "24h volume is very high compared with liquidity."
        : "24h volume is within the liquidity bound.",
    receiptIds: ids,
  });
}

function priceCheck(inputs: AssessInputs, policy: Policy): Check {
  const ids = [
    ...inputs.quote.receipts.map((item) => item.id),
    ...receiptIds(inputs.priceUsd.receipts, "token_prices"),
  ];
  if (inputs.quote.skipped) {
    return check({
      id: "price_sanity",
      title: "Price sanity",
      status: "SKIPPED",
      value: null,
      display: "Jupiter quote skipped",
      threshold: `warn at ${policy.price_deviation_pct.warn}%, block at ${policy.price_deviation_pct.block}%`,
      explanation: "No Jupiter quote was used for this check.",
      receiptIds: ids,
    });
  }
  const cg = inputs.priceUsd.data;
  const outRaw = inputs.quote.data ? Number(inputs.quote.data.outAmount) : Number.NaN;
  const decimals = inputs.outputDecimals;
  if (
    inputs.quote.unavailable ||
    inputs.priceUsd.unavailable ||
    cg === null ||
    cg <= 0 ||
    decimals === null ||
    !Number.isFinite(outRaw) ||
    outRaw <= 0
  ) {
    return check({
      id: "price_sanity",
      title: "Price sanity",
      status: "UNAVAILABLE",
      value: null,
      display: "Price comparison unavailable",
      threshold: `warn at ${policy.price_deviation_pct.warn}%, block at ${policy.price_deviation_pct.block}%`,
      explanation: "A CoinGecko price or a Jupiter out amount was missing.",
      receiptIds: ids,
    });
  }
  const tokens = outRaw / 10 ** decimals;
  const implied = inputs.sizeUsd / tokens;
  const deviation = (Math.abs(implied - cg) / cg) * 100;
  const status = higherIsWorse(
    deviation,
    policy.price_deviation_pct.warn,
    policy.price_deviation_pct.block,
  );
  return check({
    id: "price_sanity",
    title: "Price sanity",
    status,
    value: deviation,
    display: formatDeviation(deviation),
    threshold: `warn at ${policy.price_deviation_pct.warn}%, block at ${policy.price_deviation_pct.block}%`,
    explanation:
      status === "BLOCK"
        ? "The Jupiter quote implies a very different price from CoinGecko."
        : status === "WARN"
          ? "The Jupiter quote and CoinGecko price differ."
          : "The Jupiter quote is close to the CoinGecko price.",
    receiptIds: ids,
  });
}

function receiptIds(receipts: Receipt[], fieldIncludes: string): string[] {
  const matched = receipts.filter((item) => item.field.includes(fieldIncludes)).map((item) => item.id);
  return matched.length > 0 ? matched : receipts.map((item) => item.id);
}
