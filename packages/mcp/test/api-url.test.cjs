"use strict";

const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const { join } = require("node:path");
const test = require("node:test");

const { resolveApiBase } = require("../dist/api-url.js");
const { createNamingSignalMcpServer } = require("../dist/server-core.js");

const ENTRY = join(__dirname, "..", "dist", "index.js");
const TEST_KEY = "ns_test_key_not_real";

function neverFetch() {
  throw new Error("no request may be sent in this test");
}

test("https origins are accepted and normalized", () => {
  assert.equal(resolveApiBase("https://namingsignal.com/"), "https://namingsignal.com");
});

test("plain http is accepted only for loopback hosts", () => {
  for (const base of ["http://localhost:3000", "http://127.0.0.1:8080", "http://[::1]:3000"]) {
    assert.equal(resolveApiBase(base), base);
  }
  for (const base of ["http://namingsignal.com", "http://localhost.example.com", "http://192.168.1.10:3000"]) {
    assert.throws(() => resolveApiBase(base), /Refusing to call .* over plain http/, base);
  }
  assert.throws(() => resolveApiBase("ftp://namingsignal.com"), /Unsupported/);
});

test("the server factory refuses a plain http origin with a key configured", () => {
  assert.throws(
    () => createNamingSignalMcpServer({ baseUrl: "http://api.example.com", apiKey: TEST_KEY, fetchImpl: neverFetch }),
    /Refusing to call http:\/\/api\.example\.com over plain http/,
  );
});

test("the server factory accepts https and a localhost development server", () => {
  for (const baseUrl of [undefined, "https://namingsignal.com", "http://localhost:3000", "http://127.0.0.1:3000"]) {
    assert.ok(createNamingSignalMcpServer({ baseUrl, apiKey: TEST_KEY, fetchImpl: neverFetch }));
  }
});

test("the stdio entry exits with a clear error for a plain http NAMING_SIGNAL_API_URL", () => {
  const result = spawnSync(process.execPath, [ENTRY], {
    env: { ...process.env, NAMING_SIGNAL_API_KEY: TEST_KEY, NAMING_SIGNAL_API_URL: "http://api.example.com" },
    input: "",
    encoding: "utf8",
    timeout: 10_000,
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Refusing to call http:\/\/api\.example\.com over plain http/);
  assert.doesNotMatch(result.stderr, new RegExp(TEST_KEY));
});
