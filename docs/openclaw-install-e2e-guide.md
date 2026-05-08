# ClawRouter OpenClaw 本地安装与 E2E 验证指南

本文说明如何基于当前源码把 ClawRouter 安装到本机 OpenClaw，如何激活插件，如何配置 DeepSeek API key、base URL、自定义 headers，以及如何运行 E2E 测试确认 `auto` 能分别路由到 Flash 和 Pro。

## 前置条件

- 本机已安装 `openclaw` CLI。
- 本机 OpenClaw gateway 可以启动。
- 当前仓库已完成依赖安装和构建：

```bash
npm install
npm run build
```

插件入口来自 `package.json` 的 `openclaw.extensions`：

```json
{
  "openclaw": {
    "extensions": ["./dist/index.js"]
  }
}
```

所以安装前必须先运行 `npm run build`，确保 `dist/index.js` 存在。

## 从源码安装到 OpenClaw

推荐用本地 link 方式安装，方便继续在当前仓库迭代：

```bash
openclaw plugins install --link .
```

如果 OpenClaw 安全扫描拦截，提示插件同时访问环境变量和网络请求，可以使用显式强制安装：

```bash
openclaw plugins install --dangerously-force-unsafe-install --link .
```

这个提示是预期内的：ClawRouter 需要读取 DeepSeek 配置，并把请求转发到上游 API。使用强制安装前请确认当前源码可信。

如果要模拟服务器实测，不要使用 `--link`，而是先打包再安装 tarball：

```bash
npm run build
npm pack --json
openclaw plugins install --dangerously-force-unsafe-install --force ./blockrun-clawrouter-0.12.187.tgz
```

实测不带 `--dangerously-force-unsafe-install` 会被 OpenClaw 拦截：

```bash
openclaw plugins install --force ./blockrun-clawrouter-0.12.187.tgz
```

典型错误：

```text
Plugin "clawrouter" installation blocked: dangerous code patterns detected:
Environment variable access combined with network send
```

当前插件会读取 DeepSeek 配置并向上游 API 发请求，因此发布包安装也需要显式确认。被拦截的失败安装不会覆盖已经安装好的插件；可以用下面命令确认现有安装状态：

```bash
openclaw plugins inspect clawrouter
openclaw health --json
curl --noproxy '*' http://127.0.0.1:8402/health
```

安装后刷新 registry：

```bash
openclaw plugins registry --refresh
```

检查插件是否已被 OpenClaw 识别：

```bash
openclaw plugins inspect clawrouter
```

正常应看到：

```text
Status: loaded
Source: .../ClawRouter/dist/index.js
Capabilities:
text-inference: deepseek-router
```

## 激活插件

当前 `openclaw.plugin.json` 已声明启动激活：

```json
{
  "enabledByDefault": true,
  "activation": {
    "onStartup": true
  },
  "providers": ["deepseek-router"]
}
```

如果插件被禁用，重新启用：

```bash
openclaw plugins enable clawrouter
```

重启 gateway 让插件实际加载：

```bash
openclaw gateway restart
```

检查 gateway health：

```bash
openclaw health --json
```

正常情况下，`plugins.loaded` 里应包含 `clawrouter`。

检查本地代理：

```bash
curl --noproxy '*' http://127.0.0.1:8402/health
curl --noproxy '*' http://127.0.0.1:8402/v1/models
```

`/v1/models` 应返回：

```text
auto
deepseek-v4-flash
deepseek-v4-pro
```

## 配置方式

ClawRouter 支持两类配置来源：

- OpenClaw 插件配置（推荐用于 OpenClaw 集成）。
- 环境变量或 `.env`（适合本地 CLI 和临时测试）。

源码中实际读取的是 camelCase 字段：

```text
apiKey
baseUrl
headers
port
defaultModel
routing
requestTimeoutMs
sessionPinning
```

### 方式一：在 openclaw.json 配置

可以在 `~/.openclaw/openclaw.json` 的 `plugins.entries.clawrouter` 下配置：

```json
{
  "plugins": {
    "entries": {
      "clawrouter": {
        "enabled": true,
        "apiKey": "<your-deepseek-api-key>",
        "baseUrl": "https://api.deepseek.com",
        "port": 8402,
        "headers": {
          "X-Request-Source": "openclaw",
          "X-Org-Id": "your-org-id"
        },
        "sessionPinning": true
      }
    }
  }
}
```

注意：

- 字段名是 `apiKey`，不是 `api_key`。
- 字段名是 `baseUrl`，不是 `base_url`。
- `headers` 必须是 JSON object，且 value 必须是 string。
- 修改后运行 `openclaw gateway restart`。

这种方式不需要把 DeepSeek key 写入 `.env`，但它会把 key 存在 `openclaw.json`。请确认该文件权限和备份策略符合你的安全要求。

### 方式二：使用 OpenClaw service env

如果 gateway 作为 LaunchAgent 或后台服务运行，普通 shell 的 `.env` 不一定会传给 gateway。可以把变量写入：

```text
~/.openclaw/service-env/ai.openclaw.gateway.env
```

示例：

```bash
DEEPSEEK_API_KEY="<your-deepseek-api-key>"
DEEPSEEK_BASE_URL="https://api.deepseek.com"
DEEPSEEK_ROUTER_PORT="8402"
DEEPSEEK_ROUTER_HEADERS="{\"X-Request-Source\":\"openclaw\"}"
```

保存后重启 gateway：

```bash
openclaw gateway restart
```

建议确保权限是 `600`：

```bash
chmod 600 ~/.openclaw/service-env/ai.openclaw.gateway.env
```

### 方式三：仓库本地 .env

仓库内 `.env` 适合本地 CLI 和 E2E 脚本：

```bash
DEEPSEEK_API_KEY="<your-deepseek-api-key>"
DEEPSEEK_BASE_URL="https://api.deepseek.com"
```

`.env` 已在 `.gitignore` 中，不能提交到 Git。

## openclaw.json 中能否配置 API key？

可以。

插件注册时会把 `api.pluginConfig` 传入 `resolveDeepSeekConfig()`，所以 `plugins.entries.clawrouter.apiKey` 会优先于 `DEEPSEEK_API_KEY`。

优先级是：

```text
openclaw.json 插件配置 > 环境变量 > 默认值
```

例如：

```json
{
  "plugins": {
    "entries": {
      "clawrouter": {
        "enabled": true,
        "apiKey": "<your-deepseek-api-key>"
      }
    }
  }
}
```

## openclaw.json 中能否自定义 headers？

可以。

配置示例：

```json
{
  "plugins": {
    "entries": {
      "clawrouter": {
        "enabled": true,
        "headers": {
          "X-Request-Source": "openclaw",
          "X-Org-Id": "your-org-id"
        }
      }
    }
  }
}
```

如果同时设置了 `DEEPSEEK_ROUTER_HEADERS` 和 `openclaw.json` 里的 `headers`，最终 headers 会合并；同名 header 以 `openclaw.json` 为准。

注意：客户端请求里的 `Authorization` header 会被保留。只有客户端没有发送 `Authorization` 时，代理才会使用 `apiKey` 注入 `Bearer`。

## 运行 E2E 测试

当前仓库提供了一个真实 OpenClaw + 本地代理的 E2E：

```bash
npm run e2e:openclaw:auto-routing
```

这个测试会执行：

1. 等待 `http://127.0.0.1:8402/health` 可用。
2. 调用 `openclaw models list --all --provider deepseek-router --json`，确认模型目录包含：
   - `deepseek-router/auto`
   - `deepseek-router/deepseek-v4-flash`
   - `deepseek-router/deepseek-v4-pro`
3. 调用 `openclaw agents add <临时 agent> --json --model deepseek-router/auto`，确认 OpenClaw CLI 可以创建使用 `auto` 的 agent。
4. 发起两个 `model: "auto"` 的 chat completions 请求：
   - 简单请求应路由到 `deepseek-v4-flash`。
   - 带 `tools` 的请求应路由到 `deepseek-v4-pro`。
5. 删除临时 agent。

成功输出示例：

```json
{
  "ok": true,
  "agent": {
    "id": "clawrouter-e2e-auto-routing-...",
    "model": "deepseek-router/auto"
  },
  "cases": [
    {
      "name": "auto-simple",
      "routedModel": "deepseek-v4-flash"
    },
    {
      "name": "auto-tools",
      "routedModel": "deepseek-v4-pro"
    }
  ]
}
```

如果你使用了非默认端口，可以指定：

```bash
DEEPSEEK_ROUTER_E2E_BASE_URL="http://127.0.0.1:9000" npm run e2e:openclaw:auto-routing
```

E2E 脚本需要 API key。它会按顺序读取：

```text
当前进程的 DEEPSEEK_API_KEY > 仓库本地 .env
```

脚本不会打印 API key。

## 如何观察是否正确路由

### 观察响应头

ClawRouter 会在本地代理响应里写入：

```text
x-deepseek-router-model
x-deepseek-router-routed
x-deepseek-router-fallback
```

手工验证 Flash：

```bash
curl --noproxy '*' -i http://127.0.0.1:8402/v1/chat/completions \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $DEEPSEEK_API_KEY" \
  -d '{
    "model": "auto",
    "messages": [{"role": "user", "content": "请只输出 OK 两个字母，不要解释。"}],
    "max_tokens": 256,
    "temperature": 0
  }'
```

应看到：

```text
x-deepseek-router-model: deepseek-v4-flash
x-deepseek-router-routed: true
x-deepseek-router-fallback: false
```

手工验证 Pro：

```bash
curl --noproxy '*' -i http://127.0.0.1:8402/v1/chat/completions \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $DEEPSEEK_API_KEY" \
  -d '{
    "model": "auto",
    "messages": [{"role": "user", "content": "请不要调用工具，只输出 PRO_OK，不要解释。"}],
    "tools": [{
      "type": "function",
      "function": {
        "name": "noop",
        "description": "No-op tool used only to exercise agentic routing",
        "parameters": {"type": "object", "properties": {}, "additionalProperties": false}
      }
    }],
    "max_tokens": 256,
    "temperature": 0
  }'
```

应看到：

```text
x-deepseek-router-model: deepseek-v4-pro
x-deepseek-router-routed: true
x-deepseek-router-fallback: false
```

### 观察 OpenClaw 日志

查看最近日志：

```bash
openclaw logs --plain --limit 200
```

或直接查文件：

```bash
rg -n -i 'clawrouter|deepseek router|deepseek-router|routed' ~/.openclaw/logs/gateway.log ~/.openclaw/logs/gateway.err.log
```

正常启动时应能看到类似：

```text
DeepSeek Router proxy listening on http://127.0.0.1:8402
```

路由请求时应能看到类似：

```text
DeepSeek Router routed auto -> deepseek-v4-flash
DeepSeek Router routed auto -> deepseek-v4-pro
```

## 常见问题与处理

### 1. `openclaw plugins install --link .` 被安全扫描拦截

现象：

```text
dangerous code patterns detected
Environment variable access combined with network send
```

原因：插件需要读取 DeepSeek 配置并请求上游 API。

处理：

```bash
openclaw plugins install --dangerously-force-unsafe-install --link .
```

只在确认源码可信时使用。

发布包安装同样会触发这条安全扫描，需要显式确认：

```bash
openclaw plugins install --dangerously-force-unsafe-install --force ./blockrun-clawrouter-0.12.187.tgz
```

如果省略 `--dangerously-force-unsafe-install`，OpenClaw 会拒绝安装，不会把插件装入 `~/.openclaw/extensions/clawrouter`。

### 2. `openclaw health` 里没有 `clawrouter`

检查插件是否启用：

```bash
openclaw plugins inspect clawrouter
openclaw plugins enable clawrouter
openclaw plugins registry --refresh
openclaw gateway restart
```

同时确认 `openclaw.plugin.json` 中存在：

```json
{
  "activation": {
    "onStartup": true
  },
  "providers": ["deepseek-router"]
}
```

### 3. `curl http://127.0.0.1:8402/health` 返回 502

如果机器设置了 `http_proxy` 或 `https_proxy`，`curl` 可能走了系统代理，导致看到假 502。请加 `--noproxy '*'`：

```bash
curl --noproxy '*' http://127.0.0.1:8402/health
```

### 4. 8402 没有监听

检查：

```bash
lsof -nP -iTCP:8402 -sTCP:LISTEN
openclaw health --json
openclaw logs --plain --limit 200
```

常见原因：

- gateway 没有重启。
- 插件未启用。
- `openclaw.plugin.json` 未声明启动激活。
- 端口被占用。

如果端口被占用，可以在 `openclaw.json` 配置：

```json
{
  "plugins": {
    "entries": {
      "clawrouter": {
        "enabled": true,
        "port": 9000
      }
    }
  }
}
```

重启后检查：

```bash
curl --noproxy '*' http://127.0.0.1:9000/health
```

### 5. 请求返回 401

说明上游 API key 未生效或无效。

检查顺序：

1. 如果使用 `openclaw.json`，确认 `plugins.entries.clawrouter.apiKey` 存在。
2. 如果使用 service env，确认 `~/.openclaw/service-env/ai.openclaw.gateway.env` 存在 `DEEPSEEK_API_KEY`。
3. 修改后重启 gateway。
4. 手工请求时如果传了 `Authorization` header，代理会优先保留该 header；确认传入的 key 是正确的。

### 6. E2E 报 `DeepSeek Router proxy did not become healthy`

先确认插件和代理：

```bash
openclaw health --json
curl --noproxy '*' http://127.0.0.1:8402/health
```

如果使用了自定义端口：

```bash
DEEPSEEK_ROUTER_E2E_BASE_URL="http://127.0.0.1:9000" npm run e2e:openclaw:auto-routing
```

### 7. E2E 创建了临时 agent 后异常退出

脚本在 `finally` 中会自动删除临时 agent。若需要人工清理：

```bash
openclaw agents list --json
openclaw agents delete <agent-id> --force --json
```

临时 agent 名称前缀为：

```text
clawrouter-e2e-auto-routing-
```

## 推荐验证清单

源码改动后建议依次运行：

```bash
npm run build
npm run typecheck
npm run lint
npm test
npm run e2e:openclaw:auto-routing
```

如果改动了 `openclaw.plugin.json`，还需要：

```bash
openclaw plugins registry --refresh
openclaw gateway restart
openclaw health --json
```

## 安全注意事项

- 不要提交 `.env`。
- 不要把 API key 写进 README、测试快照或 Git 历史。
- 如果把 API key 写入 `openclaw.json`，请确认该文件不会被同步或提交。
- `~/.openclaw/service-env/ai.openclaw.gateway.env` 建议保持 `600` 权限。
- E2E 脚本会读取 API key，但不会打印 API key。
