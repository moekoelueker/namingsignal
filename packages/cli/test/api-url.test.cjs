"use strict";

const assert = require("node:assert/strict");
const { spawnSync, spawn } = require("node:child_process");
const { createServer } = require("node:http");
const { join } = require("node:path");
const test = require("node:test");

const { resolveApiBase } = require("../dist/api-url.js");

const CLI = join(__dirname, "..", "dist", "index.js");
const TEST_KEY = "ns_test_key_not_real";

test("https origins are accepted and normalized", () => {
  assert.equal(resolveApiBase("https://namingsignal.com/"), "https://namingsignal.com");
  assert.equal(resolveApiBase("  https://api.example.com/base//  "), "https://api.example.com/base");
});

test("plain http is accepted only for loopback hosts", () => {
  for (const base of ["http://localhost:3000", "http://LOCALHOST:3000/", "http://127.0.0.1:8080", "http://[::1]:3000"]) {
    assert.equal(resolveApiBase(base), base.replace(/\/+$/, ""));
  }
  for (const base of [
    "http://namingsignal.com",
    "http://api.example.com:3000",
    "http://localhost.example.com",
    "http://127.0.0.1.example.com",
    "http://10.0.0.5:3000",
    "http://0.0.0.0:3000",
  ]) {
    assert.throws(() => resolveApiBase(base), /Refusing to call .* over plain http/, base);
  }
});

test("other schemes and malformed values are refused", () => {
  assert.throws(() => resolveApiBase("ftp://namingsignal.com"), /Unsupported NamingSignal API URL scheme "ftp:"/);
  assert.throws(() => resolveApiBase("file:///etc/passwd"), /Unsupported/);
  assert.throws(() => resolveApiBase("namingsignal.com"), /not a valid URL/);
});

test("the refusal never echoes URL credentials", () => {
  assert.throws(() => resolveApiBase("http://user:secret@api.example.com"), (error) => {
    assert.doesNotMatch(error.message, /secret/);
    return true;
  });
});

test("the CLI refuses a plain http API URL before sending the key", () => {
  const result = spawnSync(process.execPath, [CLI, "health", "--api", "http://api.example.com"], {
    env: { ...process.env, NAMING_SIGNAL_API_KEY: TEST_KEY, NAMING_SIGNAL_API_URL: "" },
    encoding: "utf8",
  });
  assert.equal(result.status, 2);
  assert.match(result.stderr, /Refusing to call http:\/\/api\.example\.com over plain http/);
  assert.doesNotMatch(result.stderr + result.stdout, new RegExp(TEST_KEY));
});

test("the CLI refuses a plain http NAMING_SIGNAL_API_URL too", () => {
  const result = spawnSync(process.execPath, [CLI, "health"], {
    env: { ...process.env, NAMING_SIGNAL_API_KEY: TEST_KEY, NAMING_SIGNAL_API_URL: "http://api.example.com" },
    encoding: "utf8",
  });
  assert.equal(result.status, 2);
  assert.match(result.stderr, /Refusing to call/);
});

test("the CLI still talks to a local http server on 127.0.0.1", async () => {
  let authorization;
  const server = createServer((request, response) => {
    authorization = request.headers.authorization;
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify({ ok: true }));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  try {
    const child = spawn(process.execPath, [CLI, "health", "--api", `http://127.0.0.1:${port}`], {
      env: { ...process.env, NAMING_SIGNAL_API_KEY: TEST_KEY, NAMING_SIGNAL_API_URL: "" },
    });
    let stdout = "";
    child.stdout.on("data", (chunk) => { stdout += chunk; });
    const status = await new Promise((resolve) => child.on("close", resolve));
    assert.equal(status, 0);
    assert.deepEqual(JSON.parse(stdout), { ok: true });
    assert.equal(authorization, `Bearer ${TEST_KEY}`);
  } finally {
    server.close();
  }
});
