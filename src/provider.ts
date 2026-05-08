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
    return buildProviderModels(
      activeProxy?.baseUrl ?? `http://127.0.0.1:${getRouterPort()}`,
    );
  },
  auth: [],
};

// Temporary compatibility until old imports are removed.
export const blockrunProvider = deepSeekRouterProvider;
