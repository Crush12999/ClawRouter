#!/usr/bin/env node
import { realpathSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { getRouterPort, resolveDeepSeekConfig } from "./config.js";
import { type DirectProxyHandle, startDirectProxy } from "./direct-proxy.js";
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

export function isMain(moduleUrl = import.meta.url, argvEntry = process.argv[1]): boolean {
  if (!argvEntry) return false;

  try {
    const modulePath = realpathSync(fileURLToPath(moduleUrl));
    const entryPath = realpathSync(resolve(argvEntry));
    return modulePath === entryPath;
  } catch {
    return false;
  }
}

function printHelp(): void {
  console.log(`
DeepSeek Router v${VERSION}

Usage:
  clawrouter                 Start the local DeepSeek Router proxy
  clawrouter status          Query proxy health
  clawrouter models          List proxy models
  clawrouter setup           Prepare OpenClaw model provider config

Options:
  --version, -v              Show version number
  --help, -h                 Show this help message
  --port <number>            Port to listen on or query (default: ${getRouterPort()})

Environment Variables:
  DEEPSEEK_API_KEY           API key forwarded to DeepSeek
  DEEPSEEK_BASE_URL          DeepSeek-compatible API base URL
  DEEPSEEK_ROUTER_PORT       Default local proxy port
  DEEPSEEK_ROUTER_HEADERS    Extra upstream headers as JSON
`);
}

export async function queryProxy(path: string, port: number): Promise<unknown> {
  const res = await fetch(`http://127.0.0.1:${port}${path}`);
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${await res.text()}`);
  return res.json();
}

async function cmdSetup(): Promise<void> {
  const { injectModelsConfig } = await import("./index.js");
  injectModelsConfig({ info: console.log });
  console.log("DeepSeek Router setup complete. Restart OpenClaw gateway to load it.");
}

function parsePort(value: string | undefined): number | undefined {
  if (!value || !/^\d+$/.test(value)) return undefined;
  const port = Number.parseInt(value, 10);
  if (!Number.isInteger(port) || port <= 0 || port >= 65536) return undefined;
  return port;
}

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
    if (arg === "--version" || arg === "-v") {
      result.version = true;
    } else if (arg === "--help" || arg === "-h") {
      result.help = true;
    } else if (arg === "--port") {
      const port = parsePort(args[i + 1]);
      if (port === undefined) {
        result.unknown.push(arg);
      } else {
        result.port = port;
        i++;
      }
    } else if (arg === "status") {
      result.queryStatus = true;
    } else if (arg === "models") {
      result.queryModels = true;
    } else if (arg === "setup") {
      result.setup = true;
    } else {
      result.unknown.push(arg);
    }
  }

  return result;
}

function writeJson(data: unknown): void {
  console.log(JSON.stringify(data, null, 2));
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));

  if (args.version) {
    console.log(VERSION);
    process.exit(0);
  }

  if (args.help) {
    printHelp();
    process.exit(0);
  }

  if (args.unknown.length > 0) {
    console.error(`Unsupported command: ${args.unknown.join(" ")}`);
    process.exit(1);
  }

  if (args.setup) {
    await cmdSetup();
    process.exit(0);
  }

  const port = args.port ?? getRouterPort();

  if (args.queryStatus) {
    writeJson(await queryProxy("/health", port));
    process.exit(0);
  }

  if (args.queryModels) {
    writeJson(await queryProxy("/v1/models", port));
    process.exit(0);
  }

  const cfg = resolveDeepSeekConfig({ port });
  let proxy: DirectProxyHandle | null = null;
  let closing = false;

  const close = async () => {
    if (closing) return;
    closing = true;
    try {
      await proxy?.close();
      process.exit(0);
    } catch (error) {
      console.error(
        `DeepSeek Router proxy close failed: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      process.exit(1);
    }
  };

  process.once("SIGINT", () => {
    void close();
  });
  process.once("SIGTERM", () => {
    void close();
  });

  proxy = await startDirectProxy({
    ...cfg,
    onReady: (handle) => {
      console.log(`DeepSeek Router proxy listening on ${handle.baseUrl}`);
    },
    onError: (error) => {
      console.error(
        `DeepSeek Router proxy error: ${error instanceof Error ? error.message : String(error)}`,
      );
    },
  });
}

if (isMain()) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  });
}
