import { describe, expect, it } from "vitest";

import {
  calculateModelCost,
  filterByToolCalling,
  getFallbackChain,
  getFallbackChainFiltered,
  type ModelPricing,
} from "./selector.js";
import type { TierConfig } from "./types.js";

const tiers: Record<"SIMPLE" | "MEDIUM" | "COMPLEX" | "REASONING", TierConfig> = {
  SIMPLE: { primary: "deepseek-v4-flash", fallback: ["deepseek-v4-pro"] },
  MEDIUM: { primary: "deepseek-v4-flash", fallback: ["deepseek-v4-pro"] },
  COMPLEX: { primary: "deepseek-v4-pro", fallback: [] },
  REASONING: { primary: "deepseek-v4-pro", fallback: [] },
};

const pricing = new Map<string, ModelPricing>([
  ["deepseek-v4-flash", { inputPrice: 0.28, outputPrice: 0.42 }],
  ["deepseek-v4-pro", { inputPrice: 0.56, outputPrice: 1.68 }],
]);

describe("DeepSeek selector", () => {
  it("builds fallback chains only from DeepSeek models", () => {
    expect(getFallbackChain("SIMPLE", tiers)).toEqual([
      "deepseek-v4-flash",
      "deepseek-v4-pro",
    ]);
    expect(getFallbackChain("COMPLEX", tiers)).toEqual(["deepseek-v4-pro"]);
  });

  it("does not add payment minimums to cost estimates", () => {
    const cost = calculateModelCost("deepseek-v4-flash", pricing, 1_000, 1_000);
    expect(cost.costEstimate).toBeCloseTo(0.0007, 6);
  });

  it("filters by context window", () => {
    const chain = getFallbackChainFiltered("SIMPLE", tiers, 900_000, (model) =>
      model === "deepseek-v4-flash" ? 100_000 : 1_000_000,
    );
    expect(chain).toEqual(["deepseek-v4-pro"]);
  });

  it("keeps both DeepSeek models for tool calling", () => {
    const filtered = filterByToolCalling(
      ["deepseek-v4-flash", "deepseek-v4-pro"],
      true,
      () => true,
    );
    expect(filtered).toEqual(["deepseek-v4-flash", "deepseek-v4-pro"]);
  });
});
