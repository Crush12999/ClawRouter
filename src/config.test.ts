import { afterEach, describe, expect, it } from "vitest";

import {
  DEFAULT_DEEPSEEK_BASE_URL,
  DEFAULT_ROUTER_PORT,
  parseHeaderJson,
  resolveDeepSeekConfig,
} from "./config.js";

const ORIGINAL_ENV = { ...process.env };

afterEach(() => {
  process.env = { ...ORIGINAL_ENV };
});

describe("DeepSeek router config", () => {
  it("uses defaults", () => {
    delete process.env.DEEPSEEK_API_KEY;
    delete process.env.DEEPSEEK_BASE_URL;
    delete process.env.DEEPSEEK_ROUTER_PORT;
    delete process.env.DEEPSEEK_ROUTER_HEADERS;

    const cfg = resolveDeepSeekConfig();
    expect(cfg.baseUrl).toBe(DEFAULT_DEEPSEEK_BASE_URL);
    expect(cfg.port).toBe(DEFAULT_ROUTER_PORT);
    expect(cfg.defaultModel).toBe("auto");
    expect(cfg.sessionPinning).toBe(true);
    expect(cfg.headers).toEqual({});
  });

  it("uses environment variables", () => {
    process.env.DEEPSEEK_API_KEY = "env-key";
    process.env.DEEPSEEK_BASE_URL = "https://example.test/custom/";
    process.env.DEEPSEEK_ROUTER_PORT = "9444";
    process.env.DEEPSEEK_ROUTER_HEADERS = JSON.stringify({ "X-Team": "alpha" });

    const cfg = resolveDeepSeekConfig();
    expect(cfg.apiKey).toBe("env-key");
    expect(cfg.baseUrl).toBe("https://example.test/custom");
    expect(cfg.port).toBe(9444);
    expect(cfg.headers).toEqual({ "X-Team": "alpha" });
  });

  it("lets plugin config override env", () => {
    process.env.DEEPSEEK_API_KEY = "env-key";
    process.env.DEEPSEEK_BASE_URL = "https://env.test";

    const cfg = resolveDeepSeekConfig({
      apiKey: "plugin-key",
      baseUrl: "https://plugin.test/",
      headers: { Authorization: "Custom token" },
      port: 9555,
      sessionPinning: false,
    });

    expect(cfg.apiKey).toBe("plugin-key");
    expect(cfg.baseUrl).toBe("https://plugin.test");
    expect(cfg.port).toBe(9555);
    expect(cfg.sessionPinning).toBe(false);
    expect(cfg.headers).toEqual({ Authorization: "Custom token" });
  });

  it("rejects invalid headers JSON", () => {
    expect(() => parseHeaderJson("{bad json")).toThrow("DEEPSEEK_ROUTER_HEADERS");
  });

  it("rejects headers JSON arrays", () => {
    expect(() => parseHeaderJson("[]")).toThrow("DEEPSEEK_ROUTER_HEADERS");
  });

  it("rejects headers JSON primitives", () => {
    expect(() => parseHeaderJson("42")).toThrow("DEEPSEEK_ROUTER_HEADERS");
  });

  it("rejects non-string header values", () => {
    expect(() => parseHeaderJson(JSON.stringify({ "X-Team": 123 }))).toThrow(
      "DEEPSEEK_ROUTER_HEADERS",
    );
  });

  it("ignores invalid port values", () => {
    process.env.DEEPSEEK_ROUTER_PORT = "not-a-port";
    expect(resolveDeepSeekConfig().port).toBe(DEFAULT_ROUTER_PORT);
  });

  it("ignores partially numeric port values", () => {
    process.env.DEEPSEEK_ROUTER_PORT = "123abc";
    expect(resolveDeepSeekConfig().port).toBe(DEFAULT_ROUTER_PORT);
  });
});
