import { describe, expect, it } from "vitest";

import {
  DEEPSEEK_MODELS,
  MODEL_ALIASES,
  OPENCLAW_MODELS,
  VISIBLE_OPENCLAW_MODELS,
  buildProviderModels,
  getActivePromoPrice,
  getAgenticModels,
  getModelContextWindow,
  isAgenticModel,
  isReasoningModel,
  resolveModelAlias,
  supportsToolCalling,
  validateModelId,
} from "./models.js";

describe("DeepSeek model registry", () => {
  it("contains only auto and the two DeepSeek models", () => {
    expect(DEEPSEEK_MODELS.map((m) => m.id)).toEqual([
      "auto",
      "deepseek-v4-flash",
      "deepseek-v4-pro",
    ]);
    expect(OPENCLAW_MODELS.map((m) => m.id)).toEqual([
      "auto",
      "deepseek-v4-flash",
      "deepseek-v4-pro",
    ]);
    expect(VISIBLE_OPENCLAW_MODELS.map((m) => m.id)).toEqual([
      "auto",
      "deepseek-v4-flash",
      "deepseek-v4-pro",
    ]);
  });

  it("rejects legacy provider model IDs", () => {
    const legacyAutoId = ["block", "run/auto"].join("");
    const legacyFreeProviderId = ["fr", "ee/deepseek-v4-pro"].join("");
    const legacyExternalProviderId = ["open", "ai/", "g", "pt-5.5"].join("");

    expect(validateModelId("auto")).toEqual({ ok: true, model: "auto" });
    expect(validateModelId("deepseek-v4-flash")).toEqual({
      ok: true,
      model: "deepseek-v4-flash",
    });
    expect(validateModelId("deepseek-v4-pro")).toEqual({
      ok: true,
      model: "deepseek-v4-pro",
    });
    expect(validateModelId(legacyAutoId).ok).toBe(false);
    expect(validateModelId(legacyFreeProviderId).ok).toBe(false);
    expect(validateModelId(legacyExternalProviderId).ok).toBe(false);
  });

  it("keeps API aliases strict", () => {
    expect(resolveModelAlias("auto")).toBe("auto");
    expect(resolveModelAlias("deepseek-v4-flash")).toBe("deepseek-v4-flash");
    expect(resolveModelAlias("deepseek-v4-pro")).toBe("deepseek-v4-pro");
    expect(resolveModelAlias("flash")).toBe("flash");
    expect(resolveModelAlias("pro")).toBe("pro");
  });

  it("builds an OpenClaw provider model config", () => {
    const cfg = buildProviderModels("http://127.0.0.1:8402");
    expect(cfg.baseUrl).toBe("http://127.0.0.1:8402/v1");
    expect(cfg.api).toBe("openai-completions");
    expect(cfg.models.map((m) => m.id)).toEqual(["auto", "deepseek-v4-flash", "deepseek-v4-pro"]);
    expect(buildProviderModels("http://127.0.0.1:8402/v1").baseUrl).toBe(
      "http://127.0.0.1:8402/v1",
    );
    expect(buildProviderModels("http://127.0.0.1:8402/v1/").baseUrl).toBe(
      "http://127.0.0.1:8402/v1",
    );
  });

  it("reports model capabilities", () => {
    expect(isReasoningModel("deepseek-v4-flash")).toBe(true);
    expect(isReasoningModel("deepseek-v4-pro")).toBe(true);
    expect(supportsToolCalling("deepseek-v4-flash")).toBe(true);
    expect(supportsToolCalling("deepseek-v4-pro")).toBe(true);
    expect(getModelContextWindow("deepseek-v4-flash")).toBeGreaterThan(0);
    expect(getModelContextWindow("deepseek-v4-pro")).toBeGreaterThan(0);
  });

  it("does not expose legacy compatibility model exports", async () => {
    const exports = await import("./models.js");
    const legacyModelExport = ["BLOCK", "RUN_MODELS"].join("");

    expect(legacyModelExport in exports).toBe(false);
    expect(MODEL_ALIASES).toEqual({});
    expect(getActivePromoPrice(DEEPSEEK_MODELS[1])).toBeUndefined();
    expect(getAgenticModels()).toEqual(["deepseek-v4-pro"]);
    expect(isAgenticModel("deepseek-v4-pro")).toBe(true);
    expect(isAgenticModel("deepseek-v4-flash")).toBe(false);
    expect(isAgenticModel("auto")).toBe(false);
  });
});
