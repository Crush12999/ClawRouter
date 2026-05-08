import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

const srcDir = path.resolve(__dirname);
const projectDir = path.dirname(srcDir);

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
  "test/compression.ts",
  "test/docker-install-tests.sh",
  "test/docker-install/Dockerfile.openclaw-2026.5",
  "test/docker-install/run-openclaw-e2e.sh",
  "test/docker/edge-case-tests.sh",
  "test/docker/run-edge-cases.sh",
  "test/e2e-tool-id-sanitization.ts",
  "test/e2e.ts",
  "test/fallback.ts",
  "test/google-messages.ts",
  "test/manual-wallet-test.sh",
  "test/proxy-reuse.ts",
  "test/resilience-errors.ts",
  "test/resilience-lifecycle.ts",
  "test/resilience-stability.ts",
  "test/smoke-wallet-scenarios.ts",
  "test/test-balance-integration.ts",
  "test/test-balance.ts",
  "test/test-clawrouter.mjs",
  "test/test-e2e.mjs",
  "test/test-e2e.ts",
  "test/test-model-selection.sh",
  "test/test-solana-e2e.ts",
  "test/test-wallet-persistence.ts",
];

const removedScriptFiles = [
  "scripts/benchmark.py",
  "scripts/e2e-multiturn.mjs",
  "scripts/reinstall.sh",
  "scripts/uninstall.sh",
  "scripts/update.ps1",
  "scripts/update.sh",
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

const staleExecutablePatterns = [
  /(?:^|["'\s../])src\/(?:proxy|auth|wallet|balance|x402-sdk|mcp-config|exclude-models|spend-control|web-search-provider)\.(?:js|ts)\b/,
  /(?:@x402\/(?:core|evm|fetch|svm)|@solana\/kit|viem(?:\/accounts)?)/,
];

function walkFiles(dir: string): string[] {
  if (!existsSync(dir)) return [];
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
  return path.relative(projectDir, filePath).split(path.sep).join("/");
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
    const projectFiles = new Set(walkFiles(projectDir).map(relativeProjectPath));

    expect(
      removedTestFiles.filter((file) => projectFiles.has(file)),
      "obsolete tests should stay removed",
    ).toEqual([]);
  });

  it("does not keep legacy maintenance scripts for deleted payment and wallet flows", () => {
    const projectFiles = new Set(walkFiles(projectDir).map(relativeProjectPath));

    expect(
      removedScriptFiles.filter((file) => projectFiles.has(file)),
      "obsolete scripts should stay removed",
    ).toEqual([]);
  });

  it("does not keep executable test or script entries that import deleted modules", () => {
    const filesToScan = [
      ...walkFiles(path.join(projectDir, "test")),
      ...walkFiles(path.join(projectDir, "scripts")),
    ].filter((file) => statSync(file).isFile());

    const matches = filesToScan.flatMap((file) => {
      const contents = readFileSync(file, "utf8");
      return staleExecutablePatterns
        .filter((pattern) => pattern.test(contents))
        .map((pattern) => `${relativeProjectPath(file)}: ${pattern.source}`);
    });

    expect(matches).toEqual([]);
  });

  it("does not keep package scripts that point at deleted legacy tests", () => {
    const packageJson = JSON.parse(readFileSync(path.join(projectDir, "package.json"), "utf8")) as {
      scripts?: Record<string, string>;
    };
    const scripts = Object.entries(packageJson.scripts ?? {});

    const matches = scripts.flatMap(([name, command]) =>
      staleExecutablePatterns
        .filter((pattern) => pattern.test(command))
        .map((pattern) => `${name}: ${pattern.source}`),
    );

    expect(matches).toEqual([]);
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
