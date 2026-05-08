# DeepSeek 直连路由器设计

日期：2026-05-08
状态：待用户审查

## 目标

创建一个新的 Git 开发分支，在该分支中将 ClawRouter 改造成一个精简版 DeepSeek-only 本地路由器。npm 包名暂时保持 `@blockrun/clawrouter` 不变，但运行时品牌、Provider 注册、配置项和主要文档都必须改为 DeepSeek Router 语义。

这个分支必须从代码层面删除钱包支付、x402、USDC、BlockRun 聚合和项目自带的捆绑服务商能力。这不是功能开关，也不是保留旧逻辑后通过配置绕开，而是一次明确的删除和简化。

## 范围

保留：

- OpenAI-compatible 本地 HTTP 代理。
- OpenClaw Provider 注册和配置注入。
- `/health`、`/v1/models`、`/v1/chat/completions`。
- Streaming 和非 Streaming 的 Chat Completion 转发。
- 在 `deepseek-v4-flash` 与 `deepseek-v4-pro` 之间做本地路由。
- 可配置上游 `baseUrl`、API Key 和自定义请求头。
- 最小化的内存态 Session Pinning。
- 两个 DeepSeek 模型之间的基础重试 fallback。

删除：

- x402 支付流程和所有钱包管理。
- USDC、Base、Solana、余额检查、支付链选择和支付预授权。
- BlockRun 上游聚合和 BlockRun 模型目录。
- 免费模型池、促销价格、预算控制，以及与支付相关的成本和 Session 统计。
- Partner APIs、BlockRun Web Search、图片生成、视频生成、音乐生成 Provider。
- 钱包、Partner、图片、视频和支付专属命令。

## 架构

### 入口

`src/index.ts` 作为 DeepSeek Router 的 OpenClaw 插件入口。它必须：

- 支持 `DEEPSEEK_ROUTER_DISABLED=true`。
- 只注册一个 DeepSeek Provider。
- 只向 OpenClaw 配置注入 DeepSeek Router 模型。
- 后台启动本地直连代理。
- 不再生成钱包、不再设置支付、不再检查余额、不再注册媒体 Provider、不再注册 Partner 命令、不再注册 BlockRun Web Search。

包名保持不变，但用户可见的启动日志和 Provider 标签必须使用 DeepSeek Router 文案。

### Provider

`src/provider.ts` 必须定义一个 Provider：

- `id`：`deepseek-router`
- `label`：`DeepSeek Router`
- `api`：`openai-completions`
- 本地 `baseUrl`：`http://127.0.0.1:<port>/v1`
- 模型：`auto`、`deepseek-v4-flash`、`deepseek-v4-pro`

Provider 中不得存在钱包配置、钱包环境变量或钱包运行路径。OpenClaw Provider 中的 `apiKey` 只是本地占位值，用来让 OpenClaw 调用本地代理；真正的上游 API Key 由本地代理处理。

### 直连代理

可以新建 `src/direct-proxy.ts`，也可以直接替换 `src/proxy.ts`。推荐先引入新的 Direct Proxy，再在入口不再依赖旧代理后删除旧支付代理代码。

代理必须：

- 绑定到配置指定的本地端口。
- 提供 `/health`。
- 本地提供 `/v1/models`，且只返回 3 个支持的模型 ID。
- 接收 `/v1/chat/completions`。
- 校验请求中的模型 ID。
- 对 `auto` 执行路由。
- 转发到 `{baseUrl}/v1/chat/completions`。
- 注入上游认证和自定义请求头。
- 保持 Streaming 与非 Streaming 响应行为。
- 尽量透明返回上游错误。
- 添加路由响应头：
  - `x-deepseek-router-model`
  - `x-deepseek-router-routed`
  - `x-deepseek-router-fallback`

### 模型

`src/models.ts` 必须改成一个小型模型注册表，只包含：

- `auto`
- `deepseek-v4-flash`
- `deepseek-v4-pro`

模型元数据必须包含 ID、展示名、输入价格、输出价格、上下文窗口、最大输出、Reasoning 能力和 Tool Calling 能力。价格只作为路由参考，不代表本地支付或计费。

API 层模型名必须严格。旧 BlockRun ID、`free/*`、`openai/*` 或其他不支持的 Provider ID 必须返回 HTTP 400，并明确提示支持的模型列表。API 请求体必须使用精确 ID：`auto`、`deepseek-v4-flash` 或 `deepseek-v4-pro`。

## 配置

配置优先级：

1. OpenClaw Plugin Config。
2. 环境变量。
3. 默认值。

建议配置结构：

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

默认值：

- `baseUrl`：`https://api.deepseek.com`
- `port`：`8402`
- `defaultModel`：`auto`
- `sessionPinning`：`true`

环境变量：

- `DEEPSEEK_API_KEY`
- `DEEPSEEK_BASE_URL`
- `DEEPSEEK_ROUTER_PORT`
- `DEEPSEEK_ROUTER_HEADERS`
- `DEEPSEEK_ROUTER_DISABLED`

请求头规则：

- 存在 API Key 时，默认添加 `Authorization: Bearer <apiKey>`。
- 允许从 Plugin Config 或 `DEEPSEEK_ROUTER_HEADERS` 追加自定义请求头。
- 允许自定义 `Authorization` 覆盖默认 Bearer 请求头，以兼容自定义网关。
- 禁止转发或覆盖 `host`、`content-length`、`connection`、`transfer-encoding` 等 hop-by-hop 请求头。
- 请求缺少 `content-type` 时，补充 `content-type: application/json`。

## 路由

只能选择 2 个真实模型：

- `deepseek-v4-flash`：速度更快、成本更低，作为普通请求的默认模型。
- `deepseek-v4-pro`：能力更强、价格更高，用于复杂和代理型任务。

`auto` 路由规则：

- `SIMPLE` 和 `STANDARD` 路由到 Flash。
- `CODE` 默认路由到 Flash。
- 复杂代码、Debug、架构设计、重构、测试失败、多文件任务和工具 Schema 路由到 Pro。
- `REASONING`、`COMPLEX`、长上下文和 Tool Calling 请求路由到 Pro。
- 如果估算上下文超过 Flash 的安全阈值，升级到 Pro。
- 如果请求超过两个模型的上下文限制，转发给 Pro，并让上游返回权威错误。

显式模型请求：

- `deepseek-v4-flash` 和 `deepseek-v4-pro` 必须被尊重。
- 显式请求不支持的模型时返回 HTTP 400。
- 显式模型请求绕过 Session Pinning。

## Session Pinning

保留最小化的内存态 Session Pinning：

- 默认开启。
- 只作用于 `auto` 路由。
- 如果某个 Session 第一次路由到 Flash，后续请求可以继续使用 Flash，也可以升级到 Pro。
- 一旦某个 Session 路由到 Pro，后续同 Session 的 `auto` 请求保持使用 Pro。
- 显式指定 Flash 或 Pro 时绕过 Pinning。
- Pin 状态只保存在内存中，不做持久化。

不保留旧版 Session Journal、成本累计、预算控制或支付感知的 Session 逻辑。

Session ID 来源必须沿用现有方向：优先使用请求头；没有显式 Session 请求头时，使用短生命周期的内容派生 Key。

## Fallback

Fallback 限制在两个 DeepSeek 模型之间：

- 路由或显式 Flash 在遇到可重试上游失败时，可以 fallback 到 Pro。
- 路由或显式 Pro 不能自动降级到 Flash。
- Pro 失败时必须返回上游错误。本设计不包含 Pro 到 Flash 的自动降级。
- 发生 fallback 时，必须设置 `x-deepseek-router-fallback: true`，并通过 `x-deepseek-router-model` 返回实际使用模型。

可重试错误包括网络失败、上游 HTTP 429 和上游 HTTP 5xx。不可重试的校验错误和鉴权错误应直接返回。

## 删除计划

删除或重写钱包和支付文件：

- `src/auth.ts`
- `src/wallet.ts`
- `src/balance.ts`
- `src/solana-balance.ts`
- `src/payment-preauth.ts`

删除或移出运行时：

- `src/partners/*`
- `src/web-search-provider.ts`
- `src/index.ts` 中的图片、视频、音乐 Provider 构建器和命令。
- 钱包、Partner、图片、视频、支付、余额相关命令处理器。
- BlockRun 专属模型别名和模型目录。
- 免费模型 fallback 与 NVIDIA/free 模型逻辑。
- x402 支付 Hook 和支付错误转换。
- Base/Solana 链切换逻辑。

删除只服务于被移除能力的依赖：

- `@x402/core`
- `@x402/evm`
- `@x402/fetch`
- `@x402/svm`
- `viem`
- `@solana/kit`
- `@scure/bip32`
- `@scure/bip39`

共享工具只有在 Direct Proxy 重写后仍被使用时才保留；否则同步删除导入和测试。

## 测试

新增或更新测试：

- Provider 注册只暴露 `auto`、`deepseek-v4-flash` 和 `deepseek-v4-pro`。
- OpenClaw 配置注入只写入 `deepseek-router`。
- 配置优先级：Plugin Config、环境变量、默认值。
- `DEEPSEEK_ROUTER_HEADERS` 的 JSON 解析和非法 JSON 处理。
- `Authorization` 请求头生成，以及显式 `Authorization` 覆盖。
- 路由：
  - 简单和标准请求选择 Flash。
  - Tools、复杂推理、长上下文、代理型代码 Debug 请求选择 Pro。
- Session Pinning：
  - Flash 可以升级到 Pro。
  - Session 一旦选择 Pro，后续 `auto` 请求保持 Pro。
  - 显式模型绕过 Pinning。
- 代理：
  - `/health`
  - `/v1/models`
  - 非 Streaming Chat 转发。
  - Streaming Chat 转发。
  - 不支持的模型返回 HTTP 400。
- Fallback：
  - Flash 可重试失败时 fallback 到 Pro。
  - Pro 不降级到 Flash。
  - 响应头能反映实际路由和 fallback。
- 清理：
  - 运行时代码和主 README 不再出现 x402、USDC、wallet、BlockRun、Base 或 Solana 引用，除非是明确的迁移说明或历史 Changelog。

完成前运行：

```bash
npm run typecheck
npm test
npm run build
npm run lint
```

## 非目标

- 本分支不修改 npm 包名。
- 不增加更多 Provider。
- 不把钱包或 x402 代码保留在兼容开关后面。
- 不实现持久化 Session Pinning。
- 不实现本地计费、额度或预算控制。
- 不模拟 BlockRun 模型别名。

## 实现约束

实现时可以直接替换 `src/proxy.ts`，也可以先引入 `src/direct-proxy.ts`。无论采用哪条路径，在分支完成前，旧支付代理代码必须删除。
