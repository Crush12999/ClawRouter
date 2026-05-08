import { R as RoutingConfig, a as RouterOptions, b as RoutingDecision, P as ProviderPlugin, M as ModelProviderConfig, O as OpenClawPluginDefinition } from './direct-proxy-CE_Dh6J4.js';
export { c as MODEL_ALIASES, d as OPENCLAW_MODELS, T as Tier, e as buildProviderModels, f as calculateModelCost, g as getActivePromoPrice, h as getAgenticModels, i as getFallbackChain, j as getFallbackChainFiltered, k as getModelContextWindow, l as getModelPricing, m as getRouterPort, n as isAgenticModel, o as isReasoningModel, r as resolveDeepSeekConfig, p as resolveModelAlias, s as startDirectProxy, q as supportsToolCalling, t as supportsVision, v as validateModelId } from './direct-proxy-CE_Dh6J4.js';

/**
 * Default Routing Config
 *
 * All routing parameters as a TypeScript constant.
 * Operators override via openclaw.yaml plugin config.
 *
 * Scoring uses 14 weighted dimensions with sigmoid confidence calibration.
 */

declare const DEFAULT_ROUTING_CONFIG: RoutingConfig;

/**
 * Smart Router Entry Point
 *
 * Classifies requests and routes to the cheapest capable model.
 * Delegates to pluggable RouterStrategy (default: RulesStrategy, <1ms).
 */

/**
 * Route a request to the cheapest capable model.
 * Delegates to the registered "rules" strategy by default.
 */
declare function route(prompt: string, systemPrompt: string | undefined, maxOutputTokens: number, options: RouterOptions): RoutingDecision;

declare const deepSeekRouterProvider: ProviderPlugin;

type InfoLogger = {
    info: (message: string) => void;
};
declare function buildDeepSeekProviderConfig(port?: number): ModelProviderConfig;
declare function injectModelsConfig(logger?: InfoLogger): ModelProviderConfig;
declare const plugin: OpenClawPluginDefinition;

export { DEFAULT_ROUTING_CONFIG, RoutingConfig, RoutingDecision, buildDeepSeekProviderConfig, deepSeekRouterProvider, plugin as default, injectModelsConfig, route };
