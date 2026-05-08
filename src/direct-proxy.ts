import http, { type IncomingMessage, type ServerResponse } from "node:http";

import {
  type DeepSeekRouterConfig,
  type DeepSeekRouterConfigInput,
  resolveDeepSeekConfig,
} from "./config.js";
import {
  DEEPSEEK_MODELS,
  getModelPricing,
  type RealDeepSeekModelId,
  type SupportedModelId,
  validateModelId,
} from "./models.js";
import {
  DEFAULT_ROUTING_CONFIG,
  route,
  type ModelPricing,
  type RoutingConfig,
} from "./router/index.js";

const RETRYABLE_STATUS = new Set([429, 500, 502, 503, 504]);
const HOP_BY_HOP_HEADERS = new Set([
  "connection",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade",
  "host",
  "content-length",
]);
const RESPONSE_SKIP_HEADERS = new Set([...HOP_BY_HOP_HEADERS, "content-encoding"]);

export type DirectProxyOptions = DeepSeekRouterConfigInput & {
  onReady?: (handle: DirectProxyHandle) => void;
  onError?: (error: unknown) => void;
  onRouted?: (event: {
    requestedModel: SupportedModelId;
    model: RealDeepSeekModelId;
    routed: boolean;
    fallback: boolean;
    sessionId?: string;
  }) => void;
};

export type DirectProxyHandle = {
  port: number;
  baseUrl: string;
  close: () => Promise<void>;
};

type ChatRequestBody = Record<string, unknown> & {
  model?: string;
  messages?: unknown;
  tools?: unknown;
  max_tokens?: unknown;
  max_completion_tokens?: unknown;
};

type AttemptResult =
  | { ok: true; response: Response }
  | { ok: false; response: Response }
  | { ok: false; error: unknown };

class SessionPinStore {
  private readonly pins = new Map<string, RealDeepSeekModelId>();

  get(sessionId: string | undefined): RealDeepSeekModelId | undefined {
    if (!sessionId) return undefined;
    return this.pins.get(sessionId);
  }

  pinPro(sessionId: string | undefined): void {
    if (!sessionId) return;
    this.pins.set(sessionId, "deepseek-v4-pro");
  }
}

function readRequestBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let body = "";
    req.setEncoding("utf8");
    req.on("data", (chunk) => {
      body += chunk;
    });
    req.on("end", () => resolve(body));
    req.on("error", reject);
  });
}

function writeJson(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
}

function writeJsonWithHeaders(
  res: ServerResponse,
  status: number,
  headers: Record<string, string>,
  body: unknown,
): void {
  res.writeHead(status, { "content-type": "application/json", ...headers });
  res.end(JSON.stringify(body));
}

function hasHeader(headers: Record<string, string>, name: string): boolean {
  const normalized = name.toLowerCase();
  return Object.keys(headers).some((key) => key.toLowerCase() === normalized);
}

function deleteHeader(headers: Record<string, string>, name: string): void {
  const normalized = name.toLowerCase();
  for (const key of Object.keys(headers)) {
    if (key.toLowerCase() === normalized) delete headers[key];
  }
}

function buildUpstreamHeaders(
  req: IncomingMessage,
  cfg: DeepSeekRouterConfig,
): Record<string, string> {
  const headers: Record<string, string> = {};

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

function copyResponseHeaders(upstream: Response, headers: Record<string, string>): void {
  upstream.headers.forEach((value, key) => {
    const normalized = key.toLowerCase();
    if (RESPONSE_SKIP_HEADERS.has(normalized) || normalized.startsWith("x-deepseek-router-")) {
      return;
    }
    headers[key] = value;
  });
}

async function discardResponseBody(response: Response): Promise<void> {
  try {
    await response.body?.cancel();
  } catch {
    // Best-effort cleanup before retrying another upstream model.
  }
}

async function streamResponseBody(upstream: Response, res: ServerResponse): Promise<void> {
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

function buildPricing(): Map<string, ModelPricing> {
  return new Map(
    DEEPSEEK_MODELS.filter((model) => model.id !== "auto").map((model) => [
      model.id,
      getModelPricing(model.id),
    ]),
  );
}

function mergeRoutingConfig(overrides: Partial<RoutingConfig> | undefined): RoutingConfig {
  if (!overrides) return DEFAULT_ROUTING_CONFIG;
  return {
    ...DEFAULT_ROUTING_CONFIG,
    ...overrides,
    classifier: { ...DEFAULT_ROUTING_CONFIG.classifier, ...overrides.classifier },
    scoring: { ...DEFAULT_ROUTING_CONFIG.scoring, ...overrides.scoring },
    overrides: { ...DEFAULT_ROUTING_CONFIG.overrides, ...overrides.overrides },
  };
}

function textFromContent(content: unknown): string {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return content
    .map((part) => {
      if (typeof part === "string") return part;
      if (part && typeof part === "object" && "text" in part) {
        const text = (part as { text?: unknown }).text;
        return typeof text === "string" ? text : "";
      }
      return "";
    })
    .filter(Boolean)
    .join("\n");
}

function extractPrompt(messages: unknown): { prompt: string; systemPrompt?: string } {
  if (!Array.isArray(messages)) return { prompt: "" };

  const promptParts: string[] = [];
  const systemParts: string[] = [];
  for (const message of messages) {
    if (!message || typeof message !== "object") continue;
    const role = "role" in message ? (message as { role?: unknown }).role : undefined;
    const content = "content" in message ? (message as { content?: unknown }).content : undefined;
    const text = textFromContent(content);
    if (!text) continue;
    if (role === "system") systemParts.push(text);
    else promptParts.push(text);
  }

  return {
    prompt: promptParts.join("\n"),
    systemPrompt: systemParts.length > 0 ? systemParts.join("\n") : undefined,
  };
}

function hasTools(body: ChatRequestBody): boolean {
  return Array.isArray(body.tools) && body.tools.length > 0;
}

function maxOutputTokens(body: ChatRequestBody): number {
  const value = body.max_completion_tokens ?? body.max_tokens;
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : 4096;
}

function getSessionId(req: IncomingMessage): string | undefined {
  const value = req.headers["x-session-id"];
  if (typeof value === "string") return value;
  return Array.isArray(value) ? value[0] : undefined;
}

function chooseModel(
  requestedModel: SupportedModelId,
  body: ChatRequestBody,
  cfg: DeepSeekRouterConfig,
  pins: SessionPinStore,
  sessionId: string | undefined,
): { model: RealDeepSeekModelId; routed: boolean } {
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
    hasTools: false,
  });

  return {
    model: decision.model === "deepseek-v4-pro" ? "deepseek-v4-pro" : "deepseek-v4-flash",
    routed: true,
  };
}

async function fetchUpstream(
  cfg: DeepSeekRouterConfig,
  headers: Record<string, string>,
  body: ChatRequestBody,
  model: RealDeepSeekModelId,
): Promise<AttemptResult> {
  const upstreamBody = { ...body, model };
  try {
    const response = await fetch(`${cfg.baseUrl}/v1/chat/completions`, {
      method: "POST",
      headers,
      body: JSON.stringify(upstreamBody),
    });

    if (RETRYABLE_STATUS.has(response.status)) {
      return { ok: false, response };
    }

    return { ok: true, response };
  } catch (error) {
    return { ok: false, error };
  }
}

async function proxyChatCompletion(
  req: IncomingMessage,
  res: ServerResponse,
  cfg: DeepSeekRouterConfig,
  options: DirectProxyOptions,
  pins: SessionPinStore,
): Promise<void> {
  const rawBody = await readRequestBody(req);
  let body: ChatRequestBody;
  try {
    body = rawBody ? (JSON.parse(rawBody) as ChatRequestBody) : {};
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
    sessionId,
  });

  const routerHeaders = {
    "x-deepseek-router-model": actualModel,
    "x-deepseek-router-routed": String(selected.routed),
    "x-deepseek-router-fallback": String(fallback),
  };

  if (!attempt.ok && "error" in attempt) {
    writeJsonWithHeaders(res, 502, routerHeaders, {
      error:
        attempt.error instanceof Error ? attempt.error.message : "DeepSeek upstream request failed",
    });
    return;
  }

  const responseHeaders: Record<string, string> = {};
  copyResponseHeaders(attempt.response, responseHeaders);
  Object.assign(responseHeaders, routerHeaders);
  res.writeHead(attempt.response.status, responseHeaders);
  await streamResponseBody(attempt.response, res);
}

function modelsResponse(): unknown {
  return {
    object: "list",
    data: DEEPSEEK_MODELS.map((model) => ({
      id: model.id,
      object: "model",
      created: 0,
      owned_by: "deepseek-router",
    })),
  };
}

function listen(server: http.Server, port: number): Promise<number> {
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", () => {
      server.off("error", reject);
      const address = server.address();
      if (!address || typeof address === "string") {
        reject(new Error("Direct proxy did not bind to a TCP port"));
        return;
      }
      resolve(address.port);
    });
  });
}

export async function startDirectProxy(
  options: DirectProxyOptions = {},
): Promise<DirectProxyHandle> {
  const cfg = resolveDeepSeekConfig(options);
  const pins = new SessionPinStore();

  const server = http.createServer((req, res) => {
    void (async () => {
      if (req.method === "GET" && req.url === "/health") {
        writeJson(res, 200, {
          status: "ok",
          provider: "deepseek-router",
          baseUrl: cfg.baseUrl,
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
    })().catch((error: unknown) => {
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
  const handle: DirectProxyHandle = {
    port,
    baseUrl: `http://127.0.0.1:${port}`,
    close: () =>
      new Promise((resolve, reject) => {
        server.close((error) => {
          if (error) reject(error);
          else resolve();
        });
      }),
  };

  options.onReady?.(handle);
  return handle;
}
