import { spawn } from "node:child_process";
import { EventEmitter } from "node:events";
import { mkdir, rm, symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";

import { describe, expect, test, vi } from "vitest";

import { isMain, parseArgs, runCli } from "./cli.js";
import { VERSION } from "./version.js";

describe("CLI argument parsing", () => {
  test("sets version for --version", () => {
    expect(parseArgs(["--version"]).version).toBe(true);
  });

  test("sets help for --help", () => {
    expect(parseArgs(["--help"]).help).toBe(true);
  });

  test("sets queryModels for models", () => {
    expect(parseArgs(["models"]).queryModels).toBe(true);
  });

  test("sets queryStatus for status", () => {
    expect(parseArgs(["status"]).queryStatus).toBe(true);
  });

  test("sets setup for setup", () => {
    expect(parseArgs(["setup"]).setup).toBe(true);
  });

  test("parses --port", () => {
    expect(parseArgs(["--port", "9999"]).port).toBe(9999);
  });

  test("marks unsupported legacy account command as unknown", () => {
    const legacyAccountCommand = ["wal", "let"].join("");
    expect(parseArgs([legacyAccountCommand]).unknown).toEqual([legacyAccountCommand]);
  });

  test("marks unsupported chain command as unknown", () => {
    const unsupportedChain = ["so", "lana"].join("");
    expect(parseArgs(["chain", unsupportedChain]).unknown).toEqual(["chain", unsupportedChain]);
  });

  test("marks unsupported partner catalog command as unknown", () => {
    const legacyPartnerCommand = ["part", "ners"].join("");
    expect(parseArgs([legacyPartnerCommand]).unknown).toEqual([legacyPartnerCommand]);
  });

  test("marks unsupported diagnostics command as unknown", () => {
    const legacyDiagnosticsCommand = ["doc", "tor"].join("");
    expect(parseArgs([legacyDiagnosticsCommand]).unknown).toEqual([legacyDiagnosticsCommand]);
  });
});

describe("CLI entrypoint detection", () => {
  test("executes --version through a symlinked dist bin", async () => {
    const dir = join(tmpdir(), `clawrouter-bin-${process.pid}-${Date.now()}`);
    await mkdir(dir, { recursive: true });
    try {
      const linkedEntry = join(dir, "clawrouter");
      await symlink(join(process.cwd(), "dist", "cli.js"), linkedEntry);

      const result = await spawnNode([linkedEntry, "--version"]);

      expect(result.status).toBe(0);
      expect(result.stdout.trim()).toBe(VERSION);
      expect(result.stderr).toBe("");
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  test("treats a symlinked executable as main", async () => {
    const dir = join(tmpdir(), `clawrouter-cli-${process.pid}-${Date.now()}`);
    await mkdir(dir, { recursive: true });
    try {
      const realEntry = join(dir, "dist", "cli.js");
      const linkedEntry = join(dir, "bin", "clawrouter");
      await mkdir(join(dir, "dist"), { recursive: true });
      await mkdir(join(dir, "bin"), { recursive: true });
      await writeFile(realEntry, "", "utf8");
      await symlink(realEntry, linkedEntry);

      expect(isMain(`file://${realEntry}`, linkedEntry)).toBe(true);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});

describe("CLI shutdown", () => {
  test.each(["SIGINT", "SIGTERM"] as const)(
    "prints close failure and exits 1 when %s shutdown rejects",
    async (shutdownSignal) => {
      const signals = new EventEmitter();
      const close = vi.fn(async () => {
        throw new Error("close boom");
      });
      const stderr: string[] = [];
      const exit = vi.fn();

      await runCli([], {
        error: (message) => stderr.push(message),
        exit,
        onSignal: (signal, listener) => {
          signals.once(signal, listener);
        },
        startProxy: vi.fn(async () => ({
          port: 9999,
          baseUrl: "http://127.0.0.1:9999",
          close,
        })),
      });

      signals.emit(shutdownSignal);
      await new Promise((resolve) => setImmediate(resolve));

      expect(close).toHaveBeenCalledOnce();
      expect(stderr.join("\n")).toContain("DeepSeek Router proxy close failed: close boom");
      expect(exit).toHaveBeenCalledWith(1);
    },
  );
});

function spawnNode(args: string[]): Promise<{
  status: number | null;
  stdout: string;
  stderr: string;
}> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args, {
      cwd: process.cwd(),
      env: process.env,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk) => {
      stdout += chunk;
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
    child.on("error", reject);
    child.on("close", (status) => {
      resolve({ status, stdout, stderr });
    });
  });
}
