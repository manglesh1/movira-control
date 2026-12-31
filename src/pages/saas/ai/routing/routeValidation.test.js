import test from "node:test";
import assert from "node:assert/strict";
import { routeError } from "./routeValidation.js";

const primary = { provider: "gemini", model: "gemini-2.5-flash" };
const fallback = { provider: "openrouter", model: "openrouter/free" };
const route = { primary, fallback, configured: ["gemini", "openrouter"] };

test("saved keys and disabled fallback are supported", () => {
  assert.equal(routeError(route, {}), "");
  assert.equal(routeError({ ...route, fallback: null }, {}), "");
});

test("missing credentials, invalid IDs and repeated targets are rejected", () => {
  assert.match(routeError({ ...route, configured: ["gemini"] }, {}), /key/);
  assert.equal(routeError({ ...route, configured: ["gemini"] }, { openrouter: "example" }), "");
  assert.match(routeError({ ...route, primary: { ...primary, model: "bad model" } }, {}), /model ID/);
  assert.match(routeError({ ...route, fallback: primary }, {}), /different/);
});

test("local models can use distinct ports without cloud credentials", () => {
  const local = { provider: "local", model: "local-model", port: 11434 };
  assert.equal(routeError({ primary: local, fallback: { ...local, port: 11435 } }, {}), "");
  assert.match(routeError({ primary: { ...local, port: 80 } }, {}), /port/);
});
