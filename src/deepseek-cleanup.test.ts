import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

const srcDir = path.resolve(__dirname);

const removedSourceFiles = [
  "auth.ts",
  "balance.ts",
  "doctor.ts",
  "exclude-models.ts",
  "mcp-config.ts",
  "proxy.ts",
  "spend-control.ts",
  "web-search-provider.ts",
  "x402-sdk.ts",
  "partners",
];

const removedTestFiles = [
  "src/error-classification.test.ts",
  "src/exclude-models.test.ts",
  "src/exclude-models.integration.test.ts",
  "src/mcp-config.test.ts",
  "src/proxy.blockrun-exa.test.ts",
  "src/proxy.cost.test.ts",
  "src/proxy.debrand.test.ts",
  "src/proxy.degraded-response.test.ts",
  "src/proxy.image-download.test.ts",
  "src/proxy.modal-sandbox.test.ts",
  "src/proxy.models-endpoint.test.ts",
  "src/proxy.multiturn-thinking.test.ts",
  "src/proxy.payment-chain-reuse.test.ts",
  "src/proxy.session-pinning.test.ts",
  "src/proxy.solana-resilience.test.ts",
  "src/proxy.tool-forwarding.test.ts",
  "src/spend-control.test.ts",
  "src/update-hint.test.ts",
  "src/wallet.test.ts",
  "src/web-search-provider.test.ts",
  "src/x402-sdk.test.ts",
  "test/integration/debug-command.test.ts",
  "test/integration/exclude-models.test.ts",
  "test/integration/full-flow.test.ts",
  "test/integration/lifecycle.test.ts",
  "test/integration/multiturn-reasoning.test.ts",
  "test/integration/setup.ts",
  "test/integration/sse-error-format.test.ts",
  "test/transform-payment-error.test.ts",
];

const bannedSourceTerms = [
  "x402",
  "USDC",
  "Solana",
  "BlockRun",
  "BLOCKRUN",
  "wallet",
  "partners",
  "doctor",
  "web-search",
  "mcp-config",
  "exclude-models",
  "spend-control",
  "payment-preauth",
  "injectAuthProfile",
  "ProviderAuth",
  "AuthProfile",
];

function walkFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const fullPath = path.join(dir, entry);
    const stats = statSync(fullPath);
    if (stats.isDirectory()) {
      return walkFiles(fullPath);
    }
    return fullPath;
  });
}

function relativeSrcPath(filePath: string): string {
  return path.relative(srcDir, filePath).split(path.sep).join("/");
}

function relativeProjectPath(filePath: string): string {
  return path.relative(path.dirname(srcDir), filePath).split(path.sep).join("/");
}

describe("DeepSeek-only cleanup", () => {
  it("does not keep deleted source files", () => {
    const srcEntries = new Set(
      walkFiles(srcDir)
        .map(relativeSrcPath)
        .concat(
          readdirSync(srcDir, { withFileTypes: true })
            .filter((entry) => entry.isDirectory())
            .map((entry) => entry.name),
        ),
    );

    expect(
      removedSourceFiles.filter((file) => srcEntries.has(file)),
      "deleted source files should stay removed",
    ).toEqual([]);
  });

  it("does not keep tests for deleted wallet, proxy, payment, MCP, and partner code", () => {
    const projectFiles = new Set(walkFiles(path.dirname(srcDir)).map(relativeProjectPath));

    expect(
      removedTestFiles.filter((file) => projectFiles.has(file)),
      "obsolete tests should stay removed",
    ).toEqual([]);
  });

  it("does not reference removed non-DeepSeek concepts from non-test source", () => {
    const sourceFiles = walkFiles(srcDir).filter((file) => {
      const rel = relativeSrcPath(file);
      return rel.endsWith(".ts") && !rel.endsWith(".test.ts");
    });

    const matches = sourceFiles.flatMap((file) => {
      const contents = readFileSync(file, "utf8");
      return bannedSourceTerms
        .filter((term) => contents.includes(term))
        .map((term) => `${relativeSrcPath(file)}: ${term}`);
    });

    expect(matches).toEqual([]);
  });
});
