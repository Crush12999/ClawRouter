import { afterEach, describe, expect, it, vi } from "vitest";

import type { OpenClawPluginService } from "./types.js";

type TestApi = import("./types.js").OpenClawPluginApi & {
  registerProvider: ReturnType<typeof vi.fn>;
  registerImageGenerationProvider: ReturnType<typeof vi.fn>;
  registerMusicGenerationProvider: ReturnType<typeof vi.fn>;
  registerVideoGenerationProvider: ReturnType<typeof vi.fn>;
  registerWebSearchProvider: ReturnType<typeof vi.fn>;
  registerService: ReturnType<typeof vi.fn>;
};

const visibleModels = [
  { id: "auto", name: "Auto" },
  { id: "deepseek-v4-flash", name: "DeepSeek V4 Flash" },
  { id: "deepseek-v4-pro", name: "DeepSeek V4 Pro" },
];

function createApi(pluginConfig: Record<string, unknown> = {}): TestApi {
  return {
    id: "test",
    name: "test",
    source: "local",
    config: {},
    pluginConfig,
    logger: {
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
    },
    registerProvider: vi.fn(),
    registerImageGenerationProvider: vi.fn(),
    registerMusicGenerationProvider: vi.fn(),
    registerVideoGenerationProvider: vi.fn(),
    registerWebSearchProvider: vi.fn(),
    registerTool: vi.fn(),
    registerHook: vi.fn(),
    registerHttpRoute: vi.fn(),
    registerService: vi.fn(),
    registerCommand: vi.fn(),
    resolvePath: vi.fn((input: string) => input),
    on: vi.fn(),
  } as unknown as TestApi;
}

function firstRegisteredService(api: TestApi): OpenClawPluginService {
  const service = api.registerService.mock.calls[0]?.[0] as OpenClawPluginService | undefined;
  if (!service) {
    throw new Error("Expected registerService to be called");
  }
  return service;
}

function firstMockArg<T>(mock: ReturnType<typeof vi.fn>): T {
  const arg = mock.mock.calls[0]?.[0] as T | undefined;
  if (arg === undefined) {
    throw new Error("Expected mock to be called");
  }
  return arg;
}

describe("plugin lifecycle", () => {
  afterEach(() => {
    vi.resetModules();
    vi.doUnmock("./provider.js");
    vi.doUnmock("./direct-proxy.js");
    vi.doUnmock("./config.js");
    vi.doUnmock("./models.js");
    vi.unstubAllEnvs();
    vi.clearAllMocks();
  });

  it("registers only the deepseek-router provider and injects runtime model config", async () => {
    const startDirectProxy = vi.fn(async () => ({
      port: 19191,
      baseUrl: "http://127.0.0.1:19191",
      close: vi.fn(),
    }));

    vi.doMock("./direct-proxy.js", () => ({ startDirectProxy }));
    vi.doMock("./config.js", () => ({
      resolveDeepSeekConfig: vi.fn(() => ({
        apiKey: "cfg-key",
        baseUrl: "https://deepseek.test",
        headers: {},
        port: 19191,
        defaultModel: "auto",
        sessionPinning: true,
      })),
    }));
    vi.doMock("./models.js", () => ({
      VISIBLE_OPENCLAW_MODELS: visibleModels,
      buildProviderModels: vi.fn((baseUrl: string) => ({
        baseUrl: baseUrl.endsWith("/v1") ? baseUrl : `${baseUrl}/v1`,
        api: "openai-completions",
        models: visibleModels,
      })),
    }));

    const { default: plugin } = await import("./index.js");
    const api = createApi({ apiKey: "cfg-key", baseUrl: "https://deepseek.test" });

    await plugin.register?.(api);

    expect(api.registerProvider).toHaveBeenCalledTimes(1);
    expect(firstMockArg(api.registerProvider)).toMatchObject({
      id: "deepseek-router",
      label: "DeepSeek Router",
    });
    expect(api.config.models?.providers?.["deepseek-router"]).toEqual({
      baseUrl: "http://127.0.0.1:19191/v1",
      api: "openai-completions",
      apiKey: "deepseek-router-proxy",
      models: visibleModels,
    });
    expect(api.registerImageGenerationProvider).not.toHaveBeenCalled();
    expect(api.registerMusicGenerationProvider).not.toHaveBeenCalled();
    expect(api.registerVideoGenerationProvider).not.toHaveBeenCalled();
    expect(api.registerWebSearchProvider).not.toHaveBeenCalled();
  });

  it("starts the direct proxy with apiKey and baseUrl from pluginConfig", async () => {
    const handle = {
      port: 19192,
      baseUrl: "http://127.0.0.1:19192",
      close: vi.fn(),
    };
    const startDirectProxy = vi.fn(async () => handle);
    const setActiveProxy = vi.fn();

    vi.doMock("./provider.js", () => ({
      deepSeekRouterProvider: { id: "deepseek-router", auth: [] },
      setActiveProxy,
    }));
    vi.doMock("./direct-proxy.js", () => ({ startDirectProxy }));
    vi.doMock("./config.js", () => ({
      resolveDeepSeekConfig: vi.fn((input: Record<string, unknown>) => ({
        ...input,
        headers: {},
        port: 19192,
        defaultModel: "auto",
        sessionPinning: true,
      })),
    }));
    vi.doMock("./models.js", () => ({
      VISIBLE_OPENCLAW_MODELS: visibleModels,
    }));

    const { default: plugin } = await import("./index.js");
    const api = createApi({
      apiKey: "plugin-key",
      baseUrl: "https://api.deepseek.example",
    });

    await plugin.register?.(api);
    await firstRegisteredService(api).start();

    expect(startDirectProxy).toHaveBeenCalledTimes(1);
    expect(firstMockArg(startDirectProxy)).toMatchObject({
      apiKey: "plugin-key",
      baseUrl: "https://api.deepseek.example",
      port: 19192,
    });
    expect(setActiveProxy).toHaveBeenCalledWith(handle);
  });

  it("does not register providers or start proxy when disabled", async () => {
    vi.stubEnv("DEEPSEEK_ROUTER_DISABLED", "true");
    const startDirectProxy = vi.fn();

    vi.doMock("./direct-proxy.js", () => ({ startDirectProxy }));

    const { default: plugin } = await import("./index.js");
    const api = createApi({ apiKey: "plugin-key" });

    await plugin.register?.(api);

    expect(api.registerProvider).not.toHaveBeenCalled();
    expect(api.registerService).not.toHaveBeenCalled();
    expect(startDirectProxy).not.toHaveBeenCalled();
    expect(api.registerImageGenerationProvider).not.toHaveBeenCalled();
    expect(api.registerMusicGenerationProvider).not.toHaveBeenCalled();
    expect(api.registerVideoGenerationProvider).not.toHaveBeenCalled();
    expect(api.registerWebSearchProvider).not.toHaveBeenCalled();
  });

  it("returns DeepSeek provider config from setup helper without claiming file writes", async () => {
    vi.doMock("./config.js", () => ({
      resolveDeepSeekConfig: vi.fn(() => ({
        apiKey: "cfg-key",
        baseUrl: "https://deepseek.test",
        headers: {},
        port: 19193,
        defaultModel: "auto",
        sessionPinning: true,
      })),
    }));
    vi.doMock("./models.js", () => ({
      VISIBLE_OPENCLAW_MODELS: visibleModels,
    }));

    const logger = { info: vi.fn() };
    const { injectModelsConfig, buildDeepSeekProviderConfig } = await import("./index.js");

    expect(buildDeepSeekProviderConfig(19194)).toEqual({
      baseUrl: "http://127.0.0.1:19194/v1",
      api: "openai-completions",
      apiKey: "deepseek-router-proxy",
      models: visibleModels,
    });
    expect(injectModelsConfig(logger)).toEqual({
      baseUrl: "http://127.0.0.1:19193/v1",
      api: "openai-completions",
      apiKey: "deepseek-router-proxy",
      models: visibleModels,
    });
    expect(logger.info).toHaveBeenCalledWith(
      "DeepSeek Router runtime config is injected during plugin registration; CLI setup will be handled by the new CLI path.",
    );
    const legacyAccountTerm = ["wal", "let"].join("");
    const legacyPaymentTerm = ["x", "402"].join("");
    expect(logger.info.mock.calls.map((call) => call[0]).join("\n")).not.toMatch(
      new RegExp(
        `auth profile|authentication profile|${legacyAccountTerm}|${legacyPaymentTerm}`,
        "i",
      ),
    );
  });

  it("does not expose a legacy auth profile injection API", async () => {
    const exports = await import("./index.js");
    const legacyInjectionExport = ["inject", "Auth", "Profile"].join("");

    expect(legacyInjectionExport in exports).toBe(false);
  });

  it("logs direct proxy startup failures when registerService is unavailable", async () => {
    const startDirectProxy = vi.fn(async () => {
      throw new Error("proxy boom");
    });

    vi.doMock("./direct-proxy.js", () => ({ startDirectProxy }));
    vi.doMock("./config.js", () => ({
      resolveDeepSeekConfig: vi.fn((input: Record<string, unknown>) => ({
        ...input,
        headers: {},
        port: 19195,
        defaultModel: "auto",
        sessionPinning: true,
      })),
    }));
    vi.doMock("./models.js", () => ({
      VISIBLE_OPENCLAW_MODELS: visibleModels,
    }));

    const { default: plugin } = await import("./index.js");
    const api = createApi({ apiKey: "plugin-key" });
    delete (api as Partial<TestApi>).registerService;

    await plugin.register?.(api);
    await Promise.resolve();
    await Promise.resolve();

    expect(startDirectProxy).toHaveBeenCalledTimes(1);
    expect(api.logger.error).toHaveBeenCalledWith(
      "DeepSeek Router proxy failed to start: proxy boom",
    );
  });

  it("provider models use router port before startup and active baseUrl after startup", async () => {
    vi.doMock("./config.js", () => ({
      getRouterPort: vi.fn(() => 19001),
    }));
    vi.doMock("./models.js", () => ({
      buildProviderModels: vi.fn((baseUrl: string) => ({
        baseUrl: baseUrl.replace(/\/+$/, "").endsWith("/v1")
          ? baseUrl.replace(/\/+$/, "")
          : `${baseUrl.replace(/\/+$/, "")}/v1`,
        api: "openai-completions",
        models: visibleModels,
      })),
    }));

    const { deepSeekRouterProvider, setActiveProxy } = await import("./provider.js");

    expect(deepSeekRouterProvider.models?.baseUrl).toBe("http://127.0.0.1:19001/v1");

    setActiveProxy({
      port: 19002,
      baseUrl: "http://127.0.0.1:19002/v1",
      close: vi.fn(),
    });

    expect(deepSeekRouterProvider.models?.baseUrl).toBe("http://127.0.0.1:19002/v1");
  });
});
