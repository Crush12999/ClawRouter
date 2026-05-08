# DeepSeek 直连路由器实现计划

> **面向 AI 代理的工作者：** 必需子技能：使用 superpowers:subagent-driven-development（推荐）或 superpowers:executing-plans 逐任务实现此计划。步骤使用复选框（`- [ ]`）语法来跟踪进度。

**目标：** 在新的 Git 开发分支中，把 ClawRouter 改造成只支持 `auto`、`deepseek-v4-flash`、`deepseek-v4-pro` 的 DeepSeek-only 本地直连路由器，并从代码和依赖中删除钱包、x402、USDC、BlockRun 聚合和媒体/Partner 能力。

**架构：** 保留 OpenClaw Provider 注册、本地 OpenAI-compatible HTTP 代理、规则路由和轻量 Session Pinning。新增干净的 Direct Proxy 负责 `/health`、`/v1/models`、`/v1/chat/completions`，代理只向可配置的 DeepSeek-compatible `baseUrl` 转发。旧支付代理、钱包、BlockRun 模型目录和媒体/Partner 注册路径必须删除，而不是保留为不可达分支。

**技术栈：** TypeScript strict + ESM、Node.js `http` server、Vitest、tsup、OpenClaw Provider plugin shape。

---

## 文件结构与职责

- 修改：`package.json`、`package-lock.json`
  - 保留包名 `@blockrun/clawrouter`。
  - 删除 x402、viem、Solana、scure 钱包依赖。
  - 更新 description、keywords，移除钱包和支付语义。

- 修改：`src/config.ts`
  - 改为 DeepSeek Router 配置解析。
  - 暴露 `DEFAULT_DEEPSEEK_BASE_URL`、`getRouterPort()`、`resolveDeepSeekConfig()`、`parseHeaderJson()`。

- 修改：`src/models.ts`
  - 重写为 3 个模型定义：`auto`、`deepseek-v4-flash`、`deepseek-v4-pro`。
  - 暴露模型校验、OpenClaw 模型转换、上下文窗口和 tool/reasoning 查询。

- 修改：`src/router/config.ts`
  - 保留规则分类关键词和阈值，但 tier 配置只指向 Flash/Pro。
  - 删除 eco/premium/agentic 多模型池和促销价配置。

- 修改：`src/router/types.ts`、`src/router/selector.ts`
  - 保留当前 route API 兼容性。
  - 删除 x402 margin、最低支付额、BlockRun 价格注释。
  - `calculateModelCost()` 只做元数据估算。

- 创建：`src/direct-proxy.ts`
  - 新本地代理核心。
  - 包含模型解析、header 合并、retryable 判断、fallback、streaming/non-streaming 转发、轻量 Session Pinning。

- 修改：`src/provider.ts`
  - 从 `blockrunProvider` 改为 `deepSeekRouterProvider`。
  - Provider id 为 `deepseek-router`。
  - 不存在钱包配置、钱包 envVars 或钱包注释。

- 重写：`src/index.ts`
  - 只注册 DeepSeek Router Provider。
  - 注入 OpenClaw config 中的 `models.providers["deepseek-router"]`。
  - 启动 `startDirectProxy()`。
  - 删除钱包、auth profile、媒体、Partner、Web Search、MCP、余额、支付和 BlockRun 命令路径。

- 重写：`src/cli.ts`
  - 只保留 `--version`、`--help`、`--port`、`models`、`status`、`setup` 和默认启动代理。
  - 删除 `wallet`、`chain`、`doctor`、`partners`、`report`、`logs`、`cache` 等支付/聚合相关命令。

- 修改：`src/types.ts`
  - 保留 Provider/OpenClaw 必要类型。
  - 删除图片、视频、音乐 Provider 类型，除非仍有编译依赖。

- 删除：钱包/支付/聚合源码
  - `src/auth.ts`
  - `src/wallet.ts`
  - `src/balance.ts`
  - `src/solana-balance.ts`
  - `src/payment-preauth.ts`
  - `src/doctor.ts`
  - `src/partners/index.ts`
  - `src/partners/registry.ts`
  - `src/partners/tools.ts`
  - `src/web-search-provider.ts`
  - `src/mcp-config.ts`
  - `src/exclude-models.ts`
  - `src/report.ts`
  - `src/stats.ts`
  - `src/spend-control.ts`

- 删除或替换：旧测试
  - 删除 wallet/x402/payment/BlockRun/media/partner/web-search/MCP/exclude/spend-control 相关测试。
  - 新增 DeepSeek-only 测试，覆盖配置、模型、Provider、代理、Session Pinning、fallback、清理扫描。

- 修改：`README.md`
  - 改为 DeepSeek Router 使用说明。
  - 保留包名安装命令。
  - 删除钱包、USDC、x402、BlockRun 聚合、Base、Solana、媒体、Partner 文案。

---

### 任务 0：创建 Git 开发分支

**文件：**
- 不修改文件。

- [ ] **步骤 1：确认当前工作区**

运行：

```bash
git branch --show-current
git status --short
```

预期：

```text
main
?? AGENTS.md
?? clawrouter-routing-provider-analysis.md
```

如果出现除上面两个未跟踪文件和计划/规格文档之外的变更，先停下确认，不要覆盖用户改动。

- [ ] **步骤 2：创建开发分支**

运行：

```bash
git switch -c codex/deepseek-direct-router
```

预期：

```text
Switched to a new branch 'codex/deepseek-direct-router'
```

- [ ] **步骤 3：记录分支状态**

运行：

```bash
git branch --show-current
git status --short
```

预期：

```text
codex/deepseek-direct-router
?? AGENTS.md
?? clawrouter-routing-provider-analysis.md
```

不要提交 `AGENTS.md` 和 `clawrouter-routing-provider-analysis.md`，它们是当前工作区已有的未跟踪文件。

---

### 任务 1：建立 DeepSeek-only 模型注册表

**文件：**
- 修改：`src/models.ts`
- 修改：`src/models.test.ts`
- 测试：`src/models.test.ts`

- [ ] **步骤 1：编写失败测试**

将 `src/models.test.ts` 改为：

```ts
import { describe, expect, it } from "vitest";

import {
  DEEPSEEK_MODELS,
  OPENCLAW_MODELS,
  VISIBLE_OPENCLAW_MODELS,
  buildProviderModels,
  getModelContextWindow,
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
    expect(validateModelId("auto")).toEqual({ ok: true, model: "auto" });
    expect(validateModelId("deepseek-v4-flash")).toEqual({
      ok: true,
      model: "deepseek-v4-flash",
    });
    expect(validateModelId("deepseek-v4-pro")).toEqual({
      ok: true,
      model: "deepseek-v4-pro",
    });
    expect(validateModelId("blockrun/auto").ok).toBe(false);
    expect(validateModelId("free/deepseek-v4-pro").ok).toBe(false);
    expect(validateModelId("openai/gpt-5.5").ok).toBe(false);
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
    expect(cfg.models.map((m) => m.id)).toEqual([
      "auto",
      "deepseek-v4-flash",
      "deepseek-v4-pro",
    ]);
  });

  it("reports model capabilities", () => {
    expect(isReasoningModel("deepseek-v4-flash")).toBe(true);
    expect(isReasoningModel("deepseek-v4-pro")).toBe(true);
    expect(supportsToolCalling("deepseek-v4-flash")).toBe(true);
    expect(supportsToolCalling("deepseek-v4-pro")).toBe(true);
    expect(getModelContextWindow("deepseek-v4-flash")).toBeGreaterThan(0);
    expect(getModelContextWindow("deepseek-v4-pro")).toBeGreaterThan(0);
  });
});
```

- [ ] **步骤 2：运行测试确认失败**

运行：

```bash
npx vitest run src/models.test.ts
```

预期：FAIL，至少包含旧模型、旧 alias 或缺少 `validateModelId` 的报错。

- [ ] **步骤 3：重写模型注册表**

将 `src/models.ts` 替换为只包含 DeepSeek 模型的实现：

```ts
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

export function buildProviderModels(baseUrl: string): ModelProviderConfig {
  return {
    baseUrl: `${baseUrl.replace(/\/$/, "")}/v1`,
    api: "openai-completions",
    models: VISIBLE_OPENCLAW_MODELS,
  };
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
```

- [ ] **步骤 4：运行测试验证通过**

运行：

```bash
npx vitest run src/models.test.ts
```

预期：PASS。

- [ ] **步骤 5：Commit**

运行：

```bash
git add src/models.ts src/models.test.ts
git commit -m "refactor: slim model registry to deepseek only"
```

---

### 任务 2：实现 DeepSeek 配置解析

**文件：**
- 修改：`src/config.ts`
- 创建：`src/config.test.ts`
- 测试：`src/config.test.ts`

- [ ] **步骤 1：编写失败测试**

创建 `src/config.test.ts`：

```ts
import { afterEach, describe, expect, it } from "vitest";

import {
  DEFAULT_DEEPSEEK_BASE_URL,
  DEFAULT_ROUTER_PORT,
  parseHeaderJson,
  resolveDeepSeekConfig,
} from "./config.js";

const ORIGINAL_ENV = { ...process.env };

afterEach(() => {
  process.env = { ...ORIGINAL_ENV };
});

describe("DeepSeek router config", () => {
  it("uses defaults", () => {
    delete process.env.DEEPSEEK_API_KEY;
    delete process.env.DEEPSEEK_BASE_URL;
    delete process.env.DEEPSEEK_ROUTER_PORT;
    delete process.env.DEEPSEEK_ROUTER_HEADERS;

    const cfg = resolveDeepSeekConfig();
    expect(cfg.baseUrl).toBe(DEFAULT_DEEPSEEK_BASE_URL);
    expect(cfg.port).toBe(DEFAULT_ROUTER_PORT);
    expect(cfg.defaultModel).toBe("auto");
    expect(cfg.sessionPinning).toBe(true);
    expect(cfg.headers).toEqual({});
  });

  it("uses environment variables", () => {
    process.env.DEEPSEEK_API_KEY = "env-key";
    process.env.DEEPSEEK_BASE_URL = "https://example.test/custom/";
    process.env.DEEPSEEK_ROUTER_PORT = "9444";
    process.env.DEEPSEEK_ROUTER_HEADERS = JSON.stringify({ "X-Team": "alpha" });

    const cfg = resolveDeepSeekConfig();
    expect(cfg.apiKey).toBe("env-key");
    expect(cfg.baseUrl).toBe("https://example.test/custom");
    expect(cfg.port).toBe(9444);
    expect(cfg.headers).toEqual({ "X-Team": "alpha" });
  });

  it("lets plugin config override env", () => {
    process.env.DEEPSEEK_API_KEY = "env-key";
    process.env.DEEPSEEK_BASE_URL = "https://env.test";

    const cfg = resolveDeepSeekConfig({
      apiKey: "plugin-key",
      baseUrl: "https://plugin.test/",
      headers: { Authorization: "Custom token" },
      port: 9555,
      sessionPinning: false,
    });

    expect(cfg.apiKey).toBe("plugin-key");
    expect(cfg.baseUrl).toBe("https://plugin.test");
    expect(cfg.port).toBe(9555);
    expect(cfg.sessionPinning).toBe(false);
    expect(cfg.headers).toEqual({ Authorization: "Custom token" });
  });

  it("rejects invalid headers JSON", () => {
    expect(() => parseHeaderJson("{bad json")).toThrow("DEEPSEEK_ROUTER_HEADERS");
  });

  it("ignores invalid port values", () => {
    process.env.DEEPSEEK_ROUTER_PORT = "not-a-port";
    expect(resolveDeepSeekConfig().port).toBe(DEFAULT_ROUTER_PORT);
  });
});
```

- [ ] **步骤 2：运行测试确认失败**

运行：

```bash
npx vitest run src/config.test.ts
```

预期：FAIL，缺少 DeepSeek config exports。

- [ ] **步骤 3：实现配置解析**

将 `src/config.ts` 改为：

```ts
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

function normalizeBaseUrl(url: string): string {
  return url.replace(/\/+$/, "");
}

function parsePort(value: string | undefined): number | undefined {
  if (!value) return undefined;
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
    );
  }
}

export function resolveDeepSeekConfig(input: DeepSeekRouterConfigInput = {}): DeepSeekRouterConfig {
  const envHeaders = parseHeaderJson(process.env.DEEPSEEK_ROUTER_HEADERS);
  const baseUrl = normalizeBaseUrl(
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
```

- [ ] **步骤 4：运行测试验证通过**

运行：

```bash
npx vitest run src/config.test.ts
```

预期：PASS。

- [ ] **步骤 5：Commit**

运行：

```bash
git add src/config.ts src/config.test.ts
git commit -m "feat: add deepseek router config"
```

---

### 任务 3：收缩路由配置与成本估算

**文件：**
- 修改：`src/router/config.ts`
- 修改：`src/router/selector.ts`
- 修改：`src/router/selector.test.ts`
- 修改：`src/router/strategy.test.ts`
- 测试：`src/router/selector.test.ts`、`src/router/strategy.test.ts`

- [ ] **步骤 1：编写失败测试**

在 `src/router/selector.test.ts` 中替换旧价格和工具过滤期望，核心断言使用 DeepSeek 模型：

```ts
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
```

在 `src/router/strategy.test.ts` 中加入 DeepSeek 路由期望：

```ts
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
  });
});
```

- [ ] **步骤 2：运行测试确认失败**

运行：

```bash
npx vitest run src/router/selector.test.ts src/router/strategy.test.ts
```

预期：FAIL，旧 tier 配置仍返回其他模型，成本估算仍包含 x402 margin 或最低支付额。

- [ ] **步骤 3：修改 selector 成纯估算**

在 `src/router/selector.ts` 中删除 `SERVER_MARGIN_PERCENT`、`MIN_PAYMENT_USD` 以及相关逻辑。`calculateModelCost()` 的核心应为：

```ts
const inputPrice = pricing?.inputPrice ?? 0;
const outputPrice = pricing?.outputPrice ?? 0;
const inputCost = (estimatedInputTokens / 1_000_000) * inputPrice;
const outputCost = (maxOutputTokens / 1_000_000) * outputPrice;
costEstimate = inputCost + outputCost;
```

保留 `selectModel()`、`getFallbackChain()`、过滤器函数的签名，避免代理和测试大量连锁修改。

- [ ] **步骤 4：修改默认 tier 配置**

在 `src/router/config.ts` 中保留关键词和 scoring 配置，但将末尾 tier 配置收缩为：

```ts
tiers: {
  SIMPLE: { primary: "deepseek-v4-flash", fallback: ["deepseek-v4-pro"] },
  MEDIUM: { primary: "deepseek-v4-flash", fallback: ["deepseek-v4-pro"] },
  COMPLEX: { primary: "deepseek-v4-pro", fallback: [] },
  REASONING: { primary: "deepseek-v4-pro", fallback: [] },
},
agenticTiers: {
  SIMPLE: { primary: "deepseek-v4-pro", fallback: [] },
  MEDIUM: { primary: "deepseek-v4-pro", fallback: [] },
  COMPLEX: { primary: "deepseek-v4-pro", fallback: [] },
  REASONING: { primary: "deepseek-v4-pro", fallback: [] },
},
ecoTiers: null,
premiumTiers: null,
promotions: [],
```

如果文件里有 BlockRun、eco、premium、promo 注释，删除或改为 DeepSeek Router 注释。

- [ ] **步骤 5：运行测试验证通过**

运行：

```bash
npx vitest run src/router/selector.test.ts src/router/strategy.test.ts
```

预期：PASS。

- [ ] **步骤 6：Commit**

运行：

```bash
git add src/router/config.ts src/router/selector.ts src/router/selector.test.ts src/router/strategy.test.ts
git commit -m "refactor: route only between deepseek models"
```

---

### 任务 4：实现 Direct Proxy 与轻量 Session Pinning

**文件：**
- 创建：`src/direct-proxy.ts`
- 创建：`src/direct-proxy.test.ts`
- 测试：`src/direct-proxy.test.ts`

- [ ] **步骤 1：编写失败测试**

创建 `src/direct-proxy.test.ts`，使用本地上游 HTTP server 模拟 DeepSeek：

```ts
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";

import { startDirectProxy, type DirectProxyHandle } from "./direct-proxy.js";

type UpstreamHit = {
  url: string | undefined;
  authorization: string | undefined;
  team: string | undefined;
  body: Record<string, unknown>;
};

async function readJson(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  return JSON.parse(Buffer.concat(chunks).toString()) as Record<string, unknown>;
}

async function withUpstream(
  handler: (req: IncomingMessage, res: ServerResponse, hit: UpstreamHit[]) => Promise<void>,
) {
  const hits: UpstreamHit[] = [];
  const server = createServer((req, res) => {
    handler(req, res, hits).catch((err) => {
      res.writeHead(500, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: String(err) }));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const port = (server.address() as AddressInfo).port;
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    hits,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

async function postJson(port: number, body: Record<string, unknown>, headers = {}) {
  return fetch(`http://127.0.0.1:${port}/v1/chat/completions`, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
}

describe("Direct DeepSeek proxy", () => {
  let proxy: DirectProxyHandle | undefined;
  const closeFns: Array<() => Promise<void>> = [];

  afterEach(async () => {
    if (proxy) await proxy.close();
    proxy = undefined;
    await Promise.all(closeFns.splice(0).map((close) => close()));
  });

  it("serves health and model list locally", async () => {
    const upstream = await withUpstream(async () => {});
    closeFns.push(upstream.close);
    proxy = await startDirectProxy({ baseUrl: upstream.baseUrl, apiKey: "test-key", port: 0 });

    const health = await fetch(`${proxy.baseUrl}/health`);
    expect(await health.json()).toMatchObject({
      status: "ok",
      provider: "deepseek-router",
    });

    const models = await fetch(`${proxy.baseUrl}/v1/models`);
    const json = (await models.json()) as { data: Array<{ id: string }> };
    expect(json.data.map((m) => m.id)).toEqual([
      "auto",
      "deepseek-v4-flash",
      "deepseek-v4-pro",
    ]);
  });

  it("routes simple auto requests to flash and injects headers", async () => {
    const upstream = await withUpstream(async (req, res, hits) => {
      const body = await readJson(req);
      hits.push({
        url: req.url,
        authorization: req.headers.authorization,
        team: req.headers["x-team"] as string | undefined,
        body,
      });
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ choices: [{ message: { content: "ok" } }] }));
    });
    closeFns.push(upstream.close);
    proxy = await startDirectProxy({
      baseUrl: upstream.baseUrl,
      apiKey: "test-key",
      headers: { "X-Team": "alpha" },
      port: 0,
    });

    const res = await postJson(proxy.port, {
      model: "auto",
      messages: [{ role: "user", content: "what is json?" }],
    });

    expect(res.headers.get("x-deepseek-router-model")).toBe("deepseek-v4-flash");
    expect(res.headers.get("x-deepseek-router-routed")).toBe("true");
    expect(upstream.hits[0].authorization).toBe("Bearer test-key");
    expect(upstream.hits[0].team).toBe("alpha");
    expect(upstream.hits[0].body.model).toBe("deepseek-v4-flash");
  });

  it("routes tool requests to pro and pins later auto requests to pro", async () => {
    const upstream = await withUpstream(async (req, res, hits) => {
      const body = await readJson(req);
      hits.push({
        url: req.url,
        authorization: req.headers.authorization,
        team: undefined,
        body,
      });
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ choices: [{ message: { content: "ok" } }] }));
    });
    closeFns.push(upstream.close);
    proxy = await startDirectProxy({ baseUrl: upstream.baseUrl, apiKey: "test-key", port: 0 });

    await postJson(
      proxy.port,
      {
        model: "auto",
        messages: [{ role: "user", content: "edit files and run tests" }],
        tools: [{ type: "function", function: { name: "edit", parameters: {} } }],
      },
      { "x-session-id": "s1" },
    );
    await postJson(
      proxy.port,
      { model: "auto", messages: [{ role: "user", content: "thanks" }] },
      { "x-session-id": "s1" },
    );

    expect(upstream.hits.map((h) => h.body.model)).toEqual([
      "deepseek-v4-pro",
      "deepseek-v4-pro",
    ]);
  });

  it("does not let explicit pro downgrade to flash", async () => {
    const upstream = await withUpstream(async (_req, res) => {
      res.writeHead(503, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: { message: "unavailable" } }));
    });
    closeFns.push(upstream.close);
    proxy = await startDirectProxy({ baseUrl: upstream.baseUrl, apiKey: "test-key", port: 0 });

    const res = await postJson(proxy.port, {
      model: "deepseek-v4-pro",
      messages: [{ role: "user", content: "hard task" }],
    });

    expect(res.status).toBe(503);
    expect(res.headers.get("x-deepseek-router-fallback")).toBe("false");
  });

  it("falls back from flash to pro on retryable failures", async () => {
    let count = 0;
    const upstream = await withUpstream(async (req, res, hits) => {
      const body = await readJson(req);
      hits.push({
        url: req.url,
        authorization: req.headers.authorization,
        team: undefined,
        body,
      });
      count++;
      if (count === 1) {
        res.writeHead(503, { "content-type": "application/json" });
        res.end(JSON.stringify({ error: { message: "try later" } }));
        return;
      }
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ choices: [{ message: { content: "ok" } }] }));
    });
    closeFns.push(upstream.close);
    proxy = await startDirectProxy({ baseUrl: upstream.baseUrl, apiKey: "test-key", port: 0 });

    const res = await postJson(proxy.port, {
      model: "deepseek-v4-flash",
      messages: [{ role: "user", content: "hello" }],
    });

    expect(res.status).toBe(200);
    expect(res.headers.get("x-deepseek-router-model")).toBe("deepseek-v4-pro");
    expect(res.headers.get("x-deepseek-router-fallback")).toBe("true");
    expect(upstream.hits.map((h) => h.body.model)).toEqual([
      "deepseek-v4-flash",
      "deepseek-v4-pro",
    ]);
  });

  it("rejects unsupported models", async () => {
    const upstream = await withUpstream(async () => {});
    closeFns.push(upstream.close);
    proxy = await startDirectProxy({ baseUrl: upstream.baseUrl, apiKey: "test-key", port: 0 });

    const res = await postJson(proxy.port, {
      model: "blockrun/auto",
      messages: [{ role: "user", content: "hello" }],
    });

    expect(res.status).toBe(400);
    expect(await res.text()).toContain("Supported models");
  });
});
```

- [ ] **步骤 2：运行测试确认失败**

运行：

```bash
npx vitest run src/direct-proxy.test.ts
```

预期：FAIL，`src/direct-proxy.ts` 不存在。

- [ ] **步骤 3：实现 Direct Proxy**

创建 `src/direct-proxy.ts`，实现以下导出和行为：

```ts
import { createHash } from "node:crypto";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";

import { resolveDeepSeekConfig, type DeepSeekRouterConfigInput } from "./config.js";
import {
  DEEPSEEK_MODELS,
  SUPPORTED_MODEL_IDS,
  type RealDeepSeekModelId,
  type SupportedModelId,
  getModelPricing,
  validateModelId,
} from "./models.js";
import { route } from "./router/index.js";
import { DEFAULT_ROUTING_CONFIG } from "./router/config.js";
import type { RoutingConfig } from "./router/index.js";

const RETRYABLE_STATUS = new Set([429, 500, 502, 503, 504]);
const HOP_BY_HOP_HEADERS = new Set([
  "host",
  "connection",
  "content-length",
  "transfer-encoding",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "te",
  "trailer",
  "upgrade",
]);

export type DirectProxyOptions = DeepSeekRouterConfigInput & {
  onReady?: (port: number) => void;
  onError?: (error: Error) => void;
  onRouted?: (info: { model: RealDeepSeekModelId; routed: boolean; fallback: boolean }) => void;
};

export type DirectProxyHandle = {
  port: number;
  baseUrl: string;
  close: () => Promise<void>;
};

type ChatBody = {
  model?: string;
  messages?: Array<{ role?: string; content?: unknown }>;
  tools?: unknown[];
  max_tokens?: number;
  stream?: boolean;
  [key: string]: unknown;
};

class SessionPinStore {
  private readonly pins = new Map<string, RealDeepSeekModelId>();

  get(sessionId: string | undefined): RealDeepSeekModelId | undefined {
    return sessionId ? this.pins.get(sessionId) : undefined;
  }

  promote(sessionId: string | undefined, model: RealDeepSeekModelId): void {
    if (!sessionId || model !== "deepseek-v4-pro") return;
    this.pins.set(sessionId, "deepseek-v4-pro");
  }
}
```

实现要求：

- `startDirectProxy()` 使用 `resolveDeepSeekConfig(options)`。
- 端口为 `0` 时允许系统分配端口，返回实际端口。
- `/health` 返回：

```json
{
  "status": "ok",
  "provider": "deepseek-router",
  "baseUrl": "<configured baseUrl>"
}
```

- `/v1/models` 返回：

```ts
{
  object: "list",
  data: DEEPSEEK_MODELS.map((model) => ({
    id: model.id,
    object: "model",
    created: 0,
    owned_by: "deepseek-router",
  })),
}
```

- `buildUpstreamHeaders()` 从客户端请求复制 headers，但跳过 `HOP_BY_HOP_HEADERS`。
- 自定义 headers 覆盖复制来的 headers。
- 如果 `headers.Authorization` 或 `headers.authorization` 不存在，且 `apiKey` 存在，设置 `authorization: Bearer ${apiKey}`。
- `content-type` 缺失时设置 `application/json`。
- `selectModel()` 规则：
  - 显式 `deepseek-v4-flash`：使用 Flash，可 fallback 到 Pro。
  - 显式 `deepseek-v4-pro`：使用 Pro，不 fallback。
  - `auto`：如果 session pin 是 Pro，使用 Pro。
  - `auto` 且 `tools` 非空：使用 Pro。
  - 其他 `auto` 调用 `route()`；route 结果不是 Pro 时使用 Flash。
  - 如果选中 Pro 且 `sessionPinning` 开启，pin 到 Pro。
- `tryModels`：
  - Flash 请求失败且 status 在 `RETRYABLE_STATUS` 或网络异常时，尝试 Pro。
  - Pro 不降级。
- 响应头必须包含 `x-deepseek-router-model`、`x-deepseek-router-routed`、`x-deepseek-router-fallback`。
- Streaming 响应直接 pipe Web Stream chunks 到 `ServerResponse`。
- 非 Streaming 响应也可以透传 body，不需要解析 JSON。

- [ ] **步骤 4：运行测试验证通过**

运行：

```bash
npx vitest run src/direct-proxy.test.ts
```

预期：PASS。

- [ ] **步骤 5：Commit**

运行：

```bash
git add src/direct-proxy.ts src/direct-proxy.test.ts
git commit -m "feat: add deepseek direct proxy"
```

---

### 任务 5：替换 Provider 与插件入口

**文件：**
- 修改：`src/provider.ts`
- 修改：`src/index.ts`
- 创建或重写：`src/index.lifecycle.test.ts`
- 测试：`src/index.lifecycle.test.ts`

- [ ] **步骤 1：编写失败测试**

将 `src/index.lifecycle.test.ts` 缩成 DeepSeek-only 插件生命周期测试：

```ts
import { beforeEach, describe, expect, it, vi } from "vitest";

const startDirectProxy = vi.fn(async () => ({
  port: 8402,
  baseUrl: "http://127.0.0.1:8402",
  close: vi.fn(),
}));

vi.mock("./direct-proxy.js", () => ({ startDirectProxy }));

describe("DeepSeek Router plugin", () => {
  beforeEach(() => {
    vi.resetModules();
    startDirectProxy.mockClear();
    delete process.env.DEEPSEEK_ROUTER_DISABLED;
  });

  function api() {
    return {
      pluginConfig: {
        apiKey: "test-key",
        baseUrl: "https://api.deepseek.com",
      },
      config: {},
      logger: {
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
      },
      registerProvider: vi.fn(),
      registerService: vi.fn((service) => service.start()),
    };
  }

  it("registers only deepseek-router provider and starts direct proxy", async () => {
    const mod = await import("./index.js");
    const plugin = mod.default;
    const testApi = api();

    plugin.register(testApi);
    await Promise.resolve();

    expect(testApi.registerProvider).toHaveBeenCalledWith(
      expect.objectContaining({ id: "deepseek-router", label: "DeepSeek Router" }),
    );
    expect(testApi.config).toMatchObject({
      models: {
        providers: {
          "deepseek-router": {
            api: "openai-completions",
            apiKey: "deepseek-router-proxy",
          },
        },
      },
    });
    expect(startDirectProxy).toHaveBeenCalledWith(
      expect.objectContaining({
        apiKey: "test-key",
        baseUrl: "https://api.deepseek.com",
      }),
    );
  });

  it("honors DEEPSEEK_ROUTER_DISABLED", async () => {
    process.env.DEEPSEEK_ROUTER_DISABLED = "true";
    const mod = await import("./index.js");
    const testApi = api();

    mod.default.register(testApi);

    expect(testApi.registerProvider).not.toHaveBeenCalled();
    expect(startDirectProxy).not.toHaveBeenCalled();
  });
});
```

- [ ] **步骤 2：运行测试确认失败**

运行：

```bash
npx vitest run src/index.lifecycle.test.ts
```

预期：FAIL，入口仍注册 BlockRun、wallet、media、web search 等旧路径。

- [ ] **步骤 3：重写 Provider**

将 `src/provider.ts` 改为：

```ts
import type { ProviderPlugin } from "./types.js";
import { getRouterPort } from "./config.js";
import { buildProviderModels } from "./models.js";
import type { DirectProxyHandle } from "./direct-proxy.js";

let activeProxy: DirectProxyHandle | null = null;

export function setActiveProxy(proxy: DirectProxyHandle | null): void {
  activeProxy = proxy;
}

export function getActiveProxy(): DirectProxyHandle | null {
  return activeProxy;
}

export const deepSeekRouterProvider: ProviderPlugin = {
  id: "deepseek-router",
  label: "DeepSeek Router",
  docsPath: "https://api.deepseek.com",
  aliases: ["deepseek"],
  envVars: ["DEEPSEEK_API_KEY", "DEEPSEEK_BASE_URL"],
  get models() {
    const baseUrl = activeProxy?.baseUrl ?? `http://127.0.0.1:${getRouterPort()}`;
    return buildProviderModels(baseUrl);
  },
  auth: [],
};
```

注意：这里的 `envVars` 只能包含 DeepSeek API 配置，不能出现钱包、x402、USDC、BlockRun。

- [ ] **步骤 4：重写插件入口**

将 `src/index.ts` 改为最小 DeepSeek Router 插件：

```ts
import { resolveDeepSeekConfig } from "./config.js";
import { startDirectProxy } from "./direct-proxy.js";
import { buildProviderModels, VISIBLE_OPENCLAW_MODELS } from "./models.js";
import { deepSeekRouterProvider, setActiveProxy } from "./provider.js";
import type { ModelProviderConfig, OpenClawConfig, PluginLogger } from "./types.js";
import { VERSION } from "./version.js";

type OpenClawPluginApi = {
  pluginConfig?: Record<string, unknown>;
  config: OpenClawConfig;
  logger: PluginLogger;
  registerProvider: (provider: typeof deepSeekRouterProvider) => void;
  registerService?: (service: { id: string; start: () => void | Promise<void> }) => void;
};

function ensureProviders(config: OpenClawConfig): Record<string, ModelProviderConfig> {
  if (!config.models) config.models = { providers: {} };
  if (!config.models.providers) config.models.providers = {};
  return config.models.providers;
}

export function injectModelsConfig(logger?: Pick<PluginLogger, "info">): void {
  const providers = ensureProviders((globalThis as { __openclawConfig?: OpenClawConfig }).__openclawConfig ?? {});
  const cfg = resolveDeepSeekConfig();
  providers["deepseek-router"] = {
    ...buildProviderModels(`http://127.0.0.1:${cfg.port}`),
    apiKey: "deepseek-router-proxy",
  };
  logger?.info?.("DeepSeek Router provider config prepared");
}

function applyRuntimeConfig(api: OpenClawPluginApi, port: number): void {
  const providers = ensureProviders(api.config);
  providers["deepseek-router"] = {
    baseUrl: `http://127.0.0.1:${port}/v1`,
    api: "openai-completions",
    apiKey: "deepseek-router-proxy",
    models: VISIBLE_OPENCLAW_MODELS,
  };
}

const plugin = {
  id: "clawrouter",
  name: "DeepSeek Router",
  description: "DeepSeek-only local smart router",
  version: VERSION,

  register(api: OpenClawPluginApi) {
    if (
      process.env.DEEPSEEK_ROUTER_DISABLED === "true" ||
      process.env.DEEPSEEK_ROUTER_DISABLED === "1"
    ) {
      api.logger.info("DeepSeek Router disabled (DEEPSEEK_ROUTER_DISABLED=true)");
      return;
    }

    const cfg = resolveDeepSeekConfig(api.pluginConfig as Parameters<typeof resolveDeepSeekConfig>[0]);
    api.registerProvider(deepSeekRouterProvider);
    applyRuntimeConfig(api, cfg.port);

    const start = async () => {
      const proxy = await startDirectProxy({
        ...cfg,
        onReady: (port) => api.logger.info(`DeepSeek Router proxy listening on port ${port}`),
        onError: (error) => api.logger.error(`DeepSeek Router proxy error: ${error.message}`),
        onRouted: ({ model, routed, fallback }) =>
          api.logger.info(
            `DeepSeek Router selected ${model} (routed=${routed}, fallback=${fallback})`,
          ),
      });
      setActiveProxy(proxy);
    };

    if (api.registerService) {
      api.registerService({ id: "deepseek-router-proxy", start });
    } else {
      void start();
    }
  },
};

export default plugin;
export { deepSeekRouterProvider };
```

如果 TypeScript 对 `injectModelsConfig()` 的全局配置写法不满意，实现时改成只用于 CLI setup 的 `writeOpenClawConfig()` 辅助函数；不要重新引入 auth profile 或钱包路径。

- [ ] **步骤 5：运行测试验证通过**

运行：

```bash
npx vitest run src/index.lifecycle.test.ts
```

预期：PASS。

- [ ] **步骤 6：Commit**

运行：

```bash
git add src/provider.ts src/index.ts src/index.lifecycle.test.ts
git commit -m "refactor: register deepseek router plugin"
```

---

### 任务 6：重写 CLI 为 DeepSeek-only

**文件：**
- 修改：`src/cli.ts`
- 创建：`src/cli.test.ts`
- 测试：`src/cli.test.ts`

- [ ] **步骤 1：编写失败测试**

创建 `src/cli.test.ts`：

```ts
import { describe, expect, it } from "vitest";

import { parseArgs } from "./cli.js";

describe("DeepSeek Router CLI args", () => {
  it("supports only slim commands", () => {
    expect(parseArgs(["--version"]).version).toBe(true);
    expect(parseArgs(["--help"]).help).toBe(true);
    expect(parseArgs(["models"]).queryModels).toBe(true);
    expect(parseArgs(["status"]).queryStatus).toBe(true);
    expect(parseArgs(["setup"]).setup).toBe(true);
    expect(parseArgs(["--port", "9999"]).port).toBe(9999);
  });

  it("does not expose wallet or partner commands", () => {
    expect(parseArgs(["wallet"]).unknown).toEqual(["wallet"]);
    expect(parseArgs(["chain", "solana"]).unknown).toEqual(["chain", "solana"]);
    expect(parseArgs(["partners"]).unknown).toEqual(["partners"]);
    expect(parseArgs(["doctor"]).unknown).toEqual(["doctor"]);
  });
});
```

- [ ] **步骤 2：运行测试确认失败**

运行：

```bash
npx vitest run src/cli.test.ts
```

预期：FAIL，`parseArgs` 未导出且旧命令仍存在。

- [ ] **步骤 3：重写 CLI**

将 `src/cli.ts` 改为：

```ts
#!/usr/bin/env node
import { resolveDeepSeekConfig } from "./config.js";
import { startDirectProxy } from "./direct-proxy.js";
import { VERSION } from "./version.js";

export type CliArgs = {
  version: boolean;
  help: boolean;
  queryStatus: boolean;
  queryModels: boolean;
  setup: boolean;
  port?: number;
  unknown: string[];
};

export function parseArgs(args: string[]): CliArgs {
  const result: CliArgs = {
    version: false,
    help: false,
    queryStatus: false,
    queryModels: false,
    setup: false,
    unknown: [],
  };

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--version" || arg === "-v") result.version = true;
    else if (arg === "--help" || arg === "-h") result.help = true;
    else if (arg === "status") result.queryStatus = true;
    else if (arg === "models") result.queryModels = true;
    else if (arg === "setup") result.setup = true;
    else if (arg === "--port" && args[i + 1]) {
      result.port = Number.parseInt(args[i + 1], 10);
      i++;
    } else {
      result.unknown.push(arg);
    }
  }
  return result;
}

function printHelp(): void {
  const cfg = resolveDeepSeekConfig();
  console.log(`
DeepSeek Router v${VERSION}

Usage:
  clawrouter [--port <number>]
  clawrouter status
  clawrouter models
  clawrouter setup

Options:
  --version, -v     Show version number
  --help, -h        Show help
  --port <number>   Local proxy port (default: ${cfg.port})

Environment Variables:
  DEEPSEEK_API_KEY          Upstream API key
  DEEPSEEK_BASE_URL         Upstream base URL (default: https://api.deepseek.com)
  DEEPSEEK_ROUTER_PORT      Local proxy port
  DEEPSEEK_ROUTER_HEADERS   JSON object of custom upstream headers
`);
}

async function queryProxy(path: string, port: number): Promise<unknown> {
  const res = await fetch(`http://127.0.0.1:${port}${path}`);
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${await res.text()}`);
  return res.json();
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  if (args.version) {
    console.log(VERSION);
    return;
  }
  if (args.help) {
    printHelp();
    return;
  }
  if (args.unknown.length > 0) {
    console.error(`Unsupported command: ${args.unknown.join(" ")}`);
    process.exit(1);
  }

  const cfg = resolveDeepSeekConfig({ port: args.port });

  if (args.queryStatus) {
    console.log(JSON.stringify(await queryProxy("/health", cfg.port), null, 2));
    return;
  }
  if (args.queryModels) {
    console.log(JSON.stringify(await queryProxy("/v1/models", cfg.port), null, 2));
    return;
  }
  if (args.setup) {
    const { injectModelsConfig } = await import("./index.js");
    injectModelsConfig({ info: (message) => console.log(message) });
    console.log("DeepSeek Router setup complete. Restart OpenClaw gateway to load it.");
    return;
  }

  const proxy = await startDirectProxy({
    ...cfg,
    onReady: (port) => console.log(`DeepSeek Router listening on http://127.0.0.1:${port}`),
    onError: (error) => console.error(`DeepSeek Router error: ${error.message}`),
  });

  const shutdown = async () => {
    await proxy.close();
    process.exit(0);
  };
  process.on("SIGINT", () => void shutdown());
  process.on("SIGTERM", () => void shutdown());
}

void main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
```

- [ ] **步骤 4：运行测试验证通过**

运行：

```bash
npx vitest run src/cli.test.ts
```

预期：PASS。

- [ ] **步骤 5：Commit**

运行：

```bash
git add src/cli.ts src/cli.test.ts
git commit -m "refactor: slim cli for deepseek router"
```

---

### 任务 7：删除钱包、支付、BlockRun 聚合和媒体/Partner 源码

**文件：**
- 删除：`src/auth.ts`
- 删除：`src/wallet.ts`
- 删除：`src/balance.ts`
- 删除：`src/solana-balance.ts`
- 删除：`src/payment-preauth.ts`
- 删除：`src/doctor.ts`
- 删除：`src/partners/index.ts`
- 删除：`src/partners/registry.ts`
- 删除：`src/partners/tools.ts`
- 删除：`src/web-search-provider.ts`
- 删除：`src/mcp-config.ts`
- 删除：`src/exclude-models.ts`
- 删除：`src/report.ts`
- 删除：`src/stats.ts`
- 删除：`src/spend-control.ts`
- 修改：`src/types.ts`
- 测试：`npm run typecheck`

- [ ] **步骤 1：删除旧源码**

运行：

```bash
rm src/auth.ts src/wallet.ts src/balance.ts src/solana-balance.ts src/payment-preauth.ts src/doctor.ts src/web-search-provider.ts src/mcp-config.ts src/exclude-models.ts src/report.ts src/stats.ts src/spend-control.ts
rm -r src/partners
```

预期：命令成功。

- [ ] **步骤 2：瘦身类型文件**

在 `src/types.ts` 中删除 Image/Music/Video generation provider 类型，只保留：

```ts
export type ModelApi =
  | "openai-completions"
  | "openai-responses"
  | "anthropic-messages"
  | "google-generative-ai"
  | "github-copilot"
  | "bedrock-converse-stream";

export type ModelDefinitionConfig = {
  id: string;
  name: string;
  api?: ModelApi;
  reasoning: boolean;
  input: Array<"text" | "image">;
  cost: {
    input: number;
    output: number;
    cacheRead: number;
    cacheWrite: number;
  };
  contextWindow: number;
  maxTokens: number;
  headers?: Record<string, string>;
};

export type ModelProviderConfig = {
  baseUrl: string;
  apiKey?: string;
  api?: ModelApi;
  headers?: Record<string, string>;
  authHeader?: boolean;
  models: ModelDefinitionConfig[];
};

export type OpenClawConfig = Record<string, unknown> & {
  models?: { providers?: Record<string, ModelProviderConfig> };
  agents?: Record<string, unknown>;
  tools?: Record<string, unknown>;
};

export type AuthProfileCredential = {
  apiKey?: string;
  type?: string;
  [key: string]: unknown;
};

export type ProviderAuthResult = {
  profiles: Array<{ profileId: string; credential: AuthProfileCredential }>;
  configPatch?: Record<string, unknown>;
  defaultModel?: string;
  notes?: string[];
};

export type ProviderAuthContext = {
  config: Record<string, unknown>;
  agentDir?: string;
  workspaceDir?: string;
  prompter: {
    text: (opts: {
      message: string;
      validate?: (value: string) => string | undefined;
    }) => Promise<string | symbol>;
    note: (message: string) => void;
    progress: (message: string) => { stop: (message?: string) => void };
  };
  runtime: { log: (message: string) => void };
  isRemote: boolean;
  openUrl: (url: string) => Promise<void>;
};

export type ProviderAuthMethod = {
  id: string;
  label: string;
  hint?: string;
  kind: "oauth" | "api_key" | "token" | "device_code" | "custom";
  run: (ctx: ProviderAuthContext) => Promise<ProviderAuthResult>;
};

export type ProviderPlugin = {
  id: string;
  label: string;
  docsPath?: string;
  aliases?: string[];
  envVars?: string[];
  models?: ModelProviderConfig;
  auth: ProviderAuthMethod[];
  formatApiKey?: (cred: AuthProfileCredential) => string;
};

export type PluginLogger = {
  debug?: (message: string) => void;
  info: (message: string) => void;
  warn: (message: string) => void;
  error: (message: string) => void;
};
```

- [ ] **步骤 3：扫描残留导入**

运行：

```bash
rg -n "from \"\\./(auth|wallet|balance|solana-balance|payment-preauth|doctor|web-search-provider|mcp-config|exclude-models|report|stats|spend-control|partners)" src
```

预期：无输出。

- [ ] **步骤 4：运行类型检查**

运行：

```bash
npm run typecheck
```

预期：可能失败于旧测试仍引用被删除文件；如果是这样，继续任务 8 删除旧测试后再重新验证。不能为了通过而重新引入钱包或支付文件。

- [ ] **步骤 5：Commit**

运行：

```bash
git add src
git commit -m "refactor: remove wallet payment and aggregation modules"
```

---

### 任务 8：删除旧测试并补齐 DeepSeek 清理测试

**文件：**
- 删除：`src/x402-sdk.test.ts`
- 删除：`src/wallet.test.ts`
- 删除：`src/spend-control.test.ts`
- 删除：`src/mcp-config.test.ts`
- 删除：`src/web-search-provider.test.ts`
- 删除：`src/proxy.blockrun-exa.test.ts`
- 删除：`src/proxy.cost.test.ts`
- 删除：`src/proxy.debrand.test.ts`
- 删除：`src/proxy.degraded-response.test.ts`
- 删除：`src/proxy.image-download.test.ts`
- 删除：`src/proxy.modal-sandbox.test.ts`
- 删除：`src/proxy.multiturn-thinking.test.ts`
- 删除：`src/proxy.payment-chain-reuse.test.ts`
- 删除：`src/proxy.solana-resilience.test.ts`
- 删除：`src/proxy.tool-forwarding.test.ts`
- 删除：`src/proxy.session-pinning.test.ts`
- 删除：`src/proxy.models-endpoint.test.ts`
- 删除：`src/exclude-models.test.ts`
- 删除：`src/exclude-models.integration.test.ts`
- 删除或重写：`src/top-models.test.ts`
- 创建：`src/deepseek-cleanup.test.ts`
- 测试：`src/deepseek-cleanup.test.ts`

- [ ] **步骤 1：删除旧测试文件**

运行：

```bash
rm src/x402-sdk.test.ts src/wallet.test.ts src/spend-control.test.ts src/mcp-config.test.ts src/web-search-provider.test.ts
rm src/proxy.blockrun-exa.test.ts src/proxy.cost.test.ts src/proxy.debrand.test.ts src/proxy.degraded-response.test.ts src/proxy.image-download.test.ts src/proxy.modal-sandbox.test.ts src/proxy.multiturn-thinking.test.ts src/proxy.payment-chain-reuse.test.ts src/proxy.solana-resilience.test.ts src/proxy.tool-forwarding.test.ts src/proxy.session-pinning.test.ts src/proxy.models-endpoint.test.ts
rm src/exclude-models.test.ts src/exclude-models.integration.test.ts src/top-models.test.ts
```

预期：命令成功。如果某个文件已被前序任务删除，记录并继续。

- [ ] **步骤 2：编写清理测试**

创建 `src/deepseek-cleanup.test.ts`：

```ts
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const RUNTIME_FILES = [
  "src/index.ts",
  "src/provider.ts",
  "src/direct-proxy.ts",
  "src/models.ts",
  "src/config.ts",
  "src/cli.ts",
  "src/types.ts",
];

describe("DeepSeek-only cleanup", () => {
  it("runtime entry files do not mention wallet or x402 concepts", () => {
    const forbidden = /\b(x402|USDC|wallet|Base \(EVM\)|Solana|BlockRun API|blockrun-exa)\b/i;
    for (const file of RUNTIME_FILES) {
      const text = readFileSync(join(process.cwd(), file), "utf8");
      expect(text, file).not.toMatch(forbidden);
    }
  });

  it("package metadata does not advertise payment features", () => {
    const pkg = readFileSync(join(process.cwd(), "package.json"), "utf8");
    expect(pkg).not.toMatch(/\b(x402|USDC|wallet|solana|viem)\b/i);
  });
});
```

- [ ] **步骤 3：运行清理测试确认状态**

运行：

```bash
npx vitest run src/deepseek-cleanup.test.ts
```

预期：FAIL，因为 `package.json` 仍有旧依赖和旧文案。任务 9 会修复。

- [ ] **步骤 4：Commit**

运行：

```bash
git add src
git commit -m "test: remove legacy payment tests"
```

---

### 任务 9：清理 package 元数据和依赖锁

**文件：**
- 修改：`package.json`
- 修改：`package-lock.json`
- 测试：`src/deepseek-cleanup.test.ts`

- [ ] **步骤 1：修改 package.json**

将 `package.json` 的 description、keywords、dependencies 改为 DeepSeek-only。关键字段应类似：

```json
{
  "name": "@blockrun/clawrouter",
  "description": "DeepSeek-only local smart router for OpenClaw agents.",
  "keywords": [
    "llm",
    "router",
    "smart-routing",
    "ai",
    "openclaw",
    "deepseek",
    "openai-compatible"
  ],
  "dependencies": {}
}
```

保留 `name`、`version`、`bin`、`openclaw`、`exports`、`peerDependencies`、`devDependencies`、`engines`。删除依赖：

- `@scure/bip32`
- `@scure/bip39`
- `@solana/kit`
- `@x402/core`
- `@x402/evm`
- `@x402/fetch`
- `@x402/svm`
- `viem`

- [ ] **步骤 2：更新 lockfile**

运行：

```bash
npm install --package-lock-only
```

预期：`package-lock.json` 更新，删除上述依赖树。

- [ ] **步骤 3：运行清理测试**

运行：

```bash
npx vitest run src/deepseek-cleanup.test.ts
```

预期：PASS。

- [ ] **步骤 4：运行安装依赖一致性检查**

运行：

```bash
npm install --package-lock-only --ignore-scripts
npm run typecheck
```

预期：`npm install --package-lock-only --ignore-scripts` 成功；`typecheck` 如果仍因 README 或旧测试无关内容失败，记录具体文件并在后续任务处理。不能重新加入钱包/支付依赖。

- [ ] **步骤 5：Commit**

运行：

```bash
git add package.json package-lock.json src/deepseek-cleanup.test.ts
git commit -m "chore: remove payment dependencies"
```

---

### 任务 10：重写 README 为 DeepSeek Router 文档

**文件：**
- 修改：`README.md`
- 测试：`src/deepseek-cleanup.test.ts`

- [ ] **步骤 1：重写 README**

将 `README.md` 改为精简文档，必须包含：

```md
# ClawRouter DeepSeek Router

DeepSeek-only local smart router for OpenClaw agents. The npm package name remains `@blockrun/clawrouter`, but this branch runs as a direct DeepSeek-compatible router.

## Models

- `auto`
- `deepseek-v4-flash`
- `deepseek-v4-pro`

## Configuration

```bash
export DEEPSEEK_API_KEY=sk-your-deepseek-key
export DEEPSEEK_BASE_URL=https://api.deepseek.com
export DEEPSEEK_ROUTER_PORT=8402
```

Optional custom headers:

```bash
export DEEPSEEK_ROUTER_HEADERS='{"X-Team":"alpha"}'
```

## Usage

```bash
npm install -g @blockrun/clawrouter
clawrouter --port 8402
```

OpenAI-compatible client:

```python
from openai import OpenAI

client = OpenAI(base_url="http://127.0.0.1:8402/v1", api_key="local")
response = client.chat.completions.create(
    model="auto",
    messages=[{"role": "user", "content": "hello"}],
)
```

## OpenClaw

Run:

```bash
clawrouter setup
```

Then select `auto`, `deepseek-v4-flash`, or `deepseek-v4-pro`.
```

README 中不得出现 x402、USDC、wallet、Base、Solana、BlockRun 聚合、图片生成、视频生成、音乐生成、Partner APIs 等旧能力描述。

- [ ] **步骤 2：扩展清理测试覆盖 README**

修改 `src/deepseek-cleanup.test.ts`，加入 README 检查：

```ts
it("README does not advertise removed payment or aggregation features", () => {
  const readme = readFileSync(join(process.cwd(), "README.md"), "utf8");
  expect(readme).not.toMatch(/\b(x402|USDC|wallet|Base|Solana|Partner APIs|imagegen|videogen)\b/i);
});
```

- [ ] **步骤 3：运行清理测试**

运行：

```bash
npx vitest run src/deepseek-cleanup.test.ts
```

预期：PASS。

- [ ] **步骤 4：Commit**

运行：

```bash
git add README.md src/deepseek-cleanup.test.ts
git commit -m "docs: document deepseek router mode"
```

---

### 任务 11：全量验证和残留扫描

**文件：**
- 可能修改：前序任务遗漏的 import、测试或文案。
- 测试：全仓库验证命令。

- [ ] **步骤 1：运行残留扫描**

运行：

```bash
rg -n "x402|USDC|wallet|BlockRun API|blockrun-exa|Base|Solana|@x402|viem|@solana|@scure" src package.json README.md
```

预期：无输出。允许 `@blockrun/clawrouter` 包名保留；如果扫描匹配包名中的 `blockrun`，改用更精确的扫描：

```bash
rg -n "x402|USDC|wallet|BlockRun API|blockrun-exa|Base|Solana|@x402|viem|@solana|@scure" src package.json README.md
```

如有输出，删除或改写对应运行时代码/文案。不要把旧逻辑移到注释里。

- [ ] **步骤 2：运行单元测试**

运行：

```bash
npm test
```

预期：PASS。若失败，优先删除或重写仍测试旧能力的测试；只有 DeepSeek Router 规格内的能力需要修复实现。

- [ ] **步骤 3：运行类型检查**

运行：

```bash
npm run typecheck
```

预期：PASS。

- [ ] **步骤 4：运行构建**

运行：

```bash
npm run build
```

预期：PASS，`dist/` 成功生成。

- [ ] **步骤 5：运行 lint**

运行：

```bash
npm run lint
```

预期：PASS。

- [ ] **步骤 6：本地代理冒烟测试**

运行：

```bash
npm run build
DEEPSEEK_API_KEY=test-key node dist/cli.js --port 18402 > /tmp/deepseek-router.log 2>&1 &
PID=$!
sleep 2
curl -s http://127.0.0.1:18402/health
curl -s http://127.0.0.1:18402/v1/models
kill $PID
```

预期：

- `/health` 返回 JSON，包含 `"status":"ok"` 和 `"provider":"deepseek-router"`。
- `/v1/models` 只返回 `auto`、`deepseek-v4-flash`、`deepseek-v4-pro`。

- [ ] **步骤 7：最终 Commit**

如果前面修复了遗漏：

```bash
git add .
git commit -m "test: verify deepseek router cleanup"
```

如果没有遗漏变更：

```bash
git status --short
```

预期只剩用户原有未跟踪文件：

```text
?? AGENTS.md
?? clawrouter-routing-provider-analysis.md
```

---

## 规格覆盖自检

- 新 Git 开发分支：任务 0。
- DeepSeek-only 三模型 Provider：任务 1、任务 5。
- 可配置 `baseUrl`、API Key、headers、port、Session Pinning：任务 2、任务 4。
- 只在 Flash/Pro 之间路由：任务 3、任务 4。
- Pro 不自动降级到 Flash：任务 4。
- 钱包/x402/USDC/Base/Solana 完全删除：任务 7、任务 8、任务 9、任务 11。
- BlockRun 聚合、Partner、媒体、Web Search 删除：任务 7、任务 8、任务 10、任务 11。
- README 中文规格要求的外部使用方式：任务 10。
- 完成前验证命令：任务 11。
