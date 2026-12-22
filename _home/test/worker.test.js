// Tests for src/worker.js: the guards in front of the email address and the contact form.
// Turnstile and the send_email binding are faked; nothing leaves the machine.
import { afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/worker.js";

const ORIGIN = "https://abdyas.dev";
const ENV_BASE = {
  TURNSTILE_SECRET: "test-secret",
  PUBLIC_EMAIL: "shown@example.com",
  CONTACT_EMAIL: "inbox@example.com",
  FROM_EMAIL: "contact@example.com",
};

let turnstileCalls, sent, env, turnstileAnswer;
const realFetch = globalThis.fetch;
const realWarn = console.warn;
const realError = console.error;

beforeEach(() => {
  turnstileCalls = [];
  sent = [];
  turnstileAnswer = { success: true };
  env = { ...ENV_BASE, EMAIL: { send: async msg => sent.push(msg) } };
  globalThis.fetch = async (url, init) => {
    turnstileCalls.push({ url, form: Object.fromEntries(init.body.entries()) });
    if (turnstileAnswer instanceof Error) throw turnstileAnswer;
    return Response.json(turnstileAnswer);
  };
  console.warn = console.error = () => {};
});
afterEach(() => {
  globalThis.fetch = realFetch;
  console.warn = realWarn;
  console.error = realError;
});

/** A browser-like call to the API; override any part. */
function call(path, { method = "POST", origin = ORIGIN, type = "application/json", body, ip } = {}) {
  const headers = {};
  if (origin) headers.Origin = origin;
  if (type) headers["content-type"] = type;
  if (ip) headers["CF-Connecting-IP"] = ip;
  const init = { method, headers };
  if (method !== "GET") init.body = typeof body === "string" ? body : JSON.stringify(body ?? {});
  return worker.fetch(new Request(ORIGIN + path, init), env);
}
const contact = fields => call("/api/contact", { body: { token: "ok", name: "Ann", email: "ann@example.com", message: "Hi", ...fields } });

// --- guards shared by both endpoints ---

test("a GET is refused and never reaches Turnstile", async () => {
  const res = await call("/api/email", { method: "GET" });
  assert.equal(res.status, 405);
  assert.equal(turnstileCalls.length, 0);
});

test("a request from another site is refused and never reaches Turnstile", async () => {
  const res = await call("/api/email", { origin: "https://evil.example.com", body: { token: "ok" } });
  assert.equal(res.status, 403);
  assert.equal(turnstileCalls.length, 0);
});

test("a request without an Origin header is refused", async () => {
  const res = await call("/api/email", { origin: null, body: { token: "ok" } });
  assert.equal(res.status, 403);
});

test("a body that is not JSON is refused before Turnstile", async () => {
  assert.equal((await call("/api/email", { type: "text/plain", body: "x" })).status, 415);
  assert.equal((await call("/api/email", { body: "{not json" })).status, 400);
  assert.equal(turnstileCalls.length, 0);
});

test("a missing or overlong token is refused without asking Turnstile", async () => {
  assert.equal((await call("/api/email", { body: {} })).status, 403);
  assert.equal((await call("/api/email", { body: { token: "x".repeat(2049) } })).status, 403);
  assert.equal(turnstileCalls.length, 0);
});

test("a token Turnstile rejects reveals nothing and sends nothing", async () => {
  turnstileAnswer = { success: false, "error-codes": ["invalid-input-response"] };
  const email = await call("/api/email", { body: { token: "bad" } });
  const sentRes = await contact({ token: "bad" });
  assert.equal(email.status, 403);
  assert.equal((await email.text()).includes(ENV_BASE.PUBLIC_EMAIL), false);
  assert.equal(sentRes.status, 403);
  assert.equal(sent.length, 0);
});

test("a Turnstile outage is 503 (try later), not a bot verdict, and reveals nothing", async () => {
  turnstileAnswer = new Error("network down");
  const res = await call("/api/email", { body: { token: "ok" } });
  assert.equal(res.status, 503);
  const text = await res.text();
  assert.equal(text.includes(ENV_BASE.PUBLIC_EMAIL), false);
  assert.match(JSON.parse(text).error, /try again later/);
  assert.equal((await contact({})).status, 503);
  assert.equal(sent.length, 0);
});

test("an error page from Turnstile counts as an outage, not a pass", async () => {
  globalThis.fetch = async () => new Response("<html>bad gateway</html>", { status: 502 });
  assert.equal((await call("/api/email", { body: { token: "ok" } })).status, 503);
});

test("an unknown API path is 404", async () => {
  assert.equal((await call("/api/nope", { body: {} })).status, 404);
});

// --- /api/email ---

test("a verified visitor gets the public address, never the inbox", async () => {
  const res = await call("/api/email", { body: { token: "ok" }, ip: "203.0.113.7" });
  assert.equal(res.status, 200);
  const text = await res.text();
  assert.deepEqual(JSON.parse(text), { email: ENV_BASE.PUBLIC_EMAIL });
  assert.equal(text.includes(ENV_BASE.CONTACT_EMAIL), false);
  assert.equal(res.headers.get("cache-control"), "no-store");
  assert.deepEqual(turnstileCalls[0].form, { secret: "test-secret", response: "ok", remoteip: "203.0.113.7" });
});

// --- /api/contact ---

test("a valid message goes to the inbox with reply-to set to the visitor", async () => {
  const res = await contact({ name: "  Ann  ", message: "Hello\nthere" });
  assert.equal(res.status, 200);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].to, ENV_BASE.CONTACT_EMAIL);
  assert.equal(sent[0].from.email, ENV_BASE.FROM_EMAIL);
  assert.deepEqual(sent[0].replyTo, { email: "ann@example.com", name: "Ann" });
  assert.match(sent[0].text, /^Hello\nthere\n/);
});

test("line breaks in the name cannot inject email headers", async () => {
  await contact({ name: "Ann\r\nBcc: victim@example.com" });
  assert.equal(sent[0].subject.includes("\n"), false);
  assert.equal(sent[0].replyTo.name, "Ann Bcc: victim@example.com");
});

test("an incomplete or oversized form is refused and nothing is sent", async () => {
  for (const fields of [
    { name: "  " },
    { message: "" },
    { email: "not-an-email" },
    { email: 42 },
    { name: "x".repeat(101) },
    { message: "x".repeat(4001) },
  ]) {
    assert.equal((await contact(fields)).status, 400, JSON.stringify(fields).slice(0, 40));
  }
  assert.equal(sent.length, 0);
});

test("a failed send answers with a generic error, not the cause", async () => {
  env.EMAIL.send = async () => {
    throw Object.assign(new Error("destination address not verified: inbox@example.com"), { code: "E" });
  };
  const res = await contact({});
  assert.equal(res.status, 500);
  assert.equal((await res.text()).includes("inbox@example.com"), false);
});

// --- the blog's contact form (cross-origin) ---

const BLOG = "https://blog.abdyas.dev";

test("the blog may send a message: preflight passes and the reply carries CORS headers", async () => {
  const pre = await call("/api/contact", { method: "OPTIONS", origin: BLOG });
  assert.equal(pre.status, 204);
  assert.equal(pre.headers.get("access-control-allow-origin"), BLOG);
  assert.equal(turnstileCalls.length, 0);
  const res = await call("/api/contact", { origin: BLOG, body: { token: "ok", name: "Ann", email: "ann@example.com", message: "Hi" } });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("access-control-allow-origin"), BLOG);
  assert.equal(sent.length, 1);
  assert.match(sent[0].text, /contact form on blog\.abdyas\.dev$/);
});

test("the blog may not reveal the email address", async () => {
  const res = await call("/api/email", { origin: BLOG, body: { token: "ok" } });
  assert.equal(res.status, 403);
  assert.equal(res.headers.get("access-control-allow-origin"), null);
  assert.equal(turnstileCalls.length, 0);
});

test("another site gets no CORS headers for the contact form and is refused", async () => {
  const pre = await call("/api/contact", { method: "OPTIONS", origin: "https://evil.example.com" });
  assert.equal(pre.headers.get("access-control-allow-origin"), null);
  const res = await call("/api/contact", { origin: "https://evil.example.com", body: { token: "ok", name: "A", email: "a@b.co", message: "x" } });
  assert.equal(res.status, 403);
  assert.equal(sent.length, 0);
});
