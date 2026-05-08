import type {
  ModelProviderConfig,
  OpenClawConfig,
  OpenClawPluginApi,
  OpenClawPluginDefinition,
} from "./types.js";
import { resolveDeepSeekConfig, type DeepSeekRouterConfigInput } from "./config.js";
import { startDirectProxy, type DirectProxyHandle } from "./direct-proxy.js";
import { VISIBLE_OPENCLAW_MODELS } from "./models.js";
import { deepSeekRouterProvider, setActiveProxy } from "./provider.js";
import { VERSION } from "./version.js";

type InfoLogger = { info: (message: string) => void };

let activeProxyHandle: DirectProxyHandle | null = null;

function isDisabled(): boolean {
  const value = process.env.DEEPSEEK_ROUTER_DISABLED;
  return value === "true" || value === "1";
}

export function buildDeepSeekProviderConfig(
  port = resolveDeepSeekConfig().port,
): ModelProviderConfig {
  return {
    baseUrl: `http://127.0.0.1:${port}/v1`,
    api: "openai-completions",
    apiKey: "deepseek-router-proxy",
    models: VISIBLE_OPENCLAW_MODELS,
  };
}

function injectRuntimeModelsConfig(config: OpenClawConfig, providerConfig: ModelProviderConfig): void {
  config.models ??= {};
  config.models.providers ??= {};
  config.models.providers["deepseek-router"] = providerConfig;
}

export function injectModelsConfig(logger?: InfoLogger): ModelProviderConfig {
  logger?.info(
    "DeepSeek Router runtime config is injected during plugin registration; CLI setup will be handled by the new CLI path.",
  );
  return buildDeepSeekProviderConfig();
}

export function injectAuthProfile(_logger?: InfoLogger): never {
  throw new Error("DeepSeek Router does not use auth profiles");
}

async function startProxy(api: OpenClawPluginApi, cfg: ReturnType<typeof resolveDeepSeekConfig>) {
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
        `DeepSeek Router proxy error: ${error instanceof Error ? error.message : String(error)}`,
      );
    },
    onRouted: (event) => {
      api.logger.info(
        `DeepSeek Router routed ${event.requestedModel} -> ${event.model}${
          event.fallback ? " (fallback)" : ""
        }`,
      );
    },
  });
  activeProxyHandle = proxy;
  setActiveProxy(proxy);
}

const plugin: OpenClawPluginDefinition = {
  id: "clawrouter",
  name: "DeepSeek Router",
  description: "DeepSeek-only local smart router",
  version: VERSION,

  register(api: OpenClawPluginApi) {
    if (isDisabled()) {
      api.logger.info("DeepSeek Router disabled (DEEPSEEK_ROUTER_DISABLED=true)");
      return;
    }

    const cfg = resolveDeepSeekConfig(api.pluginConfig as DeepSeekRouterConfigInput);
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
        },
      });
    } else {
      void start().catch((error: unknown) => {
        api.logger.error(
          `DeepSeek Router proxy failed to start: ${
            error instanceof Error ? error.message : String(error)
          }`,
        );
      });
    }
  },

  async deactivate() {
    if (!activeProxyHandle) return;
    await activeProxyHandle.close();
    activeProxyHandle = null;
    setActiveProxy(null);
  },
};

export default plugin;
export { deepSeekRouterProvider };
export { startDirectProxy } from "./direct-proxy.js";
export { getRouterPort, resolveDeepSeekConfig } from "./config.js";
export {
  OPENCLAW_MODELS,
  MODEL_ALIASES,
  buildProviderModels,
  getActivePromoPrice,
  isAgenticModel,
  getAgenticModels,
  resolveModelAlias,
  validateModelId,
  supportsToolCalling,
  supportsVision,
  getModelContextWindow,
  isReasoningModel,
  getModelPricing,
} from "./models.js";
export {
  route,
  DEFAULT_ROUTING_CONFIG,
  getFallbackChain,
  getFallbackChainFiltered,
  calculateModelCost,
} from "./router/index.js";
export type { RoutingDecision, RoutingConfig, Tier } from "./router/index.js";
