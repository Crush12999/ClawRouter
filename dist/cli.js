#!/usr/bin/env node
import { createRequire as __cjs_createRequire } from 'node:module'; const require = __cjs_createRequire(import.meta.url);
var __defProp = Object.defineProperty;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __esm = (fn, res) => function __init() {
  return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
};
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// src/config.ts
function normalizeApiRoot(url) {
  return url.replace(/\/+$/, "");
}
function parsePort(value) {
  if (!value) return void 0;
  if (!/^\d+$/.test(value)) return void 0;
  const parsed = Number.parseInt(value, 10);
  if (!Number.isInteger(parsed) || parsed <= 0 || parsed >= 65536) return void 0;
  return parsed;
}
function parseHeaderJson(value) {
  if (!value) return {};
  try {
    const parsed = JSON.parse(value);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("expected object");
    }
    const headers = {};
    for (const [key, headerValue] of Object.entries(parsed)) {
      if (typeof headerValue !== "string") {
        throw new Error(`header ${key} must be a string`);
      }
      headers[key] = headerValue;
    }
    return headers;
  } catch (err) {
    throw new Error(
      `Invalid DEEPSEEK_ROUTER_HEADERS JSON: ${err instanceof Error ? err.message : String(err)}`,
      { cause: err }
    );
  }
}
function resolveDeepSeekConfig(input = {}) {
  const envHeaders = parseHeaderJson(process.env.DEEPSEEK_ROUTER_HEADERS);
  const baseUrl = normalizeApiRoot(
    input.baseUrl ?? process.env.DEEPSEEK_BASE_URL ?? DEFAULT_DEEPSEEK_BASE_URL
  );
  return {
    baseUrl,
    apiKey: input.apiKey ?? process.env.DEEPSEEK_API_KEY,
    headers: { ...envHeaders, ...input.headers ?? {} },
    port: input.port ?? parsePort(process.env.DEEPSEEK_ROUTER_PORT) ?? DEFAULT_ROUTER_PORT,
    defaultModel: input.defaultModel ?? "auto",
    routing: input.routing,
    requestTimeoutMs: input.requestTimeoutMs,
    sessionPinning: input.sessionPinning ?? true
  };
}
function getRouterPort() {
  return resolveDeepSeekConfig().port;
}
var DEFAULT_ROUTER_PORT, DEFAULT_DEEPSEEK_BASE_URL;
var init_config = __esm({
  "src/config.ts"() {
    "use strict";
    DEFAULT_ROUTER_PORT = 8402;
    DEFAULT_DEEPSEEK_BASE_URL = "https://api.deepseek.com";
  }
});

// src/models.ts
function toOpenClawModel(model) {
  return {
    id: model.id,
    name: model.name,
    api: "openai-completions",
    reasoning: model.reasoning,
    input: ["text"],
    cost: {
      input: model.inputPrice,
      output: model.outputPrice,
      cacheRead: 0,
      cacheWrite: 0
    },
    contextWindow: model.contextWindow,
    maxTokens: model.maxOutput
  };
}
function normalizeProviderUrl(baseUrl) {
  const normalized = baseUrl.replace(/\/+$/, "");
  return normalized.endsWith("/v1") ? normalized : `${normalized}/v1`;
}
function buildProviderModels(baseUrl) {
  return {
    baseUrl: normalizeProviderUrl(baseUrl),
    api: "openai-completions",
    models: VISIBLE_OPENCLAW_MODELS
  };
}
function getActivePromoPrice(_model) {
  void _model;
  return void 0;
}
function isAgenticModel(modelId) {
  return modelId === "deepseek-v4-pro";
}
function getAgenticModels() {
  return ["deepseek-v4-pro"];
}
function resolveModelAlias(model) {
  return model.trim();
}
function validateModelId(model) {
  const normalized = resolveModelAlias(model);
  if (SUPPORTED_SET.has(normalized)) {
    return { ok: true, model: normalized };
  }
  return {
    ok: false,
    message: `Unsupported model "${model}". Supported models: ${SUPPORTED_MODEL_IDS.join(", ")}`
  };
}
function findModel(modelId) {
  return DEEPSEEK_MODELS.find((m) => m.id === modelId);
}
function supportsToolCalling(modelId) {
  return findModel(modelId)?.toolCalling ?? false;
}
function supportsVision(_modelId) {
  void _modelId;
  return false;
}
function getModelContextWindow(modelId) {
  return findModel(modelId)?.contextWindow;
}
function isReasoningModel(modelId) {
  return findModel(modelId)?.reasoning ?? false;
}
function getModelPricing(modelId) {
  const model = findModel(modelId);
  return {
    inputPrice: model?.inputPrice ?? 0,
    outputPrice: model?.outputPrice ?? 0
  };
}
var SUPPORTED_MODEL_IDS, DEEPSEEK_MODELS, MODEL_ALIASES, SUPPORTED_SET, OPENCLAW_MODELS, VISIBLE_OPENCLAW_MODELS;
var init_models = __esm({
  "src/models.ts"() {
    "use strict";
    SUPPORTED_MODEL_IDS = ["auto", "deepseek-v4-flash", "deepseek-v4-pro"];
    DEEPSEEK_MODELS = [
      {
        id: "auto",
        name: "Auto (DeepSeek Router)",
        inputPrice: 0,
        outputPrice: 0,
        contextWindow: 1e6,
        maxOutput: 64e3,
        reasoning: true,
        toolCalling: true
      },
      {
        id: "deepseek-v4-flash",
        name: "DeepSeek V4 Flash",
        inputPrice: 0.28,
        outputPrice: 0.42,
        contextWindow: 1e6,
        maxOutput: 64e3,
        reasoning: true,
        toolCalling: true
      },
      {
        id: "deepseek-v4-pro",
        name: "DeepSeek V4 Pro",
        inputPrice: 0.56,
        outputPrice: 1.68,
        contextWindow: 1e6,
        maxOutput: 64e3,
        reasoning: true,
        toolCalling: true
      }
    ];
    MODEL_ALIASES = {};
    SUPPORTED_SET = new Set(SUPPORTED_MODEL_IDS);
    OPENCLAW_MODELS = DEEPSEEK_MODELS.map(toOpenClawModel);
    VISIBLE_OPENCLAW_MODELS = OPENCLAW_MODELS;
  }
});

// src/router/rules.ts
function scoreTokenCount(estimatedTokens, thresholds) {
  if (estimatedTokens < thresholds.simple) {
    return { name: "tokenCount", score: -1, signal: `short (${estimatedTokens} tokens)` };
  }
  if (estimatedTokens > thresholds.complex) {
    return { name: "tokenCount", score: 1, signal: `long (${estimatedTokens} tokens)` };
  }
  return { name: "tokenCount", score: 0, signal: null };
}
function scoreKeywordMatch(text, keywords, name, signalLabel, thresholds, scores) {
  const matches = keywords.filter((kw) => text.includes(kw.toLowerCase()));
  if (matches.length >= thresholds.high) {
    return {
      name,
      score: scores.high,
      signal: `${signalLabel} (${matches.slice(0, 3).join(", ")})`
    };
  }
  if (matches.length >= thresholds.low) {
    return {
      name,
      score: scores.low,
      signal: `${signalLabel} (${matches.slice(0, 3).join(", ")})`
    };
  }
  return { name, score: scores.none, signal: null };
}
function scoreMultiStep(text) {
  const patterns = [/first.*then/i, /step \d/i, /\d\.\s/];
  const hits = patterns.filter((p) => p.test(text));
  if (hits.length > 0) {
    return { name: "multiStepPatterns", score: 0.5, signal: "multi-step" };
  }
  return { name: "multiStepPatterns", score: 0, signal: null };
}
function scoreQuestionComplexity(prompt) {
  const count = (prompt.match(/\?/g) || []).length;
  if (count > 3) {
    return { name: "questionComplexity", score: 0.5, signal: `${count} questions` };
  }
  return { name: "questionComplexity", score: 0, signal: null };
}
function scoreAgenticTask(text, keywords) {
  let matchCount = 0;
  const signals = [];
  for (const keyword of keywords) {
    if (text.includes(keyword.toLowerCase())) {
      matchCount++;
      if (signals.length < 3) {
        signals.push(keyword);
      }
    }
  }
  if (matchCount >= 4) {
    return {
      dimensionScore: {
        name: "agenticTask",
        score: 1,
        signal: `agentic (${signals.join(", ")})`
      },
      agenticScore: 1
    };
  } else if (matchCount >= 3) {
    return {
      dimensionScore: {
        name: "agenticTask",
        score: 0.6,
        signal: `agentic (${signals.join(", ")})`
      },
      agenticScore: 0.6
    };
  } else if (matchCount >= 1) {
    return {
      dimensionScore: {
        name: "agenticTask",
        score: 0.2,
        signal: `agentic-light (${signals.join(", ")})`
      },
      agenticScore: 0.2
    };
  }
  return {
    dimensionScore: { name: "agenticTask", score: 0, signal: null },
    agenticScore: 0
  };
}
function classifyByRules(prompt, systemPrompt, estimatedTokens, config) {
  const userText = prompt.toLowerCase();
  const dimensions = [
    // Token count uses total estimated tokens (system + user) — context size matters for model selection
    scoreTokenCount(estimatedTokens, config.tokenCountThresholds),
    scoreKeywordMatch(
      userText,
      config.codeKeywords,
      "codePresence",
      "code",
      { low: 1, high: 2 },
      { none: 0, low: 0.5, high: 1 }
    ),
    scoreKeywordMatch(
      userText,
      config.reasoningKeywords,
      "reasoningMarkers",
      "reasoning",
      { low: 1, high: 2 },
      { none: 0, low: 0.7, high: 1 }
    ),
    scoreKeywordMatch(
      userText,
      config.technicalKeywords,
      "technicalTerms",
      "technical",
      { low: 2, high: 4 },
      { none: 0, low: 0.5, high: 1 }
    ),
    scoreKeywordMatch(
      userText,
      config.creativeKeywords,
      "creativeMarkers",
      "creative",
      { low: 1, high: 2 },
      { none: 0, low: 0.5, high: 0.7 }
    ),
    scoreKeywordMatch(
      userText,
      config.simpleKeywords,
      "simpleIndicators",
      "simple",
      { low: 1, high: 2 },
      { none: 0, low: -1, high: -1 }
    ),
    scoreMultiStep(userText),
    scoreQuestionComplexity(prompt),
    // 6 new dimensions
    scoreKeywordMatch(
      userText,
      config.imperativeVerbs,
      "imperativeVerbs",
      "imperative",
      { low: 1, high: 2 },
      { none: 0, low: 0.3, high: 0.5 }
    ),
    scoreKeywordMatch(
      userText,
      config.constraintIndicators,
      "constraintCount",
      "constraints",
      { low: 1, high: 3 },
      { none: 0, low: 0.3, high: 0.7 }
    ),
    scoreKeywordMatch(
      userText,
      config.outputFormatKeywords,
      "outputFormat",
      "format",
      { low: 1, high: 2 },
      { none: 0, low: 0.4, high: 0.7 }
    ),
    scoreKeywordMatch(
      userText,
      config.referenceKeywords,
      "referenceComplexity",
      "references",
      { low: 1, high: 2 },
      { none: 0, low: 0.3, high: 0.5 }
    ),
    scoreKeywordMatch(
      userText,
      config.negationKeywords,
      "negationComplexity",
      "negation",
      { low: 2, high: 3 },
      { none: 0, low: 0.3, high: 0.5 }
    ),
    scoreKeywordMatch(
      userText,
      config.domainSpecificKeywords,
      "domainSpecificity",
      "domain-specific",
      { low: 1, high: 2 },
      { none: 0, low: 0.5, high: 0.8 }
    )
  ];
  const agenticResult = scoreAgenticTask(userText, config.agenticTaskKeywords);
  dimensions.push(agenticResult.dimensionScore);
  const agenticScore = agenticResult.agenticScore;
  const signals = dimensions.filter((d) => d.signal !== null).map((d) => d.signal);
  const weights = config.dimensionWeights;
  let weightedScore = 0;
  for (const d of dimensions) {
    const w = weights[d.name] ?? 0;
    weightedScore += d.score * w;
  }
  const reasoningMatches = config.reasoningKeywords.filter(
    (kw) => userText.includes(kw.toLowerCase())
  );
  if (reasoningMatches.length >= 2) {
    const confidence2 = calibrateConfidence(
      Math.max(weightedScore, 0.3),
      // ensure positive for confidence calc
      config.confidenceSteepness
    );
    return {
      score: weightedScore,
      tier: "REASONING",
      confidence: Math.max(confidence2, 0.85),
      signals,
      agenticScore,
      dimensions
    };
  }
  const { simpleMedium, mediumComplex, complexReasoning } = config.tierBoundaries;
  let tier;
  let distanceFromBoundary;
  if (weightedScore < simpleMedium) {
    tier = "SIMPLE";
    distanceFromBoundary = simpleMedium - weightedScore;
  } else if (weightedScore < mediumComplex) {
    tier = "MEDIUM";
    distanceFromBoundary = Math.min(weightedScore - simpleMedium, mediumComplex - weightedScore);
  } else if (weightedScore < complexReasoning) {
    tier = "COMPLEX";
    distanceFromBoundary = Math.min(
      weightedScore - mediumComplex,
      complexReasoning - weightedScore
    );
  } else {
    tier = "REASONING";
    distanceFromBoundary = weightedScore - complexReasoning;
  }
  const confidence = calibrateConfidence(distanceFromBoundary, config.confidenceSteepness);
  if (confidence < config.confidenceThreshold) {
    return { score: weightedScore, tier: null, confidence, signals, agenticScore, dimensions };
  }
  return { score: weightedScore, tier, confidence, signals, agenticScore, dimensions };
}
function calibrateConfidence(distance, steepness) {
  return 1 / (1 + Math.exp(-steepness * distance));
}
var init_rules = __esm({
  "src/router/rules.ts"() {
    "use strict";
  }
});

// src/router/selector.ts
function selectModel(tier, confidence, method, reasoning, tierConfigs, modelPricing, estimatedInputTokens, maxOutputTokens2, routingProfile, agenticScore) {
  const tierConfig = tierConfigs[tier];
  const model = tierConfig.primary;
  const pricing = modelPricing.get(model);
  const inputPrice = pricing?.inputPrice ?? 0;
  const outputPrice = pricing?.outputPrice ?? 0;
  const inputCost = estimatedInputTokens / 1e6 * inputPrice;
  const outputCost = maxOutputTokens2 / 1e6 * outputPrice;
  const costEstimate = inputCost + outputCost;
  const baselinePricing = modelPricing.get(BASELINE_MODEL_ID);
  const baselineInputPrice = baselinePricing?.inputPrice ?? BASELINE_INPUT_PRICE;
  const baselineOutputPrice = baselinePricing?.outputPrice ?? BASELINE_OUTPUT_PRICE;
  const baselineInput = estimatedInputTokens / 1e6 * baselineInputPrice;
  const baselineOutput = maxOutputTokens2 / 1e6 * baselineOutputPrice;
  const baselineCost = baselineInput + baselineOutput;
  const savings = routingProfile === "premium" ? 0 : baselineCost > 0 ? Math.max(0, (baselineCost - costEstimate) / baselineCost) : 0;
  return {
    model,
    tier,
    confidence,
    method,
    reasoning,
    costEstimate,
    baselineCost,
    savings,
    ...agenticScore !== void 0 && { agenticScore }
  };
}
function getFallbackChain(tier, tierConfigs) {
  const config = tierConfigs[tier];
  return [config.primary, ...config.fallback];
}
function calculateModelCost(model, modelPricing, estimatedInputTokens, maxOutputTokens2, routingProfile) {
  const pricing = modelPricing.get(model);
  const inputPrice = pricing?.inputPrice ?? 0;
  const outputPrice = pricing?.outputPrice ?? 0;
  const inputCost = estimatedInputTokens / 1e6 * inputPrice;
  const outputCost = maxOutputTokens2 / 1e6 * outputPrice;
  const costEstimate = inputCost + outputCost;
  const baselinePricing = modelPricing.get(BASELINE_MODEL_ID);
  const baselineInputPrice = baselinePricing?.inputPrice ?? BASELINE_INPUT_PRICE;
  const baselineOutputPrice = baselinePricing?.outputPrice ?? BASELINE_OUTPUT_PRICE;
  const baselineInput = estimatedInputTokens / 1e6 * baselineInputPrice;
  const baselineOutput = maxOutputTokens2 / 1e6 * baselineOutputPrice;
  const baselineCost = baselineInput + baselineOutput;
  const savings = routingProfile === "premium" ? 0 : baselineCost > 0 ? Math.max(0, (baselineCost - costEstimate) / baselineCost) : 0;
  return { costEstimate, baselineCost, savings };
}
function getFallbackChainFiltered(tier, tierConfigs, estimatedTotalTokens, getContextWindow) {
  const fullChain = getFallbackChain(tier, tierConfigs);
  const filtered = fullChain.filter((modelId) => {
    const contextWindow = getContextWindow(modelId);
    if (contextWindow === void 0) {
      return true;
    }
    return contextWindow >= estimatedTotalTokens * 1.1;
  });
  if (filtered.length === 0) {
    return fullChain;
  }
  return filtered;
}
var BASELINE_MODEL_ID, BASELINE_INPUT_PRICE, BASELINE_OUTPUT_PRICE;
var init_selector = __esm({
  "src/router/selector.ts"() {
    "use strict";
    BASELINE_MODEL_ID = "deepseek-v4-pro";
    BASELINE_INPUT_PRICE = 0.56;
    BASELINE_OUTPUT_PRICE = 1.68;
  }
});

// src/router/strategy.ts
function applyPromotions(tierConfigs, promotions, profile, now = /* @__PURE__ */ new Date()) {
  if (!promotions || promotions.length === 0) return tierConfigs;
  let result = tierConfigs;
  for (const promo of promotions) {
    const start = new Date(promo.startDate);
    const end = new Date(promo.endDate);
    if (now < start || now >= end) continue;
    if (promo.routingProfiles && !promo.routingProfiles.includes(profile)) continue;
    if (result === tierConfigs) {
      result = { ...tierConfigs };
      for (const t of Object.keys(result)) {
        result[t] = { ...result[t] };
      }
    }
    for (const [tier, override] of Object.entries(promo.tierOverrides)) {
      if (!result[tier]) continue;
      if (override.primary) result[tier].primary = override.primary;
      if (override.fallback) result[tier].fallback = override.fallback;
    }
  }
  return result;
}
function getStrategy(name) {
  const strategy = registry.get(name);
  if (!strategy) {
    throw new Error(`Unknown routing strategy: ${name}`);
  }
  return strategy;
}
var RulesStrategy, registry;
var init_strategy = __esm({
  "src/router/strategy.ts"() {
    "use strict";
    init_rules();
    init_selector();
    RulesStrategy = class {
      name = "rules";
      route(prompt, systemPrompt, maxOutputTokens2, options) {
        const { config, modelPricing } = options;
        const fullText = `${systemPrompt ?? ""} ${prompt}`;
        const estimatedTokens = Math.ceil(fullText.length / 4);
        const ruleResult = classifyByRules(prompt, systemPrompt, estimatedTokens, config.scoring);
        const { routingProfile } = options;
        let tierConfigs;
        let profileSuffix;
        let profile;
        if (routingProfile === "eco") {
          tierConfigs = config.ecoTiers ?? config.tiers;
          profileSuffix = config.ecoTiers ? " | eco" : " | eco (default tiers)";
          profile = "eco";
        } else if (routingProfile === "premium") {
          tierConfigs = config.premiumTiers ?? config.tiers;
          profileSuffix = config.premiumTiers ? " | premium" : " | premium (default tiers)";
          profile = "premium";
        } else {
          const agenticScore = ruleResult.agenticScore ?? 0;
          const isAutoAgentic = agenticScore >= 0.5;
          const agenticModeSetting = config.overrides.agenticMode;
          const hasToolsInRequest = options.hasTools ?? false;
          let useAgenticTiers;
          if (agenticModeSetting === false) {
            useAgenticTiers = false;
          } else if (agenticModeSetting === true) {
            useAgenticTiers = config.agenticTiers != null;
          } else {
            useAgenticTiers = (hasToolsInRequest || isAutoAgentic) && config.agenticTiers != null;
          }
          tierConfigs = useAgenticTiers ? config.agenticTiers : config.tiers;
          profileSuffix = useAgenticTiers ? ` | agentic${hasToolsInRequest ? " (tools)" : ""}` : "";
          profile = useAgenticTiers ? "agentic" : "auto";
        }
        tierConfigs = applyPromotions(tierConfigs, config.promotions, profile, options.now);
        const agenticScoreValue = ruleResult.agenticScore;
        if (estimatedTokens > config.overrides.maxTokensForceComplex) {
          const decision2 = selectModel(
            "COMPLEX",
            0.95,
            "rules",
            `Input exceeds ${config.overrides.maxTokensForceComplex} tokens${profileSuffix}`,
            tierConfigs,
            modelPricing,
            estimatedTokens,
            maxOutputTokens2,
            routingProfile,
            agenticScoreValue
          );
          return { ...decision2, tierConfigs, profile };
        }
        const hasStructuredOutput = systemPrompt ? /json|structured|schema/i.test(systemPrompt) : false;
        let tier;
        let confidence;
        const method = "rules";
        let reasoning = `score=${ruleResult.score.toFixed(2)} | ${ruleResult.signals.join(", ")}`;
        if (ruleResult.tier !== null) {
          tier = ruleResult.tier;
          confidence = ruleResult.confidence;
        } else {
          tier = config.overrides.ambiguousDefaultTier;
          confidence = 0.5;
          reasoning += ` | ambiguous -> default: ${tier}`;
        }
        if (hasStructuredOutput) {
          const tierRank = { SIMPLE: 0, MEDIUM: 1, COMPLEX: 2, REASONING: 3 };
          const minTier = config.overrides.structuredOutputMinTier;
          if (tierRank[tier] < tierRank[minTier]) {
            reasoning += ` | upgraded to ${minTier} (structured output)`;
            tier = minTier;
          }
        }
        reasoning += profileSuffix;
        const decision = selectModel(
          tier,
          confidence,
          method,
          reasoning,
          tierConfigs,
          modelPricing,
          estimatedTokens,
          maxOutputTokens2,
          routingProfile,
          agenticScoreValue
        );
        return { ...decision, tierConfigs, profile };
      }
    };
    registry = /* @__PURE__ */ new Map();
    registry.set("rules", new RulesStrategy());
  }
});

// src/router/config.ts
var DEFAULT_ROUTING_CONFIG;
var init_config2 = __esm({
  "src/router/config.ts"() {
    "use strict";
    DEFAULT_ROUTING_CONFIG = {
      version: "2.0",
      classifier: {
        llmModel: "deepseek-v4-flash",
        llmMaxTokens: 10,
        llmTemperature: 0,
        promptTruncationChars: 500,
        cacheTtlMs: 36e5
        // 1 hour
      },
      scoring: {
        tokenCountThresholds: { simple: 50, complex: 500 },
        // Multilingual keywords: EN + ZH + JA + RU + DE + ES + PT + KO + AR
        codeKeywords: [
          // English
          "function",
          "class",
          "import",
          "def",
          "SELECT",
          "async",
          "await",
          "const",
          "let",
          "var",
          "return",
          "```",
          // Chinese
          "\u51FD\u6570",
          "\u7C7B",
          "\u5BFC\u5165",
          "\u5B9A\u4E49",
          "\u67E5\u8BE2",
          "\u5F02\u6B65",
          "\u7B49\u5F85",
          "\u5E38\u91CF",
          "\u53D8\u91CF",
          "\u8FD4\u56DE",
          // Japanese
          "\u95A2\u6570",
          "\u30AF\u30E9\u30B9",
          "\u30A4\u30F3\u30DD\u30FC\u30C8",
          "\u975E\u540C\u671F",
          "\u5B9A\u6570",
          "\u5909\u6570",
          // Russian
          "\u0444\u0443\u043D\u043A\u0446\u0438\u044F",
          "\u043A\u043B\u0430\u0441\u0441",
          "\u0438\u043C\u043F\u043E\u0440\u0442",
          "\u043E\u043F\u0440\u0435\u0434\u0435\u043B",
          "\u0437\u0430\u043F\u0440\u043E\u0441",
          "\u0430\u0441\u0438\u043D\u0445\u0440\u043E\u043D\u043D\u044B\u0439",
          "\u043E\u0436\u0438\u0434\u0430\u0442\u044C",
          "\u043A\u043E\u043D\u0441\u0442\u0430\u043D\u0442\u0430",
          "\u043F\u0435\u0440\u0435\u043C\u0435\u043D\u043D\u0430\u044F",
          "\u0432\u0435\u0440\u043D\u0443\u0442\u044C",
          // German
          "funktion",
          "klasse",
          "importieren",
          "definieren",
          "abfrage",
          "asynchron",
          "erwarten",
          "konstante",
          "variable",
          "zur\xFCckgeben",
          // Spanish
          "funci\xF3n",
          "clase",
          "importar",
          "definir",
          "consulta",
          "as\xEDncrono",
          "esperar",
          "constante",
          "variable",
          "retornar",
          // Portuguese
          "fun\xE7\xE3o",
          "classe",
          "importar",
          "definir",
          "consulta",
          "ass\xEDncrono",
          "aguardar",
          "constante",
          "vari\xE1vel",
          "retornar",
          // Korean
          "\uD568\uC218",
          "\uD074\uB798\uC2A4",
          "\uAC00\uC838\uC624\uAE30",
          "\uC815\uC758",
          "\uCFFC\uB9AC",
          "\uBE44\uB3D9\uAE30",
          "\uB300\uAE30",
          "\uC0C1\uC218",
          "\uBCC0\uC218",
          "\uBC18\uD658",
          // Arabic
          "\u062F\u0627\u0644\u0629",
          "\u0641\u0626\u0629",
          "\u0627\u0633\u062A\u064A\u0631\u0627\u062F",
          "\u062A\u0639\u0631\u064A\u0641",
          "\u0627\u0633\u062A\u0639\u0644\u0627\u0645",
          "\u063A\u064A\u0631 \u0645\u062A\u0632\u0627\u0645\u0646",
          "\u0627\u0646\u062A\u0638\u0627\u0631",
          "\u062B\u0627\u0628\u062A",
          "\u0645\u062A\u063A\u064A\u0631",
          "\u0625\u0631\u062C\u0627\u0639"
        ],
        reasoningKeywords: [
          // English
          "prove",
          "theorem",
          "derive",
          "step by step",
          "chain of thought",
          "formally",
          "mathematical",
          "proof",
          "logically",
          // Chinese
          "\u8BC1\u660E",
          "\u5B9A\u7406",
          "\u63A8\u5BFC",
          "\u9010\u6B65",
          "\u601D\u7EF4\u94FE",
          "\u5F62\u5F0F\u5316",
          "\u6570\u5B66",
          "\u903B\u8F91",
          // Japanese
          "\u8A3C\u660E",
          "\u5B9A\u7406",
          "\u5C0E\u51FA",
          "\u30B9\u30C6\u30C3\u30D7\u30D0\u30A4\u30B9\u30C6\u30C3\u30D7",
          "\u8AD6\u7406\u7684",
          // Russian
          "\u0434\u043E\u043A\u0430\u0437\u0430\u0442\u044C",
          "\u0434\u043E\u043A\u0430\u0436\u0438",
          "\u0434\u043E\u043A\u0430\u0437\u0430\u0442\u0435\u043B\u044C\u0441\u0442\u0432",
          "\u0442\u0435\u043E\u0440\u0435\u043C\u0430",
          "\u0432\u044B\u0432\u0435\u0441\u0442\u0438",
          "\u0448\u0430\u0433 \u0437\u0430 \u0448\u0430\u0433\u043E\u043C",
          "\u043F\u043E\u0448\u0430\u0433\u043E\u0432\u043E",
          "\u043F\u043E\u044D\u0442\u0430\u043F\u043D\u043E",
          "\u0446\u0435\u043F\u043E\u0447\u043A\u0430 \u0440\u0430\u0441\u0441\u0443\u0436\u0434\u0435\u043D\u0438\u0439",
          "\u0440\u0430\u0441\u0441\u0443\u0436\u0434\u0435\u043D\u0438",
          "\u0444\u043E\u0440\u043C\u0430\u043B\u044C\u043D\u043E",
          "\u043C\u0430\u0442\u0435\u043C\u0430\u0442\u0438\u0447\u0435\u0441\u043A\u0438",
          "\u043B\u043E\u0433\u0438\u0447\u0435\u0441\u043A\u0438",
          // German
          "beweisen",
          "beweis",
          "theorem",
          "ableiten",
          "schritt f\xFCr schritt",
          "gedankenkette",
          "formal",
          "mathematisch",
          "logisch",
          // Spanish
          "demostrar",
          "teorema",
          "derivar",
          "paso a paso",
          "cadena de pensamiento",
          "formalmente",
          "matem\xE1tico",
          "prueba",
          "l\xF3gicamente",
          // Portuguese
          "provar",
          "teorema",
          "derivar",
          "passo a passo",
          "cadeia de pensamento",
          "formalmente",
          "matem\xE1tico",
          "prova",
          "logicamente",
          // Korean
          "\uC99D\uBA85",
          "\uC815\uB9AC",
          "\uB3C4\uCD9C",
          "\uB2E8\uACC4\uBCC4",
          "\uC0AC\uACE0\uC758 \uC5F0\uC1C4",
          "\uD615\uC2DD\uC801",
          "\uC218\uD559\uC801",
          "\uB17C\uB9AC\uC801",
          // Arabic
          "\u0625\u062B\u0628\u0627\u062A",
          "\u0646\u0638\u0631\u064A\u0629",
          "\u0627\u0634\u062A\u0642\u0627\u0642",
          "\u062E\u0637\u0648\u0629 \u0628\u062E\u0637\u0648\u0629",
          "\u0633\u0644\u0633\u0644\u0629 \u0627\u0644\u062A\u0641\u0643\u064A\u0631",
          "\u0631\u0633\u0645\u064A\u0627\u064B",
          "\u0631\u064A\u0627\u0636\u064A",
          "\u0628\u0631\u0647\u0627\u0646",
          "\u0645\u0646\u0637\u0642\u064A\u0627\u064B"
        ],
        simpleKeywords: [
          // English
          "what is",
          "define",
          "translate",
          "hello",
          "yes or no",
          "capital of",
          "how old",
          "who is",
          "when was",
          // Chinese
          "\u4EC0\u4E48\u662F",
          "\u5B9A\u4E49",
          "\u7FFB\u8BD1",
          "\u4F60\u597D",
          "\u662F\u5426",
          "\u9996\u90FD",
          "\u591A\u5927",
          "\u8C01\u662F",
          "\u4F55\u65F6",
          // Japanese
          "\u3068\u306F",
          "\u5B9A\u7FA9",
          "\u7FFB\u8A33",
          "\u3053\u3093\u306B\u3061\u306F",
          "\u306F\u3044\u304B\u3044\u3044\u3048",
          "\u9996\u90FD",
          "\u8AB0",
          // Russian
          "\u0447\u0442\u043E \u0442\u0430\u043A\u043E\u0435",
          "\u043E\u043F\u0440\u0435\u0434\u0435\u043B\u0435\u043D\u0438\u0435",
          "\u043F\u0435\u0440\u0435\u0432\u0435\u0441\u0442\u0438",
          "\u043F\u0435\u0440\u0435\u0432\u0435\u0434\u0438",
          "\u043F\u0440\u0438\u0432\u0435\u0442",
          "\u0434\u0430 \u0438\u043B\u0438 \u043D\u0435\u0442",
          "\u0441\u0442\u043E\u043B\u0438\u0446\u0430",
          "\u0441\u043A\u043E\u043B\u044C\u043A\u043E \u043B\u0435\u0442",
          "\u043A\u0442\u043E \u0442\u0430\u043A\u043E\u0439",
          "\u043A\u043E\u0433\u0434\u0430",
          "\u043E\u0431\u044A\u044F\u0441\u043D\u0438",
          // German
          "was ist",
          "definiere",
          "\xFCbersetze",
          "hallo",
          "ja oder nein",
          "hauptstadt",
          "wie alt",
          "wer ist",
          "wann",
          "erkl\xE4re",
          // Spanish
          "qu\xE9 es",
          "definir",
          "traducir",
          "hola",
          "s\xED o no",
          "capital de",
          "cu\xE1ntos a\xF1os",
          "qui\xE9n es",
          "cu\xE1ndo",
          // Portuguese
          "o que \xE9",
          "definir",
          "traduzir",
          "ol\xE1",
          "sim ou n\xE3o",
          "capital de",
          "quantos anos",
          "quem \xE9",
          "quando",
          // Korean
          "\uBB34\uC5C7",
          "\uC815\uC758",
          "\uBC88\uC5ED",
          "\uC548\uB155\uD558\uC138\uC694",
          "\uC608 \uB610\uB294 \uC544\uB2C8\uC624",
          "\uC218\uB3C4",
          "\uB204\uAD6C",
          "\uC5B8\uC81C",
          // Arabic
          "\u0645\u0627 \u0647\u0648",
          "\u062A\u0639\u0631\u064A\u0641",
          "\u062A\u0631\u062C\u0645",
          "\u0645\u0631\u062D\u0628\u0627",
          "\u0646\u0639\u0645 \u0623\u0648 \u0644\u0627",
          "\u0639\u0627\u0635\u0645\u0629",
          "\u0645\u0646 \u0647\u0648",
          "\u0645\u062A\u0649"
        ],
        technicalKeywords: [
          // English
          "algorithm",
          "optimize",
          "architecture",
          "distributed",
          "kubernetes",
          "microservice",
          "database",
          "infrastructure",
          // Chinese
          "\u7B97\u6CD5",
          "\u4F18\u5316",
          "\u67B6\u6784",
          "\u5206\u5E03\u5F0F",
          "\u5FAE\u670D\u52A1",
          "\u6570\u636E\u5E93",
          "\u57FA\u7840\u8BBE\u65BD",
          // Japanese
          "\u30A2\u30EB\u30B4\u30EA\u30BA\u30E0",
          "\u6700\u9069\u5316",
          "\u30A2\u30FC\u30AD\u30C6\u30AF\u30C1\u30E3",
          "\u5206\u6563",
          "\u30DE\u30A4\u30AF\u30ED\u30B5\u30FC\u30D3\u30B9",
          "\u30C7\u30FC\u30BF\u30D9\u30FC\u30B9",
          // Russian
          "\u0430\u043B\u0433\u043E\u0440\u0438\u0442\u043C",
          "\u043E\u043F\u0442\u0438\u043C\u0438\u0437\u0438\u0440\u043E\u0432\u0430\u0442\u044C",
          "\u043E\u043F\u0442\u0438\u043C\u0438\u0437\u0430\u0446\u0438",
          "\u043E\u043F\u0442\u0438\u043C\u0438\u0437\u0438\u0440\u0443\u0439",
          "\u0430\u0440\u0445\u0438\u0442\u0435\u043A\u0442\u0443\u0440\u0430",
          "\u0440\u0430\u0441\u043F\u0440\u0435\u0434\u0435\u043B\u0451\u043D\u043D\u044B\u0439",
          "\u043C\u0438\u043A\u0440\u043E\u0441\u0435\u0440\u0432\u0438\u0441",
          "\u0431\u0430\u0437\u0430 \u0434\u0430\u043D\u043D\u044B\u0445",
          "\u0438\u043D\u0444\u0440\u0430\u0441\u0442\u0440\u0443\u043A\u0442\u0443\u0440\u0430",
          // German
          "algorithmus",
          "optimieren",
          "architektur",
          "verteilt",
          "kubernetes",
          "mikroservice",
          "datenbank",
          "infrastruktur",
          // Spanish
          "algoritmo",
          "optimizar",
          "arquitectura",
          "distribuido",
          "microservicio",
          "base de datos",
          "infraestructura",
          // Portuguese
          "algoritmo",
          "otimizar",
          "arquitetura",
          "distribu\xEDdo",
          "microsservi\xE7o",
          "banco de dados",
          "infraestrutura",
          // Korean
          "\uC54C\uACE0\uB9AC\uC998",
          "\uCD5C\uC801\uD654",
          "\uC544\uD0A4\uD14D\uCC98",
          "\uBD84\uC0B0",
          "\uB9C8\uC774\uD06C\uB85C\uC11C\uBE44\uC2A4",
          "\uB370\uC774\uD130\uBCA0\uC774\uC2A4",
          "\uC778\uD504\uB77C",
          // Arabic
          "\u062E\u0648\u0627\u0631\u0632\u0645\u064A\u0629",
          "\u062A\u062D\u0633\u064A\u0646",
          "\u0628\u0646\u064A\u0629",
          "\u0645\u0648\u0632\u0639",
          "\u062E\u062F\u0645\u0629 \u0645\u0635\u063A\u0631\u0629",
          "\u0642\u0627\u0639\u062F\u0629 \u0628\u064A\u0627\u0646\u0627\u062A",
          "\u0628\u0646\u064A\u0629 \u062A\u062D\u062A\u064A\u0629"
        ],
        creativeKeywords: [
          // English
          "story",
          "poem",
          "compose",
          "brainstorm",
          "creative",
          "imagine",
          "write a",
          // Chinese
          "\u6545\u4E8B",
          "\u8BD7",
          "\u521B\u4F5C",
          "\u5934\u8111\u98CE\u66B4",
          "\u521B\u610F",
          "\u60F3\u8C61",
          "\u5199\u4E00\u4E2A",
          // Japanese
          "\u7269\u8A9E",
          "\u8A69",
          "\u4F5C\u66F2",
          "\u30D6\u30EC\u30A4\u30F3\u30B9\u30C8\u30FC\u30E0",
          "\u5275\u9020\u7684",
          "\u60F3\u50CF",
          // Russian
          "\u0438\u0441\u0442\u043E\u0440\u0438\u044F",
          "\u0440\u0430\u0441\u0441\u043A\u0430\u0437",
          "\u0441\u0442\u0438\u0445\u043E\u0442\u0432\u043E\u0440\u0435\u043D\u0438\u0435",
          "\u0441\u043E\u0447\u0438\u043D\u0438\u0442\u044C",
          "\u0441\u043E\u0447\u0438\u043D\u0438",
          "\u043C\u043E\u0437\u0433\u043E\u0432\u043E\u0439 \u0448\u0442\u0443\u0440\u043C",
          "\u0442\u0432\u043E\u0440\u0447\u0435\u0441\u043A\u0438\u0439",
          "\u043F\u0440\u0435\u0434\u0441\u0442\u0430\u0432\u0438\u0442\u044C",
          "\u043F\u0440\u0438\u0434\u0443\u043C\u0430\u0439",
          "\u043D\u0430\u043F\u0438\u0448\u0438",
          // German
          "geschichte",
          "gedicht",
          "komponieren",
          "brainstorming",
          "kreativ",
          "vorstellen",
          "schreibe",
          "erz\xE4hlung",
          // Spanish
          "historia",
          "poema",
          "componer",
          "lluvia de ideas",
          "creativo",
          "imaginar",
          "escribe",
          // Portuguese
          "hist\xF3ria",
          "poema",
          "compor",
          "criativo",
          "imaginar",
          "escreva",
          // Korean
          "\uC774\uC57C\uAE30",
          "\uC2DC",
          "\uC791\uACE1",
          "\uBE0C\uB808\uC778\uC2A4\uD1A0\uBC0D",
          "\uCC3D\uC758\uC801",
          "\uC0C1\uC0C1",
          "\uC791\uC131",
          // Arabic
          "\u0642\u0635\u0629",
          "\u0642\u0635\u064A\u062F\u0629",
          "\u062A\u0623\u0644\u064A\u0641",
          "\u0639\u0635\u0641 \u0630\u0647\u0646\u064A",
          "\u0625\u0628\u062F\u0627\u0639\u064A",
          "\u062A\u062E\u064A\u0644",
          "\u0627\u0643\u062A\u0628"
        ],
        // New dimension keyword lists (multilingual)
        imperativeVerbs: [
          // English
          "build",
          "create",
          "implement",
          "design",
          "develop",
          "construct",
          "generate",
          "deploy",
          "configure",
          "set up",
          // Chinese
          "\u6784\u5EFA",
          "\u521B\u5EFA",
          "\u5B9E\u73B0",
          "\u8BBE\u8BA1",
          "\u5F00\u53D1",
          "\u751F\u6210",
          "\u90E8\u7F72",
          "\u914D\u7F6E",
          "\u8BBE\u7F6E",
          // Japanese
          "\u69CB\u7BC9",
          "\u4F5C\u6210",
          "\u5B9F\u88C5",
          "\u8A2D\u8A08",
          "\u958B\u767A",
          "\u751F\u6210",
          "\u30C7\u30D7\u30ED\u30A4",
          "\u8A2D\u5B9A",
          // Russian
          "\u043F\u043E\u0441\u0442\u0440\u043E\u0438\u0442\u044C",
          "\u043F\u043E\u0441\u0442\u0440\u043E\u0439",
          "\u0441\u043E\u0437\u0434\u0430\u0442\u044C",
          "\u0441\u043E\u0437\u0434\u0430\u0439",
          "\u0440\u0435\u0430\u043B\u0438\u0437\u043E\u0432\u0430\u0442\u044C",
          "\u0440\u0435\u0430\u043B\u0438\u0437\u0443\u0439",
          "\u0441\u043F\u0440\u043E\u0435\u043A\u0442\u0438\u0440\u043E\u0432\u0430\u0442\u044C",
          "\u0440\u0430\u0437\u0440\u0430\u0431\u043E\u0442\u0430\u0442\u044C",
          "\u0440\u0430\u0437\u0440\u0430\u0431\u043E\u0442\u0430\u0439",
          "\u0441\u043A\u043E\u043D\u0441\u0442\u0440\u0443\u0438\u0440\u043E\u0432\u0430\u0442\u044C",
          "\u0441\u0433\u0435\u043D\u0435\u0440\u0438\u0440\u043E\u0432\u0430\u0442\u044C",
          "\u0441\u0433\u0435\u043D\u0435\u0440\u0438\u0440\u0443\u0439",
          "\u0440\u0430\u0437\u0432\u0435\u0440\u043D\u0443\u0442\u044C",
          "\u0440\u0430\u0437\u0432\u0435\u0440\u043D\u0438",
          "\u043D\u0430\u0441\u0442\u0440\u043E\u0438\u0442\u044C",
          "\u043D\u0430\u0441\u0442\u0440\u043E\u0439",
          // German
          "erstellen",
          "bauen",
          "implementieren",
          "entwerfen",
          "entwickeln",
          "konstruieren",
          "generieren",
          "bereitstellen",
          "konfigurieren",
          "einrichten",
          // Spanish
          "construir",
          "crear",
          "implementar",
          "dise\xF1ar",
          "desarrollar",
          "generar",
          "desplegar",
          "configurar",
          // Portuguese
          "construir",
          "criar",
          "implementar",
          "projetar",
          "desenvolver",
          "gerar",
          "implantar",
          "configurar",
          // Korean
          "\uAD6C\uCD95",
          "\uC0DD\uC131",
          "\uAD6C\uD604",
          "\uC124\uACC4",
          "\uAC1C\uBC1C",
          "\uBC30\uD3EC",
          "\uC124\uC815",
          // Arabic
          "\u0628\u0646\u0627\u0621",
          "\u0625\u0646\u0634\u0627\u0621",
          "\u062A\u0646\u0641\u064A\u0630",
          "\u062A\u0635\u0645\u064A\u0645",
          "\u062A\u0637\u0648\u064A\u0631",
          "\u062A\u0648\u0644\u064A\u062F",
          "\u0646\u0634\u0631",
          "\u0625\u0639\u062F\u0627\u062F"
        ],
        constraintIndicators: [
          // English
          "under",
          "at most",
          "at least",
          "within",
          "no more than",
          "o(",
          "maximum",
          "minimum",
          "limit",
          "budget",
          // Chinese
          "\u4E0D\u8D85\u8FC7",
          "\u81F3\u5C11",
          "\u6700\u591A",
          "\u5728\u5185",
          "\u6700\u5927",
          "\u6700\u5C0F",
          "\u9650\u5236",
          "\u9884\u7B97",
          // Japanese
          "\u4EE5\u4E0B",
          "\u6700\u5927",
          "\u6700\u5C0F",
          "\u5236\u9650",
          "\u4E88\u7B97",
          // Russian
          "\u043D\u0435 \u0431\u043E\u043B\u0435\u0435",
          "\u043D\u0435 \u043C\u0435\u043D\u0435\u0435",
          "\u043A\u0430\u043A \u043C\u0438\u043D\u0438\u043C\u0443\u043C",
          "\u0432 \u043F\u0440\u0435\u0434\u0435\u043B\u0430\u0445",
          "\u043C\u0430\u043A\u0441\u0438\u043C\u0443\u043C",
          "\u043C\u0438\u043D\u0438\u043C\u0443\u043C",
          "\u043E\u0433\u0440\u0430\u043D\u0438\u0447\u0435\u043D\u0438\u0435",
          "\u0431\u044E\u0434\u0436\u0435\u0442",
          // German
          "h\xF6chstens",
          "mindestens",
          "innerhalb",
          "nicht mehr als",
          "maximal",
          "minimal",
          "grenze",
          "budget",
          // Spanish
          "como m\xE1ximo",
          "al menos",
          "dentro de",
          "no m\xE1s de",
          "m\xE1ximo",
          "m\xEDnimo",
          "l\xEDmite",
          "presupuesto",
          // Portuguese
          "no m\xE1ximo",
          "pelo menos",
          "dentro de",
          "n\xE3o mais que",
          "m\xE1ximo",
          "m\xEDnimo",
          "limite",
          "or\xE7amento",
          // Korean
          "\uC774\uD558",
          "\uC774\uC0C1",
          "\uCD5C\uB300",
          "\uCD5C\uC18C",
          "\uC81C\uD55C",
          "\uC608\uC0B0",
          // Arabic
          "\u0639\u0644\u0649 \u0627\u0644\u0623\u0643\u062B\u0631",
          "\u0639\u0644\u0649 \u0627\u0644\u0623\u0642\u0644",
          "\u0636\u0645\u0646",
          "\u0644\u0627 \u064A\u0632\u064A\u062F \u0639\u0646",
          "\u0623\u0642\u0635\u0649",
          "\u0623\u062F\u0646\u0649",
          "\u062D\u062F",
          "\u0645\u064A\u0632\u0627\u0646\u064A\u0629"
        ],
        outputFormatKeywords: [
          // English
          "json",
          "yaml",
          "xml",
          "table",
          "csv",
          "markdown",
          "schema",
          "format as",
          "structured",
          // Chinese
          "\u8868\u683C",
          "\u683C\u5F0F\u5316\u4E3A",
          "\u7ED3\u6784\u5316",
          // Japanese
          "\u30C6\u30FC\u30D6\u30EB",
          "\u30D5\u30A9\u30FC\u30DE\u30C3\u30C8",
          "\u69CB\u9020\u5316",
          // Russian
          "\u0442\u0430\u0431\u043B\u0438\u0446\u0430",
          "\u0444\u043E\u0440\u043C\u0430\u0442\u0438\u0440\u043E\u0432\u0430\u0442\u044C \u043A\u0430\u043A",
          "\u0441\u0442\u0440\u0443\u043A\u0442\u0443\u0440\u0438\u0440\u043E\u0432\u0430\u043D\u043D\u044B\u0439",
          // German
          "tabelle",
          "formatieren als",
          "strukturiert",
          // Spanish
          "tabla",
          "formatear como",
          "estructurado",
          // Portuguese
          "tabela",
          "formatar como",
          "estruturado",
          // Korean
          "\uD14C\uC774\uBE14",
          "\uD615\uC2DD",
          "\uAD6C\uC870\uD654",
          // Arabic
          "\u062C\u062F\u0648\u0644",
          "\u062A\u0646\u0633\u064A\u0642",
          "\u0645\u0646\u0638\u0645"
        ],
        referenceKeywords: [
          // English
          "above",
          "below",
          "previous",
          "following",
          "the docs",
          "the api",
          "the code",
          "earlier",
          "attached",
          // Chinese
          "\u4E0A\u9762",
          "\u4E0B\u9762",
          "\u4E4B\u524D",
          "\u63A5\u4E0B\u6765",
          "\u6587\u6863",
          "\u4EE3\u7801",
          "\u9644\u4EF6",
          // Japanese
          "\u4E0A\u8A18",
          "\u4E0B\u8A18",
          "\u524D\u306E",
          "\u6B21\u306E",
          "\u30C9\u30AD\u30E5\u30E1\u30F3\u30C8",
          "\u30B3\u30FC\u30C9",
          // Russian
          "\u0432\u044B\u0448\u0435",
          "\u043D\u0438\u0436\u0435",
          "\u043F\u0440\u0435\u0434\u044B\u0434\u0443\u0449\u0438\u0439",
          "\u0441\u043B\u0435\u0434\u0443\u044E\u0449\u0438\u0439",
          "\u0434\u043E\u043A\u0443\u043C\u0435\u043D\u0442\u0430\u0446\u0438\u044F",
          "\u043A\u043E\u0434",
          "\u0440\u0430\u043D\u0435\u0435",
          "\u0432\u043B\u043E\u0436\u0435\u043D\u0438\u0435",
          // German
          "oben",
          "unten",
          "vorherige",
          "folgende",
          "dokumentation",
          "der code",
          "fr\xFCher",
          "anhang",
          // Spanish
          "arriba",
          "abajo",
          "anterior",
          "siguiente",
          "documentaci\xF3n",
          "el c\xF3digo",
          "adjunto",
          // Portuguese
          "acima",
          "abaixo",
          "anterior",
          "seguinte",
          "documenta\xE7\xE3o",
          "o c\xF3digo",
          "anexo",
          // Korean
          "\uC704",
          "\uC544\uB798",
          "\uC774\uC804",
          "\uB2E4\uC74C",
          "\uBB38\uC11C",
          "\uCF54\uB4DC",
          "\uCCA8\uBD80",
          // Arabic
          "\u0623\u0639\u0644\u0627\u0647",
          "\u0623\u062F\u0646\u0627\u0647",
          "\u0627\u0644\u0633\u0627\u0628\u0642",
          "\u0627\u0644\u062A\u0627\u0644\u064A",
          "\u0627\u0644\u0648\u062B\u0627\u0626\u0642",
          "\u0627\u0644\u0643\u0648\u062F",
          "\u0645\u0631\u0641\u0642"
        ],
        negationKeywords: [
          // English
          "don't",
          "do not",
          "avoid",
          "never",
          "without",
          "except",
          "exclude",
          "no longer",
          // Chinese
          "\u4E0D\u8981",
          "\u907F\u514D",
          "\u4ECE\u4E0D",
          "\u6CA1\u6709",
          "\u9664\u4E86",
          "\u6392\u9664",
          // Japanese
          "\u3057\u306A\u3044\u3067",
          "\u907F\u3051\u308B",
          "\u6C7A\u3057\u3066",
          "\u306A\u3057\u3067",
          "\u9664\u304F",
          // Russian
          "\u043D\u0435 \u0434\u0435\u043B\u0430\u0439",
          "\u043D\u0435 \u043D\u0430\u0434\u043E",
          "\u043D\u0435\u043B\u044C\u0437\u044F",
          "\u0438\u0437\u0431\u0435\u0433\u0430\u0442\u044C",
          "\u043D\u0438\u043A\u043E\u0433\u0434\u0430",
          "\u0431\u0435\u0437",
          "\u043A\u0440\u043E\u043C\u0435",
          "\u0438\u0441\u043A\u043B\u044E\u0447\u0438\u0442\u044C",
          "\u0431\u043E\u043B\u044C\u0448\u0435 \u043D\u0435",
          // German
          "nicht",
          "vermeide",
          "niemals",
          "ohne",
          "au\xDFer",
          "ausschlie\xDFen",
          "nicht mehr",
          // Spanish
          "no hagas",
          "evitar",
          "nunca",
          "sin",
          "excepto",
          "excluir",
          // Portuguese
          "n\xE3o fa\xE7a",
          "evitar",
          "nunca",
          "sem",
          "exceto",
          "excluir",
          // Korean
          "\uD558\uC9C0 \uB9C8",
          "\uD53C\uD558\uB2E4",
          "\uC808\uB300",
          "\uC5C6\uC774",
          "\uC81C\uC678",
          // Arabic
          "\u0644\u0627 \u062A\u0641\u0639\u0644",
          "\u062A\u062C\u0646\u0628",
          "\u0623\u0628\u062F\u0627\u064B",
          "\u0628\u062F\u0648\u0646",
          "\u0628\u0627\u0633\u062A\u062B\u0646\u0627\u0621",
          "\u0627\u0633\u062A\u0628\u0639\u0627\u062F"
        ],
        domainSpecificKeywords: [
          // English
          "quantum",
          "fpga",
          "vlsi",
          "risc-v",
          "asic",
          "photonics",
          "genomics",
          "proteomics",
          "topological",
          "homomorphic",
          "zero-knowledge",
          "lattice-based",
          // Chinese
          "\u91CF\u5B50",
          "\u5149\u5B50\u5B66",
          "\u57FA\u56E0\u7EC4\u5B66",
          "\u86CB\u767D\u8D28\u7EC4\u5B66",
          "\u62D3\u6251",
          "\u540C\u6001",
          "\u96F6\u77E5\u8BC6",
          "\u683C\u5BC6\u7801",
          // Japanese
          "\u91CF\u5B50",
          "\u30D5\u30A9\u30C8\u30CB\u30AF\u30B9",
          "\u30B2\u30CE\u30DF\u30AF\u30B9",
          "\u30C8\u30DD\u30ED\u30B8\u30AB\u30EB",
          // Russian
          "\u043A\u0432\u0430\u043D\u0442\u043E\u0432\u044B\u0439",
          "\u0444\u043E\u0442\u043E\u043D\u0438\u043A\u0430",
          "\u0433\u0435\u043D\u043E\u043C\u0438\u043A\u0430",
          "\u043F\u0440\u043E\u0442\u0435\u043E\u043C\u0438\u043A\u0430",
          "\u0442\u043E\u043F\u043E\u043B\u043E\u0433\u0438\u0447\u0435\u0441\u043A\u0438\u0439",
          "\u0433\u043E\u043C\u043E\u043C\u043E\u0440\u0444\u043D\u044B\u0439",
          "\u0441 \u043D\u0443\u043B\u0435\u0432\u044B\u043C \u0440\u0430\u0437\u0433\u043B\u0430\u0448\u0435\u043D\u0438\u0435\u043C",
          "\u043D\u0430 \u043E\u0441\u043D\u043E\u0432\u0435 \u0440\u0435\u0448\u0451\u0442\u043E\u043A",
          // German
          "quanten",
          "photonik",
          "genomik",
          "proteomik",
          "topologisch",
          "homomorph",
          "zero-knowledge",
          "gitterbasiert",
          // Spanish
          "cu\xE1ntico",
          "fot\xF3nica",
          "gen\xF3mica",
          "prote\xF3mica",
          "topol\xF3gico",
          "homom\xF3rfico",
          // Portuguese
          "qu\xE2ntico",
          "fot\xF4nica",
          "gen\xF4mica",
          "prote\xF4mica",
          "topol\xF3gico",
          "homom\xF3rfico",
          // Korean
          "\uC591\uC790",
          "\uD3EC\uD1A0\uB2C9\uC2A4",
          "\uC720\uC804\uCCB4\uD559",
          "\uC704\uC0C1",
          "\uB3D9\uD615",
          // Arabic
          "\u0643\u0645\u064A",
          "\u0636\u0648\u0626\u064A\u0627\u062A",
          "\u062C\u064A\u0646\u0648\u0645\u064A\u0627\u062A",
          "\u0637\u0648\u0628\u0648\u0644\u0648\u062C\u064A",
          "\u062A\u0645\u0627\u062B\u0644\u064A"
        ],
        // Agentic task keywords - file ops, execution, multi-step, iterative work
        // Pruned: removed overly common words like "then", "first", "run", "test", "build"
        agenticTaskKeywords: [
          // English - File operations (clearly agentic)
          "read file",
          "read the file",
          "look at",
          "check the",
          "open the",
          "edit",
          "modify",
          "update the",
          "change the",
          "write to",
          "create file",
          // English - Execution (specific commands only)
          "execute",
          "deploy",
          "install",
          "npm",
          "pip",
          "compile",
          // English - Multi-step patterns (specific only)
          "after that",
          "and also",
          "once done",
          "step 1",
          "step 2",
          // English - Iterative work
          "fix",
          "debug",
          "until it works",
          "keep trying",
          "iterate",
          "make sure",
          "verify",
          "confirm",
          // Chinese (keep specific ones)
          "\u8BFB\u53D6\u6587\u4EF6",
          "\u67E5\u770B",
          "\u6253\u5F00",
          "\u7F16\u8F91",
          "\u4FEE\u6539",
          "\u66F4\u65B0",
          "\u521B\u5EFA",
          "\u6267\u884C",
          "\u90E8\u7F72",
          "\u5B89\u88C5",
          "\u7B2C\u4E00\u6B65",
          "\u7B2C\u4E8C\u6B65",
          "\u4FEE\u590D",
          "\u8C03\u8BD5",
          "\u76F4\u5230",
          "\u786E\u8BA4",
          "\u9A8C\u8BC1",
          // Spanish
          "leer archivo",
          "editar",
          "modificar",
          "actualizar",
          "ejecutar",
          "desplegar",
          "instalar",
          "paso 1",
          "paso 2",
          "arreglar",
          "depurar",
          "verificar",
          // Portuguese
          "ler arquivo",
          "editar",
          "modificar",
          "atualizar",
          "executar",
          "implantar",
          "instalar",
          "passo 1",
          "passo 2",
          "corrigir",
          "depurar",
          "verificar",
          // Korean
          "\uD30C\uC77C \uC77D\uAE30",
          "\uD3B8\uC9D1",
          "\uC218\uC815",
          "\uC5C5\uB370\uC774\uD2B8",
          "\uC2E4\uD589",
          "\uBC30\uD3EC",
          "\uC124\uCE58",
          "\uB2E8\uACC4 1",
          "\uB2E8\uACC4 2",
          "\uB514\uBC84\uADF8",
          "\uD655\uC778",
          // Arabic
          "\u0642\u0631\u0627\u0621\u0629 \u0645\u0644\u0641",
          "\u062A\u062D\u0631\u064A\u0631",
          "\u062A\u0639\u062F\u064A\u0644",
          "\u062A\u062D\u062F\u064A\u062B",
          "\u062A\u0646\u0641\u064A\u0630",
          "\u0646\u0634\u0631",
          "\u062A\u062B\u0628\u064A\u062A",
          "\u0627\u0644\u062E\u0637\u0648\u0629 1",
          "\u0627\u0644\u062E\u0637\u0648\u0629 2",
          "\u0625\u0635\u0644\u0627\u062D",
          "\u062A\u0635\u062D\u064A\u062D",
          "\u062A\u062D\u0642\u0642"
        ],
        // Dimension weights (sum to 1.0)
        dimensionWeights: {
          tokenCount: 0.08,
          codePresence: 0.15,
          reasoningMarkers: 0.18,
          technicalTerms: 0.1,
          creativeMarkers: 0.05,
          simpleIndicators: 0.02,
          // Reduced from 0.12 to make room for agenticTask
          multiStepPatterns: 0.12,
          questionComplexity: 0.05,
          imperativeVerbs: 0.03,
          constraintCount: 0.04,
          outputFormat: 0.03,
          referenceComplexity: 0.02,
          negationComplexity: 0.01,
          domainSpecificity: 0.02,
          agenticTask: 0.04
          // Reduced - agentic signals influence tier selection, not dominate it
        },
        // Tier boundaries on weighted score axis
        tierBoundaries: {
          simpleMedium: 0,
          mediumComplex: 0.3,
          // Raised from 0.18 - prevent simple tasks from reaching expensive COMPLEX tier
          complexReasoning: 0.5
          // Raised from 0.4 - reserve for true reasoning tasks
        },
        // Sigmoid steepness for confidence calibration
        confidenceSteepness: 12,
        // Below this confidence → ambiguous (null tier)
        confidenceThreshold: 0.7
      },
      // Auto tier configs - route only between the supported DeepSeek models.
      tiers: {
        SIMPLE: { primary: "deepseek-v4-flash", fallback: ["deepseek-v4-pro"] },
        MEDIUM: { primary: "deepseek-v4-flash", fallback: ["deepseek-v4-pro"] },
        COMPLEX: { primary: "deepseek-v4-pro", fallback: [] },
        REASONING: { primary: "deepseek-v4-pro", fallback: [] }
      },
      ecoTiers: null,
      premiumTiers: null,
      // Tool and agentic requests use the higher-capability DeepSeek model.
      agenticTiers: {
        SIMPLE: { primary: "deepseek-v4-pro", fallback: [] },
        MEDIUM: { primary: "deepseek-v4-pro", fallback: [] },
        COMPLEX: { primary: "deepseek-v4-pro", fallback: [] },
        REASONING: { primary: "deepseek-v4-pro", fallback: [] }
      },
      promotions: [],
      overrides: {
        maxTokensForceComplex: 1e5,
        structuredOutputMinTier: "MEDIUM",
        ambiguousDefaultTier: "MEDIUM"
        // agenticMode left undefined → auto-detect via tools/agenticScore.
        // Set to `true` to force agentic tiers; `false` to disable them entirely.
      }
    };
  }
});

// src/router/index.ts
function route(prompt, systemPrompt, maxOutputTokens2, options) {
  const strategy = getStrategy("rules");
  return strategy.route(prompt, systemPrompt, maxOutputTokens2, options);
}
var init_router = __esm({
  "src/router/index.ts"() {
    "use strict";
    init_strategy();
    init_strategy();
    init_selector();
    init_config2();
  }
});

// src/direct-proxy.ts
import http from "http";
function readRequestBody(req) {
  return new Promise((resolve2, reject) => {
    let body = "";
    req.setEncoding("utf8");
    req.on("data", (chunk) => {
      body += chunk;
    });
    req.on("end", () => resolve2(body));
    req.on("error", reject);
  });
}
function writeJson(res, status, body) {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
}
function writeJsonWithHeaders(res, status, headers, body) {
  res.writeHead(status, { "content-type": "application/json", ...headers });
  res.end(JSON.stringify(body));
}
function hasHeader(headers, name) {
  const normalized = name.toLowerCase();
  return Object.keys(headers).some((key) => key.toLowerCase() === normalized);
}
function deleteHeader(headers, name) {
  const normalized = name.toLowerCase();
  for (const key of Object.keys(headers)) {
    if (key.toLowerCase() === normalized) delete headers[key];
  }
}
function buildUpstreamHeaders(req, cfg) {
  const headers = {};
  for (const [key, value] of Object.entries(req.headers)) {
    if (HOP_BY_HOP_HEADERS.has(key.toLowerCase())) continue;
    if (typeof value === "string") headers[key] = value;
    else if (Array.isArray(value)) headers[key] = value.join(", ");
  }
  for (const [key, value] of Object.entries(cfg.headers)) {
    deleteHeader(headers, key);
    headers[key] = value;
  }
  if (!hasHeader(headers, "authorization") && cfg.apiKey) {
    headers.authorization = `Bearer ${cfg.apiKey}`;
  }
  if (!hasHeader(headers, "content-type")) {
    headers["content-type"] = "application/json";
  }
  return headers;
}
function copyResponseHeaders(upstream, headers) {
  upstream.headers.forEach((value, key) => {
    const normalized = key.toLowerCase();
    if (RESPONSE_SKIP_HEADERS.has(normalized) || normalized.startsWith("x-deepseek-router-")) {
      return;
    }
    headers[key] = value;
  });
}
async function discardResponseBody(response) {
  try {
    await response.body?.cancel();
  } catch {
  }
}
async function streamResponseBody(upstream, res) {
  if (!upstream.body) {
    res.end();
    return;
  }
  const reader = upstream.body.getReader();
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      res.write(Buffer.from(value));
    }
    res.end();
  } catch (error) {
    res.destroy(error instanceof Error ? error : new Error(String(error)));
  }
}
function buildPricing() {
  return new Map(
    DEEPSEEK_MODELS.filter((model) => model.id !== "auto").map((model) => [
      model.id,
      getModelPricing(model.id)
    ])
  );
}
function mergeRoutingConfig(overrides) {
  if (!overrides) return DEFAULT_ROUTING_CONFIG;
  return {
    ...DEFAULT_ROUTING_CONFIG,
    ...overrides,
    classifier: { ...DEFAULT_ROUTING_CONFIG.classifier, ...overrides.classifier },
    scoring: { ...DEFAULT_ROUTING_CONFIG.scoring, ...overrides.scoring },
    overrides: { ...DEFAULT_ROUTING_CONFIG.overrides, ...overrides.overrides }
  };
}
function textFromContent(content) {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return content.map((part) => {
    if (typeof part === "string") return part;
    if (part && typeof part === "object" && "text" in part) {
      const text = part.text;
      return typeof text === "string" ? text : "";
    }
    return "";
  }).filter(Boolean).join("\n");
}
function extractPrompt(messages) {
  if (!Array.isArray(messages)) return { prompt: "" };
  const promptParts = [];
  const systemParts = [];
  for (const message of messages) {
    if (!message || typeof message !== "object") continue;
    const role = "role" in message ? message.role : void 0;
    const content = "content" in message ? message.content : void 0;
    const text = textFromContent(content);
    if (!text) continue;
    if (role === "system") systemParts.push(text);
    else promptParts.push(text);
  }
  return {
    prompt: promptParts.join("\n"),
    systemPrompt: systemParts.length > 0 ? systemParts.join("\n") : void 0
  };
}
function hasTools(body) {
  return Array.isArray(body.tools) && body.tools.length > 0;
}
function maxOutputTokens(body) {
  const value = body.max_completion_tokens ?? body.max_tokens;
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : 4096;
}
function getSessionId(req) {
  const value = req.headers["x-session-id"];
  if (typeof value === "string") return value;
  return Array.isArray(value) ? value[0] : void 0;
}
function chooseModel(requestedModel, body, cfg, pins, sessionId) {
  if (requestedModel !== "auto") return { model: requestedModel, routed: false };
  if (cfg.sessionPinning && pins.get(sessionId) === "deepseek-v4-pro") {
    return { model: "deepseek-v4-pro", routed: true };
  }
  if (hasTools(body)) {
    return { model: "deepseek-v4-pro", routed: true };
  }
  const { prompt, systemPrompt } = extractPrompt(body.messages);
  const decision = route(prompt, systemPrompt, maxOutputTokens(body), {
    config: mergeRoutingConfig(cfg.routing),
    modelPricing: buildPricing(),
    hasTools: false
  });
  return {
    model: decision.model === "deepseek-v4-pro" ? "deepseek-v4-pro" : "deepseek-v4-flash",
    routed: true
  };
}
async function fetchUpstream(cfg, headers, body, model) {
  const upstreamBody = { ...body, model };
  try {
    const response = await fetch(`${cfg.baseUrl}/v1/chat/completions`, {
      method: "POST",
      headers,
      body: JSON.stringify(upstreamBody)
    });
    if (RETRYABLE_STATUS.has(response.status)) {
      return { ok: false, response };
    }
    return { ok: true, response };
  } catch (error) {
    return { ok: false, error };
  }
}
async function proxyChatCompletion(req, res, cfg, options, pins) {
  const rawBody = await readRequestBody(req);
  let body;
  try {
    body = rawBody ? JSON.parse(rawBody) : {};
  } catch {
    writeJson(res, 400, { error: "Invalid JSON body" });
    return;
  }
  const requested = body.model ?? cfg.defaultModel;
  const validation = validateModelId(requested);
  if (!validation.ok) {
    writeJson(res, 400, { error: validation.message });
    return;
  }
  const sessionId = getSessionId(req);
  const selected = chooseModel(validation.model, body, cfg, pins, sessionId);
  if (cfg.sessionPinning && selected.model === "deepseek-v4-pro") {
    pins.pinPro(sessionId);
  }
  const upstreamHeaders = buildUpstreamHeaders(req, cfg);
  let actualModel = selected.model;
  let fallback = false;
  let attempt = await fetchUpstream(cfg, upstreamHeaders, body, selected.model);
  if (!attempt.ok && selected.model === "deepseek-v4-flash") {
    if ("response" in attempt) {
      await discardResponseBody(attempt.response);
    }
    fallback = true;
    actualModel = "deepseek-v4-pro";
    attempt = await fetchUpstream(cfg, upstreamHeaders, body, "deepseek-v4-pro");
    if (cfg.sessionPinning && validation.model === "auto") {
      pins.pinPro(sessionId);
    }
  }
  options.onRouted?.({
    requestedModel: validation.model,
    model: actualModel,
    routed: selected.routed,
    fallback,
    sessionId
  });
  const routerHeaders = {
    "x-deepseek-router-model": actualModel,
    "x-deepseek-router-routed": String(selected.routed),
    "x-deepseek-router-fallback": String(fallback)
  };
  if (!attempt.ok && "error" in attempt) {
    writeJsonWithHeaders(res, 502, routerHeaders, {
      error: attempt.error instanceof Error ? attempt.error.message : "DeepSeek upstream request failed"
    });
    return;
  }
  const responseHeaders = {};
  copyResponseHeaders(attempt.response, responseHeaders);
  Object.assign(responseHeaders, routerHeaders);
  res.writeHead(attempt.response.status, responseHeaders);
  await streamResponseBody(attempt.response, res);
}
function modelsResponse() {
  return {
    object: "list",
    data: DEEPSEEK_MODELS.map((model) => ({
      id: model.id,
      object: "model",
      created: 0,
      owned_by: "deepseek-router"
    }))
  };
}
function listen(server, port) {
  return new Promise((resolve2, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", () => {
      server.off("error", reject);
      const address = server.address();
      if (!address || typeof address === "string") {
        reject(new Error("Direct proxy did not bind to a TCP port"));
        return;
      }
      resolve2(address.port);
    });
  });
}
async function startDirectProxy(options = {}) {
  const cfg = resolveDeepSeekConfig(options);
  const pins = new SessionPinStore();
  const server = http.createServer((req, res) => {
    void (async () => {
      if (req.method === "GET" && req.url === "/health") {
        writeJson(res, 200, {
          status: "ok",
          provider: "deepseek-router",
          baseUrl: cfg.baseUrl
        });
        return;
      }
      if (req.method === "GET" && req.url === "/v1/models") {
        writeJson(res, 200, modelsResponse());
        return;
      }
      if (req.method === "POST" && req.url === "/v1/chat/completions") {
        await proxyChatCompletion(req, res, cfg, options, pins);
        return;
      }
      writeJson(res, 404, { error: "Not found" });
    })().catch((error) => {
      options.onError?.(error);
      if (!res.headersSent) {
        writeJson(res, 500, { error: error instanceof Error ? error.message : "Internal error" });
      } else {
        res.destroy(error instanceof Error ? error : new Error(String(error)));
      }
    });
  });
  server.on("error", (error) => {
    options.onError?.(error);
  });
  const port = await listen(server, cfg.port);
  const handle = {
    port,
    baseUrl: `http://127.0.0.1:${port}`,
    close: () => new Promise((resolve2, reject) => {
      server.close((error) => {
        if (error) reject(error);
        else resolve2();
      });
    })
  };
  options.onReady?.(handle);
  return handle;
}
var RETRYABLE_STATUS, HOP_BY_HOP_HEADERS, RESPONSE_SKIP_HEADERS, SessionPinStore;
var init_direct_proxy = __esm({
  "src/direct-proxy.ts"() {
    "use strict";
    init_config();
    init_models();
    init_router();
    RETRYABLE_STATUS = /* @__PURE__ */ new Set([429, 500, 502, 503, 504]);
    HOP_BY_HOP_HEADERS = /* @__PURE__ */ new Set([
      "connection",
      "keep-alive",
      "proxy-authenticate",
      "proxy-authorization",
      "te",
      "trailer",
      "transfer-encoding",
      "upgrade",
      "host",
      "content-length"
    ]);
    RESPONSE_SKIP_HEADERS = /* @__PURE__ */ new Set([...HOP_BY_HOP_HEADERS, "content-encoding"]);
    SessionPinStore = class {
      pins = /* @__PURE__ */ new Map();
      get(sessionId) {
        if (!sessionId) return void 0;
        return this.pins.get(sessionId);
      }
      pinPro(sessionId) {
        if (!sessionId) return;
        this.pins.set(sessionId, "deepseek-v4-pro");
      }
    };
  }
});

// src/version.ts
import { createRequire } from "module";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
var __filename, __dirname, require2, pkg, VERSION, USER_AGENT;
var init_version = __esm({
  "src/version.ts"() {
    "use strict";
    __filename = fileURLToPath(import.meta.url);
    __dirname = dirname(__filename);
    require2 = createRequire(import.meta.url);
    pkg = require2(join(__dirname, "..", "package.json"));
    VERSION = pkg.version;
    USER_AGENT = `clawrouter/${VERSION}`;
  }
});

// src/provider.ts
function setActiveProxy(proxy) {
  activeProxy = proxy;
}
var activeProxy, deepSeekRouterProvider;
var init_provider = __esm({
  "src/provider.ts"() {
    "use strict";
    init_config();
    init_models();
    activeProxy = null;
    deepSeekRouterProvider = {
      id: "deepseek-router",
      label: "DeepSeek Router",
      docsPath: "https://api.deepseek.com",
      aliases: ["deepseek"],
      envVars: ["DEEPSEEK_API_KEY", "DEEPSEEK_BASE_URL"],
      get models() {
        return buildProviderModels(activeProxy?.baseUrl ?? `http://127.0.0.1:${getRouterPort()}`);
      },
      auth: []
    };
  }
});

// src/index.ts
var index_exports = {};
__export(index_exports, {
  DEFAULT_ROUTING_CONFIG: () => DEFAULT_ROUTING_CONFIG,
  MODEL_ALIASES: () => MODEL_ALIASES,
  OPENCLAW_MODELS: () => OPENCLAW_MODELS,
  buildDeepSeekProviderConfig: () => buildDeepSeekProviderConfig,
  buildProviderModels: () => buildProviderModels,
  calculateModelCost: () => calculateModelCost,
  deepSeekRouterProvider: () => deepSeekRouterProvider,
  default: () => index_default,
  getActivePromoPrice: () => getActivePromoPrice,
  getAgenticModels: () => getAgenticModels,
  getFallbackChain: () => getFallbackChain,
  getFallbackChainFiltered: () => getFallbackChainFiltered,
  getModelContextWindow: () => getModelContextWindow,
  getModelPricing: () => getModelPricing,
  getRouterPort: () => getRouterPort,
  injectModelsConfig: () => injectModelsConfig,
  isAgenticModel: () => isAgenticModel,
  isReasoningModel: () => isReasoningModel,
  resolveDeepSeekConfig: () => resolveDeepSeekConfig,
  resolveModelAlias: () => resolveModelAlias,
  route: () => route,
  startDirectProxy: () => startDirectProxy,
  supportsToolCalling: () => supportsToolCalling,
  supportsVision: () => supportsVision,
  validateModelId: () => validateModelId
});
function isDisabled() {
  const value = process.env.DEEPSEEK_ROUTER_DISABLED;
  return value === "true" || value === "1";
}
function buildDeepSeekProviderConfig(port = resolveDeepSeekConfig().port) {
  return {
    baseUrl: `http://127.0.0.1:${port}/v1`,
    api: "openai-completions",
    apiKey: "deepseek-router-proxy",
    models: VISIBLE_OPENCLAW_MODELS
  };
}
function injectRuntimeModelsConfig(config, providerConfig) {
  config.models ??= {};
  config.models.providers ??= {};
  config.models.providers["deepseek-router"] = providerConfig;
}
function injectModelsConfig(logger) {
  logger?.info(
    "DeepSeek Router runtime config is injected during plugin registration; CLI setup will be handled by the new CLI path."
  );
  return buildDeepSeekProviderConfig();
}
async function startProxy(api, cfg) {
  if (activeProxyHandle) {
    setActiveProxy(activeProxyHandle);
    return;
  }
  const proxy = await startDirectProxy({
    ...cfg,
    onReady: (handle) => {
      api.logger.info(`DeepSeek Router proxy listening on ${handle.baseUrl}`);
    },
    onError: (error) => {
      api.logger.error(
        `DeepSeek Router proxy error: ${error instanceof Error ? error.message : String(error)}`
      );
    },
    onRouted: (event) => {
      api.logger.info(
        `DeepSeek Router routed ${event.requestedModel} -> ${event.model}${event.fallback ? " (fallback)" : ""}`
      );
    }
  });
  activeProxyHandle = proxy;
  setActiveProxy(proxy);
}
var activeProxyHandle, plugin, index_default;
var init_index = __esm({
  "src/index.ts"() {
    "use strict";
    init_config();
    init_direct_proxy();
    init_models();
    init_provider();
    init_version();
    init_direct_proxy();
    init_config();
    init_models();
    init_router();
    activeProxyHandle = null;
    plugin = {
      id: "clawrouter",
      name: "DeepSeek Router",
      description: "DeepSeek-only local smart router",
      version: VERSION,
      register(api) {
        if (isDisabled()) {
          api.logger.info("DeepSeek Router disabled (DEEPSEEK_ROUTER_DISABLED=true)");
          return;
        }
        const cfg = resolveDeepSeekConfig(api.pluginConfig);
        api.registerProvider(deepSeekRouterProvider);
        injectRuntimeModelsConfig(api.config, buildDeepSeekProviderConfig(cfg.port));
        const start = () => startProxy(api, cfg);
        if (typeof api.registerService === "function") {
          api.registerService({
            id: "deepseek-router-proxy",
            start,
            stop: async () => {
              if (!activeProxyHandle) return;
              await activeProxyHandle.close();
              activeProxyHandle = null;
              setActiveProxy(null);
            }
          });
        } else {
          void start().catch((error) => {
            api.logger.error(
              `DeepSeek Router proxy failed to start: ${error instanceof Error ? error.message : String(error)}`
            );
          });
        }
      },
      async deactivate() {
        if (!activeProxyHandle) return;
        await activeProxyHandle.close();
        activeProxyHandle = null;
        setActiveProxy(null);
      }
    };
    index_default = plugin;
  }
});

// src/cli.ts
init_config();
init_direct_proxy();
init_version();
import { realpathSync } from "fs";
import { resolve } from "path";
import { fileURLToPath as fileURLToPath2 } from "url";
function isMain(moduleUrl = import.meta.url, argvEntry = process.argv[1]) {
  if (!argvEntry) return false;
  try {
    const modulePath = realpathSync(fileURLToPath2(moduleUrl));
    const entryPath = realpathSync(resolve(argvEntry));
    return modulePath === entryPath;
  } catch {
    return false;
  }
}
function helpText() {
  return `
DeepSeek Router v${VERSION}

Usage:
  clawrouter                 Start the local DeepSeek Router proxy
  clawrouter status          Query proxy health
  clawrouter models          List proxy models
  clawrouter setup           Prepare OpenClaw model provider config

Options:
  --version, -v              Show version number
  --help, -h                 Show this help message
  --port <number>            Port to listen on or query (default: ${getRouterPort()})

Environment Variables:
  DEEPSEEK_API_KEY           API key forwarded to DeepSeek
  DEEPSEEK_BASE_URL          DeepSeek-compatible API base URL
  DEEPSEEK_ROUTER_PORT       Default local proxy port
  DEEPSEEK_ROUTER_HEADERS    Extra upstream headers as JSON
`;
}
function printHelp(log) {
  log(helpText());
}
async function queryProxy(path, port) {
  const res = await fetch(`http://127.0.0.1:${port}${path}`);
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${await res.text()}`);
  return res.json();
}
async function cmdSetup(log) {
  const { injectModelsConfig: injectModelsConfig2 } = await Promise.resolve().then(() => (init_index(), index_exports));
  injectModelsConfig2({ info: log });
  log("DeepSeek Router setup complete. Restart OpenClaw gateway to load it.");
}
function parsePort2(value) {
  if (!value || !/^\d+$/.test(value)) return void 0;
  const port = Number.parseInt(value, 10);
  if (!Number.isInteger(port) || port <= 0 || port >= 65536) return void 0;
  return port;
}
function parseArgs(args) {
  const result = {
    version: false,
    help: false,
    queryStatus: false,
    queryModels: false,
    setup: false,
    unknown: []
  };
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--version" || arg === "-v") {
      result.version = true;
    } else if (arg === "--help" || arg === "-h") {
      result.help = true;
    } else if (arg === "--port") {
      const port = parsePort2(args[i + 1]);
      if (port === void 0) {
        result.unknown.push(arg);
      } else {
        result.port = port;
        i++;
      }
    } else if (arg === "status") {
      result.queryStatus = true;
    } else if (arg === "models") {
      result.queryModels = true;
    } else if (arg === "setup") {
      result.setup = true;
    } else {
      result.unknown.push(arg);
    }
  }
  return result;
}
function writeJson2(data, log) {
  log(JSON.stringify(data, null, 2));
}
async function runCli(rawArgs, runtime = {}) {
  const log = runtime.log ?? console.log;
  const error = runtime.error ?? console.error;
  const exit = runtime.exit ?? process.exit;
  const onSignal = runtime.onSignal ?? ((signal, listener) => process.once(signal, listener));
  const startProxy2 = runtime.startProxy ?? startDirectProxy;
  const args = parseArgs(rawArgs);
  if (args.version) {
    log(VERSION);
    exit(0);
    return;
  }
  if (args.help) {
    printHelp(log);
    exit(0);
    return;
  }
  if (args.unknown.length > 0) {
    error(`Unsupported command: ${args.unknown.join(" ")}`);
    exit(1);
    return;
  }
  if (args.setup) {
    await cmdSetup(log);
    exit(0);
    return;
  }
  const port = args.port ?? getRouterPort();
  if (args.queryStatus) {
    writeJson2(await queryProxy("/health", port), log);
    exit(0);
    return;
  }
  if (args.queryModels) {
    writeJson2(await queryProxy("/v1/models", port), log);
    exit(0);
    return;
  }
  const cfg = resolveDeepSeekConfig({ port });
  let proxy = null;
  let closing = false;
  const close = async () => {
    if (closing) return;
    closing = true;
    try {
      await proxy?.close();
      exit(0);
    } catch (closeError) {
      error(
        `DeepSeek Router proxy close failed: ${closeError instanceof Error ? closeError.message : String(closeError)}`
      );
      exit(1);
    }
  };
  onSignal("SIGINT", () => {
    void close();
  });
  onSignal("SIGTERM", () => {
    void close();
  });
  proxy = await startProxy2({
    ...cfg,
    onReady: (handle) => {
      log(`DeepSeek Router proxy listening on ${handle.baseUrl}`);
    },
    onError: (proxyError) => {
      error(
        `DeepSeek Router proxy error: ${proxyError instanceof Error ? proxyError.message : String(proxyError)}`
      );
    }
  });
}
async function main() {
  await runCli(process.argv.slice(2));
}
if (isMain()) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  });
}
export {
  isMain,
  parseArgs,
  queryProxy,
  runCli
};
//# sourceMappingURL=cli.js.map