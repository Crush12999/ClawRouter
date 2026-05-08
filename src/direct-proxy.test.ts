import http, { type IncomingMessage, type ServerResponse } from "node:http";

import { afterEach, describe, expect, it } from "vitest";

import { startDirectProxy, type DirectProxyHandle } from "./direct-proxy.js";

type UpstreamRequest = {
  body: Record<string, unknown>;
  headers: IncomingMessage["headers"];
};

type UpstreamResponse = {
  status: number;
  headers?: Record<string, string>;
  body?: Record<string, unknown>;
};

type UpstreamHandle = {
  baseUrl: string;
  requests: UpstreamRequest[];
  queue: UpstreamResponse[];
  close: () => Promise<void>;
};

const openServers: Array<{ close: () => Promise<void> }> = [];

afterEach(async () => {
  await Promise.all(openServers.splice(0).map((server) => server.close()));
});

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let body = "";
    req.setEncoding("utf8");
    req.on("data", (chunk) => {
      body += chunk;
    });
    req.on("end", () => resolve(body));
    req.on("error", reject);
  });
}

function listen(server: http.Server): Promise<number> {
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      server.off("error", reject);
      const address = server.address();
      if (!address || typeof address === "string") {
        reject(new Error("server did not bind to a TCP port"));
        return;
      }
      resolve(address.port);
    });
  });
}

function closeServer(server: http.Server): Promise<void> {
  return new Promise((resolve, reject) => {
    server.close((err) => {
      if (err) reject(err);
      else resolve();
    });
  });
}

async function createUpstream(
  handler?: (body: Record<string, unknown>, req: IncomingMessage) => UpstreamResponse,
): Promise<UpstreamHandle> {
  const requests: UpstreamRequest[] = [];
  const queue: UpstreamResponse[] = [];
  const server = http.createServer(async (req: IncomingMessage, res: ServerResponse) => {
    if (req.method !== "POST" || req.url !== "/v1/chat/completions") {
      res.writeHead(404).end();
      return;
    }

    const body = JSON.parse(await readBody(req)) as Record<string, unknown>;
    requests.push({ body, headers: req.headers });

    const response = queue.shift() ?? handler?.(body, req) ?? { status: 200 };
    const responseBody = response.body ?? {
      id: `chatcmpl-${requests.length}`,
      object: "chat.completion",
      model: body.model,
      choices: [{ message: { role: "assistant", content: "ok" } }],
    };

    res
      .writeHead(response.status, { "content-type": "application/json", ...response.headers })
      .end(JSON.stringify(responseBody));
  });

  const port = await listen(server);
  const handle = {
    baseUrl: `http://127.0.0.1:${port}`,
    requests,
    queue,
    close: () => closeServer(server),
  };
  openServers.push(handle);
  return handle;
}

async function createProxy(upstream: UpstreamHandle): Promise<DirectProxyHandle> {
  const proxy = await startDirectProxy({
    baseUrl: upstream.baseUrl,
    apiKey: "test-key",
    headers: { "X-Team": "alpha" },
    port: 0,
  });
  openServers.push(proxy);
  return proxy;
}

async function postChat(
  proxy: DirectProxyHandle,
  body: Record<string, unknown>,
  headers: Record<string, string> = {},
): Promise<Response> {
  return fetch(`${proxy.baseUrl}/v1/chat/completions`, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
}

describe("DeepSeek direct proxy", () => {
  it("serves health and the DeepSeek model list", async () => {
    const upstream = await createUpstream();
    const proxy = await createProxy(upstream);

    const health = await fetch(`${proxy.baseUrl}/health`);
    await expect(health.json()).resolves.toEqual({
      status: "ok",
      provider: "deepseek-router",
      baseUrl: upstream.baseUrl,
    });

    const models = await fetch(`${proxy.baseUrl}/v1/models`);
    const json = (await models.json()) as { data: Array<{ id: string; owned_by: string }> };

    expect(json.data.map((model) => model.id)).toEqual([
      "auto",
      "deepseek-v4-flash",
      "deepseek-v4-pro",
    ]);
    expect(json.data.map((model) => model.owned_by)).toEqual([
      "deepseek-router",
      "deepseek-router",
      "deepseek-router",
    ]);
  });

  it("routes simple auto requests to flash and injects configured headers", async () => {
    const upstream = await createUpstream();
    const proxy = await createProxy(upstream);

    const response = await postChat(proxy, {
      model: "auto",
      messages: [{ role: "user", content: "what is JSON?" }],
    });

    expect(response.status).toBe(200);
    expect(response.headers.get("x-deepseek-router-model")).toBe("deepseek-v4-flash");
    expect(response.headers.get("x-deepseek-router-routed")).toBe("true");
    expect(response.headers.get("x-deepseek-router-fallback")).toBe("false");
    expect(upstream.requests).toHaveLength(1);
    expect(upstream.requests[0].body.model).toBe("deepseek-v4-flash");
    expect(upstream.requests[0].headers.authorization).toBe("Bearer test-key");
    expect(upstream.requests[0].headers["x-team"]).toBe("alpha");
  });

  it("preserves client Authorization when configured headers do not override it", async () => {
    const upstream = await createUpstream();
    const proxy = await createProxy(upstream);

    const response = await postChat(
      proxy,
      {
        model: "auto",
        messages: [{ role: "user", content: "what is JSON?" }],
      },
      { Authorization: "Client token" },
    );

    expect(response.status).toBe(200);
    expect(upstream.requests[0].headers.authorization).toBe("Client token");
  });

  it("routes tool requests to pro and pins the session to pro", async () => {
    const upstream = await createUpstream();
    const proxy = await createProxy(upstream);

    const sessionHeaders = { "x-session-id": "session-1" };
    const toolResponse = await postChat(
      proxy,
      {
        model: "auto",
        messages: [{ role: "user", content: "get the weather" }],
        tools: [{ type: "function", function: { name: "get_weather" } }],
      },
      sessionHeaders,
    );
    const simpleResponse = await postChat(
      proxy,
      {
        model: "auto",
        messages: [{ role: "user", content: "what is JSON?" }],
      },
      sessionHeaders,
    );

    expect(toolResponse.status).toBe(200);
    expect(simpleResponse.status).toBe(200);
    expect(upstream.requests.map((request) => request.body.model)).toEqual([
      "deepseek-v4-pro",
      "deepseek-v4-pro",
    ]);
    expect(simpleResponse.headers.get("x-deepseek-router-model")).toBe("deepseek-v4-pro");
  });

  it("does not downgrade explicit pro requests and forwards final retryable upstream body", async () => {
    const upstream = await createUpstream();
    upstream.queue.push({ status: 503, body: { error: { message: "upstream down" } } });
    const proxy = await createProxy(upstream);

    const response = await postChat(proxy, {
      model: "deepseek-v4-pro",
      messages: [{ role: "user", content: "prove this" }],
    });
    const body = await response.text();

    expect(response.status).toBe(503);
    expect(body).toContain("upstream down");
    expect(response.headers.get("x-deepseek-router-model")).toBe("deepseek-v4-pro");
    expect(response.headers.get("x-deepseek-router-fallback")).toBe("false");
    expect(upstream.requests.map((request) => request.body.model)).toEqual(["deepseek-v4-pro"]);
  });

  it("falls back from explicit flash to pro on retryable upstream failure", async () => {
    const upstream = await createUpstream();
    upstream.queue.push(
      {
        status: 503,
        body: { error: "busy", ignored: "x".repeat(256_000) },
      },
      { status: 200, body: { choices: [{ message: { content: "pro ok" } }] } },
    );
    const proxy = await createProxy(upstream);

    const response = await postChat(proxy, {
      model: "deepseek-v4-flash",
      messages: [{ role: "user", content: "what is JSON?" }],
    });
    const body = await response.text();

    expect(response.status).toBe(200);
    expect(body).toContain("pro ok");
    expect(body).not.toContain("busy");
    expect(response.headers.get("x-deepseek-router-model")).toBe("deepseek-v4-pro");
    expect(response.headers.get("x-deepseek-router-fallback")).toBe("true");
    expect(upstream.requests.map((request) => request.body.model)).toEqual([
      "deepseek-v4-flash",
      "deepseek-v4-pro",
    ]);
  });

  it("forwards final pro retryable body after flash fallback also fails", async () => {
    const upstream = await createUpstream();
    upstream.queue.push(
      { status: 503, body: { error: { message: "flash down" } } },
      { status: 503, body: { error: { message: "pro down" } } },
    );
    const proxy = await createProxy(upstream);

    const response = await postChat(proxy, {
      model: "deepseek-v4-flash",
      messages: [{ role: "user", content: "what is JSON?" }],
    });
    const body = await response.text();

    expect(response.status).toBe(503);
    expect(body).toContain("pro down");
    expect(response.headers.get("x-deepseek-router-model")).toBe("deepseek-v4-pro");
    expect(response.headers.get("x-deepseek-router-fallback")).toBe("true");
    expect(upstream.requests.map((request) => request.body.model)).toEqual([
      "deepseek-v4-flash",
      "deepseek-v4-pro",
    ]);
  });

  it("does not let upstream override router headers", async () => {
    const upstream = await createUpstream();
    upstream.queue.push({
      status: 200,
      headers: {
        "x-deepseek-router-model": "malicious",
        "x-deepseek-router-fallback": "malicious",
      },
    });
    const proxy = await createProxy(upstream);

    const response = await postChat(proxy, {
      model: "auto",
      messages: [{ role: "user", content: "what is JSON?" }],
    });

    expect(response.status).toBe(200);
    expect(response.headers.get("x-deepseek-router-model")).toBe("deepseek-v4-flash");
    expect(response.headers.get("x-deepseek-router-fallback")).toBe("false");
  });

  it("rejects unsupported models", async () => {
    const upstream = await createUpstream();
    const proxy = await createProxy(upstream);

    const response = await postChat(proxy, {
      model: "blockrun/auto",
      messages: [{ role: "user", content: "hello" }],
    });
    const body = await response.text();

    expect(response.status).toBe(400);
    expect(body).toContain("Supported models");
    expect(upstream.requests).toHaveLength(0);
  });
});
