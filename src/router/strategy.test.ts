import { describe, expect, it } from "vitest";

import { DEFAULT_ROUTING_CONFIG } from "./config.js";
import { route } from "./index.js";
import type { ModelPricing, RouterOptions } from "./index.js";

const modelPricing = new Map<string, ModelPricing>([
  ["deepseek-v4-flash", { inputPrice: 0.28, outputPrice: 0.42 }],
  ["deepseek-v4-pro", { inputPrice: 0.56, outputPrice: 1.68 }],
]);

function opts(hasTools = false): RouterOptions {
  return { config: DEFAULT_ROUTING_CONFIG, modelPricing, hasTools };
}

describe("DeepSeek routing strategy", () => {
  it("routes simple prompts to flash", () => {
    const decision = route("what is JSON?", undefined, 512, opts());
    expect(decision.model).toBe("deepseek-v4-flash");
  });

  it("routes reasoning prompts to pro", () => {
    const decision = route(
      "prove this theorem step by step and explain the reasoning",
      undefined,
      4096,
      opts(),
    );
    expect(decision.model).toBe("deepseek-v4-pro");
  });

  it("routes tool requests to pro", () => {
    const decision = route("update the repository files", undefined, 4096, opts(true));
    expect(decision.model).toBe("deepseek-v4-pro");
    expect(decision.profile).toBe("agentic");
    expect(decision.tierConfigs).toEqual(DEFAULT_ROUTING_CONFIG.agenticTiers);
  });
});
