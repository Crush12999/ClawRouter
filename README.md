# ClawRouter

ClawRouter 是一个 DeepSeek-only 的本地智能路由代理。它在本机提供 OpenAI-compatible HTTP 接口，并把请求转发到你配置的 DeepSeek-compatible 服务。

它适合接入 OpenClaw、自动化代理和任何支持 OpenAI-compatible 接口的客户端。路由逻辑只在两个 DeepSeek thinking 模型之间选择，不包含其他模型供应商，也不包含链上账户、余额检查或第三方聚合服务。

## 支持模型

| 模型                | 说明                          | 适合场景                                                 |
| ------------------- | ----------------------------- | -------------------------------------------------------- |
| `auto`              | 自动路由入口                  | 让 ClawRouter 根据任务复杂度、工具调用和会话状态选择模型 |
| `deepseek-v4-flash` | thinking 模型，更快、更省     | 日常问答、轻量代码改动、结构化输出                       |
| `deepseek-v4-pro`   | thinking 模型，更强，成本更高 | 复杂推理、多工具任务、长链路代码分析                     |

`auto` 会优先使用 `deepseek-v4-flash`，当请求包含工具调用、复杂推理信号，或当前会话已经固定到 Pro 时，会路由到 `deepseek-v4-pro`。

## 安装

```bash
npm install -g @blockrun/clawrouter
```

也可以在仓库内本地运行：

```bash
npm install
npm run build
node dist/cli.js
```

## 配置

推荐把配置写入本地 `.env` 或你的进程管理器环境变量。不要把 `.env`、API key 或自定义 header 提交到 Git。

| 环境变量                   | 默认值                     | 说明                                                      |
| -------------------------- | -------------------------- | --------------------------------------------------------- |
| `DEEPSEEK_API_KEY`         | 无                         | 上游服务 API key。代理会用它请求 DeepSeek-compatible 服务 |
| `DEEPSEEK_BASE_URL`        | `https://api.deepseek.com` | 上游服务地址，可替换为兼容服务                            |
| `DEEPSEEK_ROUTER_PORT`     | `8402`                     | 本地代理监听端口                                          |
| `DEEPSEEK_ROUTER_HEADERS`  | 无                         | 额外上游请求头，格式为 JSON 对象                          |
| `DEEPSEEK_ROUTER_DISABLED` | 无                         | 设为 `true` 或 `1` 时禁用插件自动启动                     |

示例：

```bash
export DEEPSEEK_API_KEY="sk-..."
export DEEPSEEK_BASE_URL="https://api.deepseek.com"
export DEEPSEEK_ROUTER_PORT="8402"
export DEEPSEEK_ROUTER_HEADERS='{"X-Request-Source":"clawrouter"}'
```

## CLI

```bash
clawrouter                 # 启动本地代理
clawrouter status          # 查看 /health
clawrouter models          # 查看可用模型
clawrouter setup           # 准备 OpenClaw provider 配置
clawrouter --port 9000     # 指定端口启动或查询
clawrouter --help          # 查看帮助
clawrouter --version       # 查看版本
```

启动后，本地接口地址为：

```text
http://127.0.0.1:8402/v1
```

健康检查：

```bash
curl http://127.0.0.1:8402/health
```

模型列表：

```bash
curl http://127.0.0.1:8402/v1/models
```

## OpenAI-compatible 调用示例

本地代理会透传客户端请求里的 `Authorization` header。如果你使用 OpenAI SDK，`api_key` 请填写真实上游 key，通常和 `DEEPSEEK_API_KEY` 保持一致；如果客户端没有发送 `Authorization`，代理才会使用环境变量里的 `DEEPSEEK_API_KEY`。

```python
import os

from openai import OpenAI

client = OpenAI(
    base_url="http://127.0.0.1:8402/v1",
    api_key=os.environ["DEEPSEEK_API_KEY"],
)

resp = client.chat.completions.create(
    model="auto",
    messages=[
        {"role": "user", "content": "请给这个 TypeScript 函数做一次代码审查。"}
    ],
)

print(resp.choices[0].message.content)
```

显式指定模型：

```python
resp = client.chat.completions.create(
    model="deepseek-v4-pro",
    messages=[{"role": "user", "content": "分析这个架构方案的风险。"}],
)
```

## OpenClaw 插件

ClawRouter 会注册一个 provider：

```text
deepseek-router
```

插件会把 OpenClaw 的模型配置指向本地代理：

```text
http://127.0.0.1:8402/v1
```

可见模型为：

```text
auto
deepseek-v4-flash
deepseek-v4-pro
```

运行：

```bash
clawrouter setup
```

`setup` 会触发当前插件的运行时 provider 配置路径，并输出集成提示；它不会写入你的 OpenClaw 配置文件。若你通过 OpenClaw 加载插件，请重启 gateway，让插件重新注册本地 provider。

## 会话固定

ClawRouter 保留轻量的 session pinning。

当某个会话触发复杂推理或工具调用并路由到 `deepseek-v4-pro` 后，后续同一会话会继续优先使用 Pro。这样可以减少多轮任务中模型能力反复变化带来的不稳定。

简单请求仍会走 `deepseek-v4-flash`，除非请求本身或会话状态需要更强模型。

## 自定义上游服务

只要服务兼容 OpenAI chat completions 风格接口，就可以通过环境变量替换：

```bash
export DEEPSEEK_BASE_URL="https://your-compatible-endpoint.example.com"
export DEEPSEEK_API_KEY="your-key"
```

如果上游需要额外 header：

```bash
export DEEPSEEK_ROUTER_HEADERS='{"X-Org-Id":"your-org"}'
```

## 开发

```bash
npm install
npm run build
npm test
npm run typecheck
npm run lint
```

常用目录：

```text
src/config.ts           # DeepSeek 配置解析
src/models.ts           # auto / flash / pro 模型注册表
src/direct-proxy.ts     # 本地 OpenAI-compatible 代理
src/provider.ts         # OpenClaw provider 定义
src/index.ts            # 插件入口
src/router/             # 任务分类与模型选择
```

## 安全边界

- 不要提交 `.env`。
- 不要把 API key 写入 README、测试或 Git 历史。
- `DEEPSEEK_BASE_URL`、`DEEPSEEK_API_KEY` 和 `DEEPSEEK_ROUTER_HEADERS` 都可以按环境自定义。
- 本项目不管理链上账户，不读取相关环境变量，也不集成链上结算协议。

## License

MIT
