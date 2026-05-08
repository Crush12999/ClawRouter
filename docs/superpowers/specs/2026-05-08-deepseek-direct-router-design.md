# DeepSeek Direct Router Design

Date: 2026-05-08
Status: Draft for user review

## Goal

Create a new branch that turns ClawRouter into a slim DeepSeek-only local router while keeping the npm package name unchanged for now. The package remains `@blockrun/clawrouter`, but runtime branding, provider registration, configuration, and documentation must describe the product as a DeepSeek Router.

The new branch must remove wallet payments, x402, USDC, BlockRun aggregation, and bundled provider services from the codebase. This is a code deletion and simplification project, not a feature flag that leaves old runtime branches in place.

## Scope

Keep:

- OpenAI-compatible local HTTP proxy.
- OpenClaw provider registration and config injection.
- `/health`, `/v1/models`, and `/v1/chat/completions`.
- Streaming and non-streaming chat completion forwarding.
- Local routing between `deepseek-v4-flash` and `deepseek-v4-pro`.
- Configurable upstream `baseUrl`, API key, and custom request headers.
- Minimal in-memory session pinning.
- Basic retry fallback between the two DeepSeek models.

Remove:

- x402 payment flow and all wallet management.
- USDC, Base, Solana, balance checks, payment chain selection, and payment preauthorization.
- BlockRun upstream aggregation and BlockRun model catalog.
- Free model pool, promo pricing, budget controls, and payment-related cost/session accounting.
- Partner APIs, BlockRun web search, image generation, video generation, and music generation providers.
- Wallet, partner, image, video, and payment-specific commands.

## Architecture

### Entry Point

`src/index.ts` becomes the OpenClaw plugin entry for the DeepSeek Router. It must:

- Honor `DEEPSEEK_ROUTER_DISABLED=true`.
- Register a single DeepSeek provider.
- Inject only DeepSeek Router models into OpenClaw config.
- Start the local direct proxy in the background.
- Avoid wallet generation, payment setup, balance checks, media provider registration, partner command registration, and BlockRun web-search registration.

The package name remains unchanged, but user-facing startup logs and provider labels must use DeepSeek Router wording.

### Provider

`src/provider.ts` must define a provider with:

- `id`: `deepseek-router`
- `label`: `DeepSeek Router`
- `api`: `openai-completions`
- local `baseUrl`: `http://127.0.0.1:<port>/v1`
- models: `auto`, `deepseek-v4-flash`, `deepseek-v4-pro`

The provider must not expose wallet env vars. The OpenClaw provider `apiKey` is only a local placeholder so OpenClaw can call the local proxy; the real upstream API key is handled by the proxy.

### Direct Proxy

Create `src/direct-proxy.ts` or replace `src/proxy.ts` with a clean direct proxy. Prefer a new direct proxy first, then delete the old payment proxy once the entry point no longer imports it.

The proxy must:

- Bind to the configured local port.
- Serve `/health`.
- Serve `/v1/models` locally with only the three supported model IDs.
- Accept `/v1/chat/completions`.
- Validate the requested model.
- Resolve `auto` through the router.
- Forward to `{baseUrl}/v1/chat/completions`.
- Inject upstream authentication and custom headers.
- Preserve streaming and non-streaming response behavior.
- Return transparent upstream errors where possible.
- Add routing headers:
  - `x-deepseek-router-model`
  - `x-deepseek-router-routed`
  - `x-deepseek-router-fallback`

### Models

`src/models.ts` must become a small registry with:

- `auto`
- `deepseek-v4-flash`
- `deepseek-v4-pro`

Model metadata must include id, display name, input price, output price, context window, max output, reasoning support, and tool-calling support. Prices are routing metadata only and do not imply local payment or billing.

API-level model names are strict. Requests for old BlockRun IDs, `free/*`, `openai/*`, or unsupported provider IDs must receive HTTP 400 with a clear message listing the supported models. API request bodies must use exact IDs: `auto`, `deepseek-v4-flash`, or `deepseek-v4-pro`.

## Configuration

Configuration priority:

1. OpenClaw plugin config.
2. Environment variables.
3. Defaults.

Suggested config shape:

```ts
type DeepSeekRouterConfig = {
  baseUrl?: string;
  apiKey?: string;
  headers?: Record<string, string>;
  port?: number;
  defaultModel?: "deepseek-v4-flash" | "deepseek-v4-pro" | "auto";
  routing?: Partial<RoutingConfig>;
  requestTimeoutMs?: number;
  sessionPinning?: boolean;
};
```

Defaults:

- `baseUrl`: `https://api.deepseek.com`
- `port`: `8402`
- `defaultModel`: `auto`
- `sessionPinning`: `true`

Environment variables:

- `DEEPSEEK_API_KEY`
- `DEEPSEEK_BASE_URL`
- `DEEPSEEK_ROUTER_PORT`
- `DEEPSEEK_ROUTER_HEADERS`
- `DEEPSEEK_ROUTER_DISABLED`

Header rules:

- Add `Authorization: Bearer <apiKey>` by default when an API key is present.
- Allow custom headers from plugin config or `DEEPSEEK_ROUTER_HEADERS`.
- Permit custom `Authorization` to override the default Bearer header for compatibility with custom gateways.
- Do not forward or allow overriding hop-by-hop headers such as `host`, `content-length`, `connection`, and `transfer-encoding`.
- Ensure `content-type: application/json` when absent.

## Routing

Only two real models may be selected:

- `deepseek-v4-flash`: faster and cheaper default for ordinary requests.
- `deepseek-v4-pro`: stronger and more expensive model for complex and agentic work.

`auto` routing:

- `SIMPLE` and `STANDARD` route to flash.
- `CODE` routes to flash by default.
- Complex code, debugging, architecture, refactoring, failing tests, multi-file tasks, and tool schemas route to pro.
- `REASONING`, `COMPLEX`, long-context, and tool-calling requests route to pro.
- If the estimated context exceeds the flash safe threshold, upgrade to pro.
- If the request exceeds both models' context limits, forward to pro and let the upstream return the authoritative error.

Explicit model requests:

- `deepseek-v4-flash` and `deepseek-v4-pro` are respected.
- Explicit unsupported models return HTTP 400.
- Explicit model requests bypass session pinning.

## Session Pinning

Keep a minimal in-memory session pinning mechanism:

- Enabled by default.
- Applies only to `auto` routing.
- If a session first routes to flash, later requests may remain flash or upgrade to pro.
- Once a session routes to pro, later `auto` requests in the same session stay on pro.
- Explicit flash or pro requests bypass the pin.
- Pin state is in memory only and is not persisted.

Do not keep old session journal, cost accumulation, budget control, or payment-aware session logic.

Session ID source must follow the existing direction: prefer request headers, and use a short-lived content-derived key when no explicit session header exists.

## Fallback

Fallback is restricted to the two DeepSeek models:

- Routed or explicit flash may fallback to pro on retryable upstream failures.
- Routed or explicit pro must not automatically downgrade to flash.
- Pro failures must return the upstream error. There is no automatic pro-to-flash downgrade in this design.
- Fallback must set `x-deepseek-router-fallback: true` and report the actual model in `x-deepseek-router-model`.

Retryable errors include network failures, upstream 429, and upstream 5xx responses. Non-retryable validation/auth errors should be returned directly.

## Deletion Plan

Delete or rewrite wallet/payment files:

- `src/auth.ts`
- `src/wallet.ts`
- `src/balance.ts`
- `src/solana-balance.ts`
- `src/payment-preauth.ts`

Delete or remove from runtime:

- `src/partners/*`
- `src/web-search-provider.ts`
- image, video, and music provider builders and commands in `src/index.ts`
- wallet, partner, image, video, payment, and balance command handlers
- BlockRun-specific model aliases and model catalog entries
- free model fallback and NVIDIA/free model logic
- x402 payment hooks and payment error transforms
- Base/Solana chain switching logic

Remove dependencies that only support deleted behavior:

- `@x402/core`
- `@x402/evm`
- `@x402/fetch`
- `@x402/svm`
- `viem`
- `@solana/kit`
- `@scure/bip32`
- `@scure/bip39`

Keep shared utilities only if still used after the direct proxy rewrite. Otherwise delete their imports and tests as part of the cleanup.

## Tests

Add or update tests for:

- Provider registration exposes only `auto`, `deepseek-v4-flash`, and `deepseek-v4-pro`.
- OpenClaw config injection writes only `deepseek-router`.
- Config priority: plugin config, environment, defaults.
- `DEEPSEEK_ROUTER_HEADERS` JSON parsing and invalid JSON handling.
- Authorization header generation and explicit Authorization override.
- Routing:
  - simple and standard requests select flash.
  - tools, complex reasoning, long context, and agentic/code-debug requests select pro.
- Session pinning:
  - flash can upgrade to pro.
  - once pro is selected for a session, later `auto` requests stay pro.
  - explicit models bypass pinning.
- Proxy:
  - `/health`
  - `/v1/models`
  - non-streaming chat forwarding.
  - streaming chat forwarding.
  - unsupported model returns 400.
- Fallback:
  - flash retryable failure falls back to pro.
  - pro does not downgrade to flash.
  - response headers reflect actual routing and fallback.
- Cleanup:
  - runtime source and primary README no longer contain x402, USDC, wallet, BlockRun, Base, or Solana references, except intentional migration notes or historical changelog sections.

Run before completion:

```bash
npm run typecheck
npm test
npm run build
npm run lint
```

## Non-Goals

- Do not change the npm package name in this branch.
- Do not add support for more providers.
- Do not keep wallet or x402 code behind a compatibility flag.
- Do not implement persistent session pinning.
- Do not implement local billing, quota, or budget controls.
- Do not emulate BlockRun model aliases.

## Implementation Constraint

Implementation may replace `src/proxy.ts` directly or introduce `src/direct-proxy.ts` first. In either path, old payment proxy code must be deleted before the branch is considered complete.
