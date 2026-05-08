import type { ModelDefinitionConfig, ModelProviderConfig } from "./types.js";

export const SUPPORTED_MODEL_IDS = ["auto", "deepseek-v4-flash", "deepseek-v4-pro"] as const;
export type SupportedModelId = (typeof SUPPORTED_MODEL_IDS)[number];
export type RealDeepSeekModelId = Exclude<SupportedModelId, "auto">;

export type DeepSeekModel = {
  id: SupportedModelId;
  name: string;
  inputPrice: number;
  outputPrice: number;
  contextWindow: number;
  maxOutput: number;
  reasoning: boolean;
  toolCalling: boolean;
};

export const DEEPSEEK_MODELS: DeepSeekModel[] = [
  {
    id: "auto",
    name: "Auto (DeepSeek Router)",
    inputPrice: 0,
    outputPrice: 0,
    contextWindow: 1_000_000,
    maxOutput: 64_000,
    reasoning: true,
    toolCalling: true,
  },
  {
    id: "deepseek-v4-flash",
    name: "DeepSeek V4 Flash",
    inputPrice: 0.28,
    outputPrice: 0.42,
    contextWindow: 1_000_000,
    maxOutput: 64_000,
    reasoning: true,
    toolCalling: true,
  },
  {
    id: "deepseek-v4-pro",
    name: "DeepSeek V4 Pro",
    inputPrice: 0.56,
    outputPrice: 1.68,
    contextWindow: 1_000_000,
    maxOutput: 64_000,
    reasoning: true,
    toolCalling: true,
  },
];

export const BLOCKRUN_MODELS = DEEPSEEK_MODELS;
export const MODEL_ALIASES: Record<string, string> = {};

const SUPPORTED_SET = new Set<string>(SUPPORTED_MODEL_IDS);

function toOpenClawModel(model: DeepSeekModel): ModelDefinitionConfig {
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
      cacheWrite: 0,
    },
    contextWindow: model.contextWindow,
    maxTokens: model.maxOutput,
  };
}

export const OPENCLAW_MODELS: ModelDefinitionConfig[] = DEEPSEEK_MODELS.map(toOpenClawModel);
export const VISIBLE_OPENCLAW_MODELS: ModelDefinitionConfig[] = OPENCLAW_MODELS;

function normalizeBaseUrl(baseUrl: string): string {
  const normalized = baseUrl.replace(/\/+$/, "");
  return normalized.endsWith("/v1") ? normalized : `${normalized}/v1`;
}

export function buildProviderModels(baseUrl: string): ModelProviderConfig {
  return {
    baseUrl: normalizeBaseUrl(baseUrl),
    api: "openai-completions",
    models: VISIBLE_OPENCLAW_MODELS,
  };
}

export function getActivePromoPrice(
  _model: DeepSeekModel,
  _now: Date = new Date(),
): number | undefined {
  return undefined;
}

export function isAgenticModel(modelId: string): boolean {
  return modelId === "deepseek-v4-pro";
}

export function getAgenticModels(): string[] {
  return ["deepseek-v4-pro"];
}

export function resolveModelAlias(model: string): string {
  return model.trim();
}

export function validateModelId(
  model: string,
): { ok: true; model: SupportedModelId } | { ok: false; message: string } {
  const normalized = resolveModelAlias(model);
  if (SUPPORTED_SET.has(normalized)) {
    return { ok: true, model: normalized as SupportedModelId };
  }
  return {
    ok: false,
    message: `Unsupported model "${model}". Supported models: ${SUPPORTED_MODEL_IDS.join(", ")}`,
  };
}

function findModel(modelId: string): DeepSeekModel | undefined {
  return DEEPSEEK_MODELS.find((m) => m.id === modelId);
}

export function supportsToolCalling(modelId: string): boolean {
  return findModel(modelId)?.toolCalling ?? false;
}

export function supportsVision(_modelId: string): boolean {
  return false;
}

export function getModelContextWindow(modelId: string): number | undefined {
  return findModel(modelId)?.contextWindow;
}

export function isReasoningModel(modelId: string): boolean {
  return findModel(modelId)?.reasoning ?? false;
}

export function getModelPricing(modelId: string): { inputPrice: number; outputPrice: number } {
  const model = findModel(modelId);
  return {
    inputPrice: model?.inputPrice ?? 0,
    outputPrice: model?.outputPrice ?? 0,
  };
}
