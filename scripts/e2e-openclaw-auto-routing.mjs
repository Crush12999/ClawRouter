#!/usr/bin/env node
import { execFile } from "node:child_process";
import { readFile, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
const proxyBaseUrl = process.env.DEEPSEEK_ROUTER_E2E_BASE_URL ?? "http://127.0.0.1:8402";
const apiKey = process.env.DEEPSEEK_API_KEY ?? (await readEnvValue("DEEPSEEK_API_KEY"));
const agentId = `clawrouter-e2e-auto-routing-${process.pid}-${Date.now()}`;
const tempRoot = await mkdtemp(path.join(tmpdir(), "clawrouter-e2e-"));

async function readEnvValue(name) {
  try {
    const envText = await readFile(".env", "utf8");
    const line = envText.split(/\r?\n/).find((entry) => entry.trim().startsWith(`${name}=`));
    if (!line) return undefined;
    const raw = line.slice(line.indexOf("=") + 1).trim();
    if ((raw.startsWith('"') && raw.endsWith('"')) || (raw.startsWith("'") && raw.endsWith("'"))) {
      return raw.slice(1, -1);
    }
    return raw;
  } catch {
    return undefined;
  }
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function parseTrailingJson(output, label) {
  const trimmed = output.trim();
  const starts = [...trimmed.matchAll(/[\[{]/g)]
    .map((match) => match.index)
    .filter((index) => index !== undefined);

  for (const start of starts) {
    const candidate = extractJsonCandidate(trimmed, start);
    if (!candidate) continue;
    try {
      return JSON.parse(candidate);
    } catch {
      // Keep scanning JSON-like starts; OpenClaw may print notices around JSON.
    }
  }

  throw new Error(`${label} did not print JSON output`);
}

function extractJsonCandidate(text, start) {
  const opener = text[start];
  const closer = opener === "{" ? "}" : "]";
  const stack = [];
  let inString = false;
  let escaped = false;

  for (let i = start; i < text.length; i += 1) {
    const char = text[i];

    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (char === "\\") {
        escaped = true;
      } else if (char === '"') {
        inString = false;
      }
      continue;
    }

    if (char === '"') {
      inString = true;
      continue;
    }

    if (char === "{" || char === "[") {
      stack.push(char);
      continue;
    }

    if (char === "}" || char === "]") {
      const expectedOpener = char === "}" ? "{" : "[";
      if (stack.pop() !== expectedOpener) {
        return undefined;
      }
      if (stack.length === 0) {
        return text.slice(start, i + 1);
      }
    }
  }

  return undefined;
}

async function runOpenClaw(args, options = {}) {
  try {
    const result = await execFileAsync("openclaw", args, {
      timeout: options.timeout ?? 60_000,
      maxBuffer: 5 * 1024 * 1024,
      env: { ...process.env, NO_PROXY: "127.0.0.1,localhost", no_proxy: "127.0.0.1,localhost" },
    });
    return `${result.stdout}${result.stderr}`;
  } catch (error) {
    const stdout = error.stdout ? String(error.stdout) : "";
    const stderr = error.stderr ? String(error.stderr) : "";
    throw new Error(`openclaw ${args.join(" ")} failed\n${stdout}${stderr}`);
  }
}

async function requestJson(url, init) {
  const response = await fetch(url, init);
  const text = await response.text();
  let body;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = { raw: text };
  }
  return { response, body };
}

async function waitForProxy() {
  let lastError;
  for (let i = 0; i < 30; i += 1) {
    try {
      const { response, body } = await requestJson(`${proxyBaseUrl}/health`);
      if (response.ok && body?.provider === "deepseek-router") {
        return body;
      }
      lastError = new Error(`unexpected health response: ${response.status}`);
    } catch (error) {
      lastError = error;
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw lastError ?? new Error("DeepSeek Router proxy did not become healthy");
}

async function postAutoChat(payload) {
  assert(apiKey, "DEEPSEEK_API_KEY is required in the environment or local .env");
  const { response, body } = await requestJson(`${proxyBaseUrl}/v1/chat/completions`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
    body: JSON.stringify(payload),
  });
  return {
    status: response.status,
    routedModel: response.headers.get("x-deepseek-router-model"),
    routed: response.headers.get("x-deepseek-router-routed"),
    fallback: response.headers.get("x-deepseek-router-fallback"),
    body,
  };
}

async function main() {
  await waitForProxy();

  const catalogOutput = await runOpenClaw([
    "models",
    "list",
    "--all",
    "--provider",
    "deepseek-router",
    "--json",
  ]);
  const catalog = parseTrailingJson(catalogOutput, "openclaw models list");
  const modelKeys = new Set((catalog.models ?? []).map((model) => model.key));
  assert(modelKeys.has("deepseek-router/auto"), "OpenClaw catalog is missing deepseek-router/auto");
  assert(
    modelKeys.has("deepseek-router/deepseek-v4-flash"),
    "OpenClaw catalog is missing deepseek-router/deepseek-v4-flash",
  );
  assert(
    modelKeys.has("deepseek-router/deepseek-v4-pro"),
    "OpenClaw catalog is missing deepseek-router/deepseek-v4-pro",
  );

  const agentOutput = await runOpenClaw([
    "agents",
    "add",
    agentId,
    "--non-interactive",
    "--workspace",
    path.join(tempRoot, "workspace"),
    "--agent-dir",
    path.join(tempRoot, "agent"),
    "--model",
    "deepseek-router/auto",
    "--json",
  ]);
  const agent = parseTrailingJson(agentOutput, "openclaw agents add");
  assert(agent.agentId === agentId, "OpenClaw did not create the expected e2e agent");
  assert(
    agent.model === "deepseek-router/auto",
    "OpenClaw agent model was not deepseek-router/auto",
  );

  const flash = await postAutoChat({
    model: "auto",
    messages: [{ role: "user", content: "请只输出 OK 两个字母，不要解释。" }],
    max_tokens: 256,
    temperature: 0,
  });
  assert(flash.status === 200, `Flash auto case failed with HTTP ${flash.status}`);
  assert(flash.routedModel === "deepseek-v4-flash", `auto simple routed to ${flash.routedModel}`);
  assert(flash.routed === "true", "auto simple request was not marked as routed");
  assert(flash.fallback === "false", "auto simple request unexpectedly used fallback");
  assert(flash.body?.choices?.[0]?.finish_reason === "stop", "auto simple request did not finish");

  const pro = await postAutoChat({
    model: "auto",
    messages: [{ role: "user", content: "请不要调用工具，只输出 PRO_OK，不要解释。" }],
    tools: [
      {
        type: "function",
        function: {
          name: "noop",
          description: "No-op tool used only to exercise agentic routing",
          parameters: { type: "object", properties: {}, additionalProperties: false },
        },
      },
    ],
    max_tokens: 256,
    temperature: 0,
  });
  assert(pro.status === 200, `Pro auto case failed with HTTP ${pro.status}`);
  assert(pro.routedModel === "deepseek-v4-pro", `auto tool request routed to ${pro.routedModel}`);
  assert(pro.routed === "true", "auto tool request was not marked as routed");
  assert(pro.fallback === "false", "auto tool request unexpectedly used fallback");
  assert(pro.body?.choices?.[0], "auto tool request did not return a choice");

  console.log(
    JSON.stringify(
      {
        ok: true,
        agent: { id: agent.agentId, model: agent.model },
        cases: [
          { name: "auto-simple", routedModel: flash.routedModel },
          { name: "auto-tools", routedModel: pro.routedModel },
        ],
      },
      null,
      2,
    ),
  );
}

try {
  await main();
} finally {
  await runOpenClaw(["agents", "delete", agentId, "--force", "--json"]).catch(() => {});
  await rm(tempRoot, { recursive: true, force: true }).catch(() => {});
}
