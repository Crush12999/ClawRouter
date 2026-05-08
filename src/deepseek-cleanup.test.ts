import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

const srcDir = path.resolve(__dirname);
const projectDir = path.dirname(srcDir);
const srcRoot = "src";
const testRoot = "test";
const scriptsRoot = "scripts";
const legacyAccountTerm = ["wal", "let"].join("");
const legacyPaymentTerm = ["x", "402"].join("");
const legacySettlementTerm = ["pay", "ment"].join("");
const legacyCoinTerm = ["US", "DC"].join("");
const legacyChainTerm = ["So", "lana"].join("");
const legacyEthClientTerm = ["vi", "em"].join("");
const legacyBrandTerm = ["Block", "Run"].join("");
const legacyBrandUpperTerm = ["BLOCK", "RUN"].join("");
const legacyDoctorTerm = ["doc", "tor"].join("");
const legacyExcludeModelsTerm = ["exclude", "-models"].join("");
const legacyMcpConfigTerm = ["mcp", "-config"].join("");
const legacySpendControlTerm = ["spend", "-control"].join("");
const legacyWebSearchTerm = ["web", "-search"].join("");
const legacyPartnersTerm = ["part", "ners"].join("");
const legacyProfileInjectorTerm = ["inject", "Auth", "Profile"].join("");
const legacyProviderCredentialTerm = ["Provider", "Auth"].join("");
const legacyCredentialProfileTerm = ["Auth", "Profile"].join("");

function projectPath(...parts: string[]): string {
  return parts.join("/");
}

function legacyFileName(...parts: string[]): string {
  return parts.join("");
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const removedSourceFiles = [
  legacyFileName("auth", ".ts"),
  legacyFileName("balance", ".ts"),
  legacyFileName(legacyDoctorTerm, ".ts"),
  legacyFileName(legacyExcludeModelsTerm, ".ts"),
  legacyFileName(legacyMcpConfigTerm, ".ts"),
  "proxy.ts",
  legacyFileName(legacySpendControlTerm, ".ts"),
  legacyFileName(legacyWebSearchTerm, "-provider.ts"),
  legacyFileName(legacyPaymentTerm, "-sdk.ts"),
  legacyPartnersTerm,
];

const removedTestFiles = new Set([
  projectPath(srcRoot, "error-classification.test.ts"),
  projectPath(srcRoot, legacyFileName(legacyExcludeModelsTerm, ".test.ts")),
  projectPath(srcRoot, legacyFileName(legacyExcludeModelsTerm, ".integration.test.ts")),
  projectPath(srcRoot, legacyFileName(legacyMcpConfigTerm, ".test.ts")),
  projectPath(srcRoot, "proxy.blockrun-exa.test.ts"),
  projectPath(srcRoot, "proxy.cost.test.ts"),
  projectPath(srcRoot, "proxy.debrand.test.ts"),
  projectPath(srcRoot, "proxy.degraded-response.test.ts"),
  projectPath(srcRoot, "proxy.image-download.test.ts"),
  projectPath(srcRoot, "proxy.modal-sandbox.test.ts"),
  projectPath(srcRoot, "proxy.models-endpoint.test.ts"),
  projectPath(srcRoot, "proxy.multiturn-thinking.test.ts"),
  projectPath(srcRoot, legacyFileName("proxy.", legacySettlementTerm, "-chain-reuse.test.ts")),
  projectPath(srcRoot, "proxy.session-pinning.test.ts"),
  projectPath(srcRoot, "proxy.solana-resilience.test.ts"),
  projectPath(srcRoot, "proxy.tool-forwarding.test.ts"),
  projectPath(srcRoot, legacyFileName(legacySpendControlTerm, ".test.ts")),
  projectPath(srcRoot, "update-hint.test.ts"),
  projectPath(srcRoot, legacyFileName(legacyAccountTerm, ".test.ts")),
  projectPath(srcRoot, legacyFileName(legacyWebSearchTerm, "-provider.test.ts")),
  projectPath(srcRoot, legacyFileName(legacyPaymentTerm, "-sdk.test.ts")),
  projectPath(testRoot, "integration", "debug-command.test.ts"),
  projectPath(testRoot, "integration", legacyFileName(legacyExcludeModelsTerm, ".test.ts")),
  projectPath(testRoot, "integration", "full-flow.test.ts"),
  projectPath(testRoot, "integration", "lifecycle.test.ts"),
  projectPath(testRoot, "integration", "multiturn-reasoning.test.ts"),
  projectPath(testRoot, "integration", "setup.ts"),
  projectPath(testRoot, "integration", "sse-error-format.test.ts"),
  projectPath(testRoot, legacyFileName("transform-", legacySettlementTerm, "-error.test.ts")),
  projectPath(testRoot, "Dockerfile.install-test"),
  projectPath(testRoot, "Dockerfile.test"),
  projectPath(testRoot, "compression.ts"),
  projectPath(testRoot, "docker-install-tests.sh"),
  projectPath(testRoot, "docker-install", "Dockerfile.openclaw-2026.5"),
  projectPath(testRoot, "docker-install", "run-openclaw-e2e.sh"),
  projectPath(testRoot, "docker", "Dockerfile.edge-cases"),
  projectPath(testRoot, "docker", "edge-case-tests.sh"),
  projectPath(testRoot, "docker", "run-edge-cases.sh"),
  projectPath(testRoot, "docker", "test-scenarios", ".gitkeep"),
  projectPath(testRoot, "e2e-tool-id-sanitization.ts"),
  projectPath(testRoot, "e2e.ts"),
  projectPath(testRoot, "fallback.ts"),
  projectPath(testRoot, "google-messages.ts"),
  projectPath(testRoot, "integration", "Dockerfile"),
  projectPath(testRoot, "integration", "docker-compose.yml"),
  projectPath(testRoot, legacyFileName("manual-", legacyAccountTerm, "-test.sh")),
  projectPath(testRoot, "proxy-reuse.ts"),
  projectPath(testRoot, "resilience-errors.ts"),
  projectPath(testRoot, "resilience-lifecycle.ts"),
  projectPath(testRoot, "resilience-stability.ts"),
  projectPath(testRoot, "run-docker-test.sh"),
  projectPath(testRoot, legacyFileName("smoke-", legacyAccountTerm, "-scenarios.ts")),
  projectPath(testRoot, legacyFileName("test-balance", "-integration.ts")),
  projectPath(testRoot, legacyFileName("test-balance", ".ts")),
  projectPath(testRoot, "test-clawrouter.mjs"),
  projectPath(testRoot, "test-e2e.mjs"),
  projectPath(testRoot, "test-e2e.ts"),
  projectPath(testRoot, "test-model-selection.sh"),
  projectPath(testRoot, legacyFileName("test-", legacyChainTerm.toLowerCase(), "-e2e.ts")),
  projectPath(testRoot, legacyFileName("test-", legacyAccountTerm, "-persistence.ts")),
]);

const removedScriptFiles = new Set([
  projectPath(scriptsRoot, "benchmark.py"),
  projectPath(scriptsRoot, "e2e-multiturn.mjs"),
  projectPath(scriptsRoot, "reinstall.sh"),
  projectPath(scriptsRoot, "uninstall.sh"),
  projectPath(scriptsRoot, "update.ps1"),
  projectPath(scriptsRoot, "update.sh"),
]);

const removedExecutableFiles = new Set([...removedTestFiles, ...removedScriptFiles]);

const bannedSourceTerms = [
  legacyPaymentTerm,
  legacyCoinTerm,
  legacyChainTerm,
  legacyBrandTerm,
  legacyBrandUpperTerm,
  legacyAccountTerm,
  legacyPartnersTerm,
  legacyDoctorTerm,
  legacyWebSearchTerm,
  legacyMcpConfigTerm,
  legacyExcludeModelsTerm,
  legacySpendControlTerm,
  legacyFileName(legacySettlementTerm, "-preauth"),
  legacyProfileInjectorTerm,
  legacyProviderCredentialTerm,
  legacyCredentialProfileTerm,
];

const staleExecutablePatterns = [
  new RegExp(
    `(?:^|["'\\s../])src/(?:${[
      "proxy",
      "auth",
      legacyAccountTerm,
      "balance",
      `${legacyPaymentTerm}-sdk`,
      legacyMcpConfigTerm,
      legacyExcludeModelsTerm,
      legacySpendControlTerm,
      legacyFileName(legacyWebSearchTerm, "-provider"),
    ]
      .map(escapeRegex)
      .join("|")})\\.(?:js|ts)\\b`,
  ),
  new RegExp(
    `(?:@${legacyPaymentTerm}/(?:core|evm|fetch|svm)|@${legacyChainTerm.toLowerCase()}/kit|${legacyEthClientTerm}(?:/accounts)?)`,
  ),
];

const executableEntryExtensions = new Set([".json", ".sh", ".ps1", ".yml", ".yaml", ".md"]);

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

function isExecutableOrConfigEntry(file: string): boolean {
  const rel = relativeProjectPath(file);
  const base = path.basename(rel);
  return (
    rel === "package.json" ||
    rel === "CLAUDE.md" ||
    rel === "CONTRIBUTING.md" ||
    rel.startsWith(".github/workflows/") ||
    rel.startsWith(`${testRoot}/`) ||
    rel.startsWith(`${scriptsRoot}/`) ||
    base === "Dockerfile" ||
    base.startsWith("Dockerfile.") ||
    (rel.startsWith(".github/") && executableEntryExtensions.has(path.extname(base)))
  );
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

  it("does not keep tests for deleted account, proxy, settlement, MCP, and partner code", () => {
    const projectFiles = new Set(walkFiles(projectDir).map(relativeProjectPath));

    expect(
      [...removedTestFiles].filter((file) => projectFiles.has(file)),
      "obsolete tests should stay removed",
    ).toEqual([]);
  });

  it("does not keep legacy maintenance scripts for deleted settlement and account flows", () => {
    const projectFiles = new Set(walkFiles(projectDir).map(relativeProjectPath));

    expect(
      [...removedScriptFiles].filter((file) => projectFiles.has(file)),
      "obsolete scripts should stay removed",
    ).toEqual([]);
  });

  it("does not keep executable or config entries that point to deleted files", () => {
    const filesToScan = walkFiles(projectDir).filter((file) => {
      const rel = relativeProjectPath(file);
      return (
        statSync(file).isFile() &&
        !rel.startsWith("node_modules/") &&
        !rel.startsWith("dist/") &&
        rel !== relativeProjectPath(__filename) &&
        isExecutableOrConfigEntry(file)
      );
    });

    const matches = filesToScan.flatMap((file) => {
      const contents = readFileSync(file, "utf8");
      return [...removedExecutableFiles]
        .filter((removedFile) => contents.includes(removedFile))
        .map((removedFile) => `${relativeProjectPath(file)}: ${removedFile}`);
    });

    expect(matches).toEqual([]);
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
