import type { RoutingConfig } from "./router/index.js";
import type { SupportedModelId } from "./models.js";

export const DEFAULT_ROUTER_PORT = 8402;
export const DEFAULT_DEEPSEEK_BASE_URL = "https://api.deepseek.com";

export type DeepSeekRouterConfig = {
  baseUrl: string;
  apiKey?: string;
  headers: Record<string, string>;
  port: number;
  defaultModel: SupportedModelId;
  routing?: Partial<RoutingConfig>;
  requestTimeoutMs?: number;
  sessionPinning: boolean;
};

export type DeepSeekRouterConfigInput = Partial<
  Omit<DeepSeekRouterConfig, "baseUrl" | "headers" | "port" | "defaultModel" | "sessionPinning">
> & {
  baseUrl?: string;
  headers?: Record<string, string>;
  port?: number;
  defaultModel?: SupportedModelId;
  sessionPinning?: boolean;
};

function normalizeApiRoot(url: string): string {
  return url.replace(/\/+$/, "");
}

function parsePort(value: string | undefined): number | undefined {
  if (!value) return undefined;
  if (!/^\d+$/.test(value)) return undefined;
  const parsed = Number.parseInt(value, 10);
  if (!Number.isInteger(parsed) || parsed <= 0 || parsed >= 65536) return undefined;
  return parsed;
}

export function parseHeaderJson(value: string | undefined): Record<string, string> {
  if (!value) return {};
  try {
    const parsed = JSON.parse(value) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("expected object");
    }
    const headers: Record<string, string> = {};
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
      { cause: err },
    );
  }
}

export function resolveDeepSeekConfig(input: DeepSeekRouterConfigInput = {}): DeepSeekRouterConfig {
  const envHeaders = parseHeaderJson(process.env.DEEPSEEK_ROUTER_HEADERS);
  const baseUrl = normalizeApiRoot(
    input.baseUrl ?? process.env.DEEPSEEK_BASE_URL ?? DEFAULT_DEEPSEEK_BASE_URL,
  );

  return {
    baseUrl,
    apiKey: input.apiKey ?? process.env.DEEPSEEK_API_KEY,
    headers: { ...envHeaders, ...(input.headers ?? {}) },
    port: input.port ?? parsePort(process.env.DEEPSEEK_ROUTER_PORT) ?? DEFAULT_ROUTER_PORT,
    defaultModel: input.defaultModel ?? "auto",
    routing: input.routing,
    requestTimeoutMs: input.requestTimeoutMs,
    sessionPinning: input.sessionPinning ?? true,
  };
}

export function getRouterPort(): number {
  return resolveDeepSeekConfig().port;
}
