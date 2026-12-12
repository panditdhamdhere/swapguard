import { z } from "zod";
import policy from "../../policy.json";

const thresholdSchema = z.object({
  warn: z.number(),
  block: z.number().optional(),
});

export const policySchema = z.object({
  liquidity_ratio: thresholdSchema.extend({ block: z.number() }),
  pool_age_hours: thresholdSchema.extend({ block: z.number() }),
  top10_holders_pct: thresholdSchema.extend({ block: z.number() }),
  gt_score_min: thresholdSchema,
  volume_to_liquidity_max: thresholdSchema,
  price_deviation_pct: thresholdSchema.extend({ block: z.number() }),
  trustedIssuers: z.array(
    z.object({
      symbol: z.string().min(1),
      mint: z.string().min(32),
    }),
  ),
});

export type Policy = z.infer<typeof policySchema>;

export function loadPolicy(): Policy {
  return policySchema.parse(policy);
}
