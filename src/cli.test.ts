import { mkdir, rm, symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";

import { describe, expect, test } from "vitest";

import { isMain, parseArgs } from "./cli.js";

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

  test("marks unsupported wallet command as unknown", () => {
    expect(parseArgs(["wallet"]).unknown).toEqual(["wallet"]);
  });

  test("marks unsupported chain command as unknown", () => {
    expect(parseArgs(["chain", "solana"]).unknown).toEqual(["chain", "solana"]);
  });

  test("marks unsupported partners command as unknown", () => {
    expect(parseArgs(["partners"]).unknown).toEqual(["partners"]);
  });

  test("marks unsupported doctor command as unknown", () => {
    expect(parseArgs(["doctor"]).unknown).toEqual(["doctor"]);
  });
});

describe("CLI entrypoint detection", () => {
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
