import { describe, expect, test } from "vitest";

import { parseArgs } from "./cli.js";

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
