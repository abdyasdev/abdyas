// Tests for worker/index.js through its fetch entry, on a real SQLite (node:sqlite) loaded
// with the real migrations, behind a D1-shaped adapter. Turnstile, Access keys, the assets
// binding, rate limits and the mail binding are faked; nothing leaves the machine.
import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import worker from "../worker/index.js";

const ORIGIN = "https://blog.example.com";
const TEAM = "example";
const AUD = "test-aud";
const OWNER = "owner@example.com";
const POST = "2026/first-post";
const OTHER_POST = "2026/second-post";
const MIGRATIONS = ["0001_responses.sql", "0002_post_claps.sql"]
  .map((file) => readFileSync(new URL(`../migrations/${file}`, import.meta.url), "utf8")).join("\n");
const HOST = new URL(ORIGIN).hostname;
const TURNSTILE_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

/** The part of the D1 API the worker uses, over node:sqlite. */
function d1(sqlite) {
  const prepare = (sql) => {
    let args = [];
    const statement = {
      bind(...values) { args = values; return statement; },
      async first() { return sqlite.prepare(sql).get(...args) ?? null; },
      async all() { return { results: sqlite.prepare(sql).all(...args) }; },
      async run() { sqlite.prepare(sql).run(...args); return { success: true }; },
    };
    return statement;
  };
  return {
    prepare,
    async batch(statements) {
      sqlite.exec("BEGIN");
      try {
        for (const s of statements) await s.run();
        sqlite.exec("COMMIT");
      } catch (e) { sqlite.exec("ROLLBACK"); throw e; }
    },
  };
}

// One RSA key pair plays Cloudflare Access; the worker fetches its public half as the JWKS.
const keyPair = await crypto.subtle.generateKey(
  { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]),
    hash: "SHA-256" }, true, ["sign", "verify"]);
const publicJwk = { ...(await crypto.subtle.exportKey("jwk", keyPair.publicKey)), kid: "k1" };
const b64url = (bytes) => Buffer.from(bytes).toString("base64url");

async function accessToken(claims = {}, header = {}) {
  const now = Math.floor(Date.now() / 1000);
  const head = b64url(JSON.stringify({ alg: "RS256", kid: "k1", ...header }));
  const body = b64url(JSON.stringify({
    aud: [AUD], iss: `https://${TEAM}.cloudflareaccess.com`, email: OWNER, exp: now + 600, ...claims }));
  const signature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", keyPair.privateKey,
    new TextEncoder().encode(`${head}.${body}`));
  return `${head}.${body}.${b64url(signature)}`;
}

let env, sqlite, token, turnstileCalls, turnstileAnswer, sent, limiterCalls, limitAnswer, waiting;

globalThis.fetch = async (url, init) => {
  if (url === TURNSTILE_URL) {
    turnstileCalls.push(Object.fromEntries(init.body.entries()));
    if (turnstileAnswer instanceof Error) throw turnstileAnswer;
    return Response.json(turnstileAnswer);
  }
  assert.equal(url, `https://${TEAM}.cloudflareaccess.com/cdn-cgi/access/certs`);
  return Response.json({ keys: [publicJwk] });
};
console.error = console.warn = () => {};

const limiter = (name) => ({
  async limit({ key }) { limiterCalls.push({ name, key }); return { success: limitAnswer[name] !== false }; },
});

/** A rate limit that really counts: `max` calls per key, then refuses. */
const counting = (name, max) => {
  const seen = new Map();
  return { async limit({ key }) {
    limiterCalls.push({ name, key });
    seen.set(key, (seen.get(key) ?? 0) + 1);
    return { success: seen.get(key) <= max };
  } };
};

beforeEach(async () => {
  sqlite = new DatabaseSync(":memory:");
  sqlite.exec("PRAGMA foreign_keys = ON;");
  sqlite.exec(MIGRATIONS);
  turnstileCalls = [];
  turnstileAnswer = { success: true, hostname: HOST };
  sent = [];
  limiterCalls = [];
  limitAnswer = {};
  waiting = [];
  env = {
    DB: d1(sqlite), ACCESS_TEAM: TEAM, ACCESS_AUD: AUD, OWNER_EMAIL: OWNER,
    TURNSTILE_SECRET: "test-secret", CONTACT_EMAIL: "inbox@example.com", FROM_EMAIL: "from@example.com",
    EMAIL: { send: async (msg) => { sent.push(msg); } },
    RATE_COUNT: limiter("count"), RATE_WRITE: limiter("write"), RATE_TOTAL: limiter("total"),
    // The built site: a post page exists only for the two known slugs.
    ASSETS: { async fetch(url) {
      const known = [POST, OTHER_POST].map((p) => `/post/${p}/`);
      return new Response("", { status: known.includes(new URL(url).pathname) ? 200 : 404 });
    } },
  };
  token = await accessToken();
});

/** A browser-like call; override any part. Waits for ctx.waitUntil work before returning. */
async function call(path, { method = "GET", body, origin = ORIGIN, type = "application/json",
  jwt, ip = "192.0.2.1", host = ORIGIN, raw } = {}) {
  const headers = { "CF-Connecting-IP": ip };
  if (jwt) headers["Cf-Access-Jwt-Assertion"] = jwt;
  if (method === "POST") {
    if (origin) headers.Origin = origin;
    if (type) headers["content-type"] = type;
  }
  const ctx = { waitUntil: (p) => waiting.push(p) };
  const res = await worker.fetch(new Request(host + path, {
    method, headers, body: method === "GET" ? undefined : (raw ?? JSON.stringify(body ?? {})) }), env, ctx);
  await Promise.all(waiting);
  return { status: res.status, headers: res.headers, body: await res.json() };
}
const admin = (path, opts = {}) => call(path, { jwt: token, ...opts });
const post = (path, body, opts = {}) => call(path, { method: "POST", body, ...opts });
const respond = (fields = {}, opts) =>
  post("/api/responses", { post: POST, name: "Ann", body: "Nice post", token: "ok", ...fields }, opts);

/** Insert a row directly; returns its id. */
function seed({ post = POST, parent = null, name = "Ann", body = "hello", status = "approved", author = 0, claps = 0 } = {}) {
  return Number(sqlite.prepare(
    "INSERT INTO responses (post, parent_id, name, body, status, is_author, claps) VALUES (?, ?, ?, ?, ?, ?, ?)")
    .run(post, parent, name, body, status, author, claps).lastInsertRowid);
}
const rows = () => sqlite.prepare("SELECT * FROM responses ORDER BY id").all();

// --- public: reading a post ---

test("a post's page data is its read count and its approved responses, replies included", async () => {
  sqlite.exec(`INSERT INTO reads (post, count) VALUES ('${POST}', 7)`);
  const top = seed({ name: "Ann", claps: 2 });
  seed({ parent: top, name: "abdyas", author: 1 });
  const { status, body } = await call(`/api/responses?post=${POST}`);
  assert.equal(status, 200);
  assert.equal(body.reads, 7);
  assert.deepEqual(body.responses.map((r) => [r.id, r.parent_id, r.is_author, r.claps]),
    [[top + 1, top, true, 0], [top, null, false, 2]]);
});

test("a post with nothing yet has zero reads and no responses", async () => {
  const { body } = await call(`/api/responses?post=${POST}`);
  assert.deepEqual(body, { reads: 0, claps: 0, responses: [] });
});

test("pending responses never show publicly, nor do responses of another post", async () => {
  seed({ status: "pending", body: "waiting" });
  seed({ post: OTHER_POST, body: "elsewhere" });
  const shown = seed({ body: "shown" });
  const { body } = await call(`/api/responses?post=${POST}`);
  assert.deepEqual(body.responses.map((r) => r.id), [shown]);
});

test("the newest approved responses come first", async () => {
  const ids = [seed(), seed(), seed()];
  const { body } = await call(`/api/responses?post=${POST}`);
  assert.deepEqual(body.responses.map((r) => r.id), ids.reverse());
});

test("a public response carries only the public fields", async () => {
  seed();
  const { body } = await call(`/api/responses?post=${POST}`);
  assert.deepEqual(Object.keys(body.responses[0]).sort(),
    ["body", "claps", "created_at", "id", "is_author", "name", "parent_id"]);
});

test("every API answer says no-store", async () => {
  assert.equal((await call(`/api/responses?post=${POST}`)).headers.get("cache-control"), "no-store");
  assert.equal((await respond()).headers.get("cache-control"), "no-store");
});

test("a slug that is not a built post is refused on every route and writes nothing", async () => {
  const bad = ["2026/nope", "../etc/passwd", "2026/../x", "2026%2Ffirst-post", "2026/First-Post",
    "2026/first-post/", `2026/${"a".repeat(200)}`, "", 5];
  for (const slug of bad) {
    assert.equal((await call(`/api/responses?post=${encodeURIComponent(slug)}`)).status, 404, String(slug));
    assert.equal((await post("/api/reads", { post: slug })).status, 404, String(slug));
    assert.equal((await respond({ post: slug })).status, 404, String(slug));
  }
  assert.equal((await call("/api/responses")).status, 404);
  assert.equal(sqlite.prepare("SELECT COUNT(*) AS n FROM reads").get().n, 0);
  assert.equal(rows().length, 0);
  assert.equal(turnstileCalls.length, 0);
  assert.equal((await post("/api/reads", { post: POST })).status, 200);
});

// --- public: response counts for the post lists ---

test("counts hold only approved top-level responses, per post", async () => {
  const top = seed();
  seed();
  seed({ parent: top, name: "abdyas", author: 1 }); // a reply
  seed({ status: "pending" });
  seed({ post: OTHER_POST });
  const { status, body, headers } = await call("/api/counts");
  assert.equal(status, 200);
  assert.deepEqual(body, { [POST]: { responses: 2, reads: 0, claps: 0 }, [OTHER_POST]: { responses: 1, reads: 0, claps: 0 } });
  assert.equal(headers.get("cache-control"), "no-store");
});

test("counts add each post's reads, also for a post with no response yet", async () => {
  seed();
  await post("/api/reads", { post: POST });
  await post("/api/reads", { post: POST });
  await post("/api/reads", { post: OTHER_POST });
  assert.deepEqual((await call("/api/counts")).body, {
    [POST]: { responses: 1, reads: 2, claps: 0 },
    [OTHER_POST]: { responses: 0, reads: 1, claps: 0 },
  });
});

test("counts leave out posts with no approved response and no read, so none at all is an empty object", async () => {
  assert.deepEqual((await call("/api/counts")).body, {});
  seed({ status: "pending" });
  assert.deepEqual((await call("/api/counts")).body, {});
  assert.deepEqual((await call("/api/counts?post=2026/nope")).body, {}); // query ignored
});

test("counts stop at the per-caller limit, keyed by the caller, and a POST is not found", async () => {
  seed();
  limitAnswer.count = false;
  assert.equal((await call("/api/counts", { ip: "192.0.2.9" })).status, 429);
  assert.deepEqual(limiterCalls, [{ name: "count", key: "192.0.2.9" }]);
  limitAnswer.count = true;
  assert.equal((await call("/api/counts")).status, 200);
  assert.equal((await post("/api/counts", {})).status, 404);
});

// --- public: counting reads and claps ---

test("a read adds one and creates the row on the first read", async () => {
  assert.deepEqual((await post("/api/reads", { post: POST })).body, { reads: 1 });
  assert.deepEqual((await post("/api/reads", { post: POST })).body, { reads: 2 });
  assert.equal((await call(`/api/responses?post=${POST}`)).body.reads, 2);
  assert.equal((await call(`/api/responses?post=${OTHER_POST}`)).body.reads, 0);
});

test("a clap on a post adds one, and shows in the post's data and in the counts", async () => {
  assert.equal((await call(`/api/responses?post=${POST}`)).body.claps, 0);
  assert.deepEqual((await post("/api/post-claps", { post: POST })).body, { claps: 1 });
  assert.deepEqual((await post("/api/post-claps", { post: POST })).body, { claps: 2 });
  assert.equal((await call(`/api/responses?post=${POST}`)).body.claps, 2);
  assert.deepEqual((await call("/api/counts")).body, { [POST]: { responses: 0, reads: 0, claps: 2 } });
});

test("a clap on a post is refused for an unknown post, another site and over the limits", async () => {
  const stored = () => sqlite.prepare("SELECT COUNT(*) AS n FROM post_claps").get().n;
  assert.equal((await post("/api/post-claps", { post: "2026/nope" })).status, 404);
  assert.equal((await post("/api/post-claps", { post: 1 })).status, 404);
  assert.equal((await post("/api/post-claps", { post: POST }, { origin: "https://evil.example" })).status, 403);
  assert.equal((await call(`/api/post-claps?post=${POST}`)).status, 404);
  for (const name of ["count", "total"]) {
    limitAnswer = { [name]: false };
    assert.equal((await post("/api/post-claps", { post: POST })).status, 429, name);
  }
  assert.equal(stored(), 0);
});

test("a clap adds one on any approved response, replies too", async () => {
  const top = seed();
  const reply = seed({ parent: top, name: "abdyas", author: 1 });
  assert.deepEqual((await post("/api/claps", { id: top })).body, { claps: 1 });
  assert.deepEqual((await post("/api/claps", { id: reply })).body, { claps: 1 });
  assert.deepEqual((await post("/api/claps", { id: String(top) })).body, { claps: 2 });
});

test("a clap on a pending or unknown response is 404 and changes nothing", async () => {
  const pending = seed({ status: "pending" });
  assert.equal((await post("/api/claps", { id: pending })).status, 404);
  assert.equal((await post("/api/claps", { id: 999 })).status, 404);
  assert.equal(rows()[0].claps, 0);
});

test("a clap id that is not a positive number is refused", async () => {
  seed();
  for (const id of [0, -1, 1.5, "1 OR 1=1", null, undefined, {}]) {
    assert.equal((await post("/api/claps", { id })).status, 400, JSON.stringify(id));
  }
  assert.equal(rows()[0].claps, 0);
});

test("reading a post, counting a read and clapping stop at the per-caller limit, keyed by the caller", async () => {
  seed();
  limitAnswer.count = false;
  assert.equal((await post("/api/reads", { post: POST }, { ip: "192.0.2.9" })).status, 429);
  assert.equal((await post("/api/claps", { id: 1 })).status, 429);
  assert.equal((await call(`/api/responses?post=${POST}`)).status, 429);
  assert.equal(sqlite.prepare("SELECT COUNT(*) AS n FROM reads").get().n, 0);
  assert.equal(rows()[0].claps, 0);
  assert.deepEqual(limiterCalls[0], { name: "count", key: "192.0.2.9" });
  limitAnswer.count = true;
  assert.equal((await post("/api/reads", { post: POST })).status, 200);
  assert.equal((await call(`/api/responses?post=${POST}`)).status, 200);
});

test("reads and claps count against the per-caller limit before the site-wide one", async () => {
  seed();
  await post("/api/reads", { post: POST });
  await post("/api/claps", { id: 1 });
  assert.deepEqual(limiterCalls.map((c) => c.name), ["count", "total", "count", "total"]);
  limiterCalls.length = 0;
  limitAnswer.count = false;
  await post("/api/reads", { post: POST });
  assert.deepEqual(limiterCalls.map((c) => c.name), ["count"]);
});

test("one caller's IPv4 address is its key", async () => {
  await call(`/api/responses?post=${POST}`, { ip: "192.0.2.44" });
  assert.deepEqual(limiterCalls, [{ name: "count", key: "192.0.2.44" }]);
});

test("IPv6 callers share a limit within one /64 and not across /64s", async () => {
  env.RATE_COUNT = counting("count", 1);
  const get = (ip) => call(`/api/responses?post=${POST}`, { ip });
  assert.equal((await get("2001:db8:1:2:aaaa::1")).status, 200);
  assert.equal((await get("2001:db8:1:2:bbbb:cccc:dddd:2")).status, 429);
  assert.equal((await get("2001:db8:1:3::1")).status, 200);
  assert.equal(limiterCalls[0].key, "2001:db8:1:2");
});

test("a crowd of different callers is stopped by the site-wide limit on every write", async () => {
  seed();
  env.RATE_TOTAL = counting("total", 3);
  const statuses = [];
  for (let i = 1; i <= 5; i++) statuses.push((await post("/api/reads", { post: POST }, { ip: `192.0.2.${i}` })).status);
  assert.deepEqual(statuses, [200, 200, 200, 429, 429]);
  assert.equal(sqlite.prepare("SELECT count FROM reads").get().count, 3);
  assert.equal((await post("/api/claps", { id: 1 }, { ip: "192.0.2.77" })).status, 429);
  assert.equal(rows()[0].claps, 0);
  assert.equal((await respond({}, { ip: "192.0.2.78" })).status, 429);
  assert.equal(rows().length, 1);
  assert.equal(turnstileCalls.length, 0);
  assert.ok(limiterCalls.every((c) => c.name !== "total" || c.key === "all"));
});

test("a new response counts against the per-caller write limit, then the site-wide one", async () => {
  await respond();
  assert.deepEqual(limiterCalls.map((c) => c.name), ["write", "total"]);
});

// --- public: guards on every write ---

test("a write from another site, or with no Origin, is refused before anything runs", async () => {
  for (const origin of ["https://evil.example", null]) {
    assert.equal((await respond({}, { origin })).status, 403);
    assert.equal((await post("/api/reads", { post: POST }, { origin })).status, 403);
    assert.equal((await post("/api/claps", { id: 1 }, { origin })).status, 403);
  }
  assert.equal(turnstileCalls.length, 0);
  assert.equal(limiterCalls.length, 0);
  assert.equal(rows().length, 0);
  assert.equal((await respond()).status, 200);
  assert.equal(turnstileCalls.length, 1);
});

test("a body that is not JSON is refused before Turnstile", async () => {
  assert.equal((await respond({}, { type: "text/plain" })).status, 415);
  assert.equal((await post("/api/responses", null, { raw: "{oops" })).status, 400);
  assert.equal((await post("/api/responses", null, { raw: "[1]" })).status, 400);
  assert.equal(turnstileCalls.length, 0);
});

test("a write body over 8192 bytes is refused with 413 before it is parsed", async () => {
  const big = JSON.stringify({ post: POST, name: "Ann", body: "x".repeat(9000), token: "ok" });
  const res = await worker.fetch(new Request(ORIGIN + "/api/responses", { method: "POST",
    headers: { Origin: ORIGIN, "content-type": "application/json", "content-length": String(big.length) },
    body: big }), env, { waitUntil() {} });
  assert.equal(res.status, 413);
  assert.equal(turnstileCalls.length, 0);
  assert.equal(rows().length, 0);
  assert.equal((await respond({ body: "b".repeat(2000) })).status, 200);
});

test("a GET on a write route is not found and writes nothing", async () => {
  assert.equal((await call("/api/reads?post=" + POST)).status, 404);
  assert.equal((await call("/api/claps?id=1")).status, 404);
  assert.equal((await call("/api/nope")).status, 404);
});

// --- public: leaving a response ---

test("a response is saved as pending, trimmed, and cannot choose its own status or author flag", async () => {
  const res = await respond({ name: "  Ann  ", body: "  Hello  ", status: "approved", is_author: 1, claps: 99 });
  assert.deepEqual(res.body, { ok: true });
  const [row] = rows();
  assert.deepEqual([row.post, row.name, row.body, row.status, row.is_author, row.claps, row.parent_id],
    [POST, "Ann", "Hello", "pending", 0, 0, null]);
  assert.deepEqual((await call(`/api/responses?post=${POST}`)).body.responses, []);
});

test("Turnstile is asked once with the secret and the token, and never the caller's address", async () => {
  await respond({ token: "tok" }, { ip: "192.0.2.5" });
  assert.deepEqual(turnstileCalls, [{ secret: "test-secret", response: "tok" }]);
});

test("a token solved on another site is refused: the answer's hostname must be this host", async () => {
  for (const hostname of ["abdyas.example", undefined, ""]) {
    turnstileAnswer = { success: true, hostname };
    assert.equal((await respond()).status, 403, String(hostname));
  }
  assert.equal(rows().length, 0);
  assert.equal(sent.length, 0);
  turnstileAnswer = { success: true, hostname: HOST };
  assert.equal((await respond()).status, 200);
});

test("on localhost any hostname is accepted, so local development works", async () => {
  turnstileAnswer = { success: true, hostname: "whatever.example" };
  for (const host of ["http://localhost:8787", "http://127.0.0.1:8787"]) {
    assert.equal((await respond({}, { host, origin: host })).status, 200, host);
  }
  turnstileAnswer = { success: false, hostname: "localhost" };
  assert.equal((await respond({}, { host: "http://localhost:8787", origin: "http://localhost:8787" })).status, 403);
});

test("a missing or overlong token is refused without asking Turnstile or saving", async () => {
  assert.equal((await respond({ token: undefined })).status, 403);
  assert.equal((await respond({ token: "x".repeat(2049) })).status, 403);
  assert.equal(turnstileCalls.length, 0);
  assert.equal(rows().length, 0);
});

test("Turnstile saying no is 403, Turnstile being down is 503, and neither saves", async () => {
  turnstileAnswer = { success: false, "error-codes": ["invalid-input-response"] };
  assert.equal((await respond()).status, 403);
  turnstileAnswer = new Error("network down");
  assert.equal((await respond()).status, 503);
  assert.equal(rows().length, 0);
  assert.equal(sent.length, 0);
});

test("name and body limits hold at the edge", async () => {
  assert.equal((await respond({ name: "n" })).status, 200);
  assert.equal((await respond({ name: "n".repeat(50) })).status, 200);
  assert.equal((await respond({ body: "b" })).status, 200);
  assert.equal((await respond({ body: "b".repeat(2000) })).status, 200);
  const before = rows().length;
  for (const fields of [{ name: "" }, { name: "   " }, { name: "n".repeat(51) }, { name: 5 }, { name: undefined },
    { body: "" }, { body: " \n " }, { body: "b".repeat(2001) }, { body: 5 }, { body: undefined }]) {
    assert.equal((await respond(fields)).status, 400, JSON.stringify(fields));
  }
  assert.equal(rows().length, before);
});

test("a name with line breaks is folded onto one line", async () => {
  await respond({ name: "Ann\r\nBcc: x" });
  assert.equal(rows()[0].name, "Ann Bcc: x");
});

test("a reader name that contains the author's name is refused, however it is disguised", async () => {
  const disguised = ["abdyas", "Abdyas", "ABDYAS", "  abdyas  ", "ab\u200bdyas", "ab\u00addyas", "\u2060abdyas",
    "\uff41\uff42\uff44\uff59\uff41\uff53", "abdyas fan", "the real Abdyas", "not-abdyas"];
  for (const name of disguised) {
    assert.equal((await respond({ name })).status, 400, name);
  }
  assert.equal(rows().length, 0);
  assert.equal((await respond({ name: "abdy as" })).status, 200);
  assert.equal((await respond({ name: "Anna" })).status, 200);
});

test("a reply needs an approved top-level response of the same post", async () => {
  const approved = seed();
  const pending = seed({ status: "pending" });
  const reply = seed({ parent: approved, status: "approved" });
  const elsewhere = seed({ post: OTHER_POST });
  for (const parent_id of [pending, reply, elsewhere, 999]) {
    assert.equal((await respond({ parent_id })).status, 404, String(parent_id));
  }
  for (const parent_id of [0, -1, 1.5, "1 OR 1=1", {}]) {
    assert.equal((await respond({ parent_id })).status, 400, JSON.stringify(parent_id));
  }
  assert.equal(rows().length, 4);
  assert.equal((await respond({ parent_id: approved })).status, 200);
  assert.equal(rows().at(-1).parent_id, approved);
});

test("script and markup in a response are stored and returned as plain text, unchanged", async () => {
  const evil = `<script>alert(1)</script>'; DROP TABLE responses;--`;
  await respond({ name: "<b>x</b>", body: evil });
  sqlite.exec("UPDATE responses SET status = 'approved'");
  const [shown] = (await call(`/api/responses?post=${POST}`)).body.responses;
  assert.equal(shown.body, evil);
  assert.equal(shown.name, "<b>x</b>");
});

test("responses stop at 200 waiting, and the limit is checked before Turnstile", async () => {
  const insert = sqlite.prepare("INSERT INTO responses (post, name, body, status) VALUES (?, 'x', 'x', 'pending')");
  for (let i = 0; i < 199; i++) insert.run(POST);
  assert.equal((await respond()).status, 200);
  turnstileCalls.length = 0;
  assert.equal((await respond()).status, 429);
  assert.equal(turnstileCalls.length, 0);
  assert.equal(rows().length, 200);
  sqlite.exec("UPDATE responses SET status = 'approved' WHERE id = 1");
  assert.equal((await respond()).status, 200);
});

test("writing responses stops at the per-address limit before Turnstile", async () => {
  limitAnswer.write = false;
  assert.equal((await respond({}, { ip: "192.0.2.7" })).status, 429);
  assert.equal(turnstileCalls.length, 0);
  assert.equal(rows().length, 0);
  assert.deepEqual(limiterCalls, [{ name: "write", key: "192.0.2.7" }]);
});

// --- public: the owner's email notice ---

test("a saved response mails the owner with a fixed subject and no reader text in it", async () => {
  await respond({ name: "Eve\nBcc: x", body: "secret words" });
  assert.equal(sent.length, 1);
  assert.equal(sent[0].to, "inbox@example.com");
  assert.equal(sent[0].subject, "New response waiting on blog.abdyas.dev");
  assert.ok(sent[0].text.includes("secret words"));
  assert.equal(sent[0].subject.includes("Eve"), false);
});

test("a failing mail send still saves the response and answers ok", async () => {
  env.EMAIL.send = async () => { throw new Error("mail down"); };
  const res = await respond();
  assert.deepEqual(res.body, { ok: true });
  assert.equal(rows().length, 1);
});

test("a refused response sends no mail", async () => {
  await respond({ body: "" });
  assert.equal(sent.length, 0);
});

// --- admin: Access ---

const ADMIN_CALLS = [
  ["GET", "/api/admin/responses?status=pending", undefined],
  ["POST", "/api/admin/approve", { id: 1 }],
  ["POST", "/api/admin/delete", { id: 1 }],
  ["POST", "/api/admin/reply", { parent_id: 1, body: "thanks" }],
];

test("access: no token, a wrong one or another account is refused on every admin route", async () => {
  seed({ status: "pending" });
  const bad = [
    [null, 401], ["abc.def.ghi", 401],
    [await accessToken({ aud: ["other"] }), 401],
    [await accessToken({ iss: "https://evil.cloudflareaccess.com" }), 401],
    [await accessToken({ exp: 1 }), 401],
    [await accessToken({}, { alg: "none" }), 401],
    [await accessToken({}, { kid: "nope" }), 401],
    [token.slice(0, token.lastIndexOf(".") + 1) + b64url(new Uint8Array(256)), 401],
    [await accessToken({ email: "someone@example.com" }), 403],
  ];
  for (const [jwt, status] of bad) {
    for (const [method, path, body] of ADMIN_CALLS) {
      assert.equal((await call(path, { method, body, jwt })).status, status, `${method} ${path}`);
    }
  }
  assert.deepEqual(rows().map((r) => r.status), ["pending"]);
  assert.equal((await admin("/api/admin/responses?status=pending", { jwt: await accessToken({ email: "OWNER@example.com" }) })).status, 200);
});

test("access: missing settings fail closed", async () => {
  for (const key of ["OWNER_EMAIL", "ACCESS_TEAM", "ACCESS_AUD"]) {
    const saved = env[key];
    delete env[key];
    assert.equal((await admin("/api/admin/responses?status=pending")).status, 401, key);
    env[key] = saved;
  }
});

test("access: DEV_EMAIL skips Access on localhost only", async () => {
  env.DEV_EMAIL = OWNER;
  assert.equal((await call("/api/admin/responses?status=pending", { host: "http://localhost:8787" })).status, 200);
  assert.equal((await call("/api/admin/responses?status=pending")).status, 401);
});

test("admin writes also need the right origin and a JSON body", async () => {
  seed({ status: "pending" });
  assert.equal((await admin("/api/admin/approve", { method: "POST", body: { id: 1 }, origin: "https://evil.example" })).status, 403);
  assert.equal((await admin("/api/admin/approve", { method: "POST", body: { id: 1 }, type: "text/plain" })).status, 415);
  assert.equal(rows()[0].status, "pending");
});

test("an unknown admin route is 404 and a public route is not reachable under /api/admin", async () => {
  assert.equal((await admin("/api/admin/nope")).status, 404);
  assert.equal((await admin("/api/admin/reads", { method: "POST", body: { post: POST } })).status, 404);
});

// --- admin: moderating ---

test("the pending and approved lists hold the right rows, newest first, with post and parent name", async () => {
  const top = seed({ name: "Ann" });
  const waiting1 = seed({ status: "pending", parent: top, name: "Bob" });
  const waiting2 = seed({ status: "pending", post: OTHER_POST, name: "Cy" });
  sqlite.prepare("UPDATE responses SET body = ? WHERE id = ?").run("p".repeat(100), top);
  const pending = (await admin("/api/admin/responses?status=pending")).body.responses;
  assert.deepEqual(pending.map((r) => [r.id, r.post, r.parent_name]),
    [[waiting2, OTHER_POST, null], [waiting1, POST, "Ann"]]);
  assert.equal(pending[1].parent_excerpt, "p".repeat(60));
  assert.equal(pending[0].parent_excerpt, null);
  assert.deepEqual((await admin("/api/admin/responses?status=approved")).body.responses.map((r) => r.id), [top]);
  for (const status of ["", "all", "pending OR 1=1"]) {
    assert.equal((await admin(`/api/admin/responses?status=${encodeURIComponent(status)}`)).status, 400, status);
  }
  assert.equal((await admin("/api/admin/responses")).status, 400);
});

test("approving makes a response public; an approved or unknown one is 404", async () => {
  const id = seed({ status: "pending" });
  assert.deepEqual((await admin("/api/admin/approve", { method: "POST", body: { id } })).body, { ok: true });
  assert.deepEqual((await call(`/api/responses?post=${POST}`)).body.responses.map((r) => r.id), [id]);
  assert.equal((await admin("/api/admin/approve", { method: "POST", body: { id } })).status, 404);
  assert.equal((await admin("/api/admin/approve", { method: "POST", body: { id: 99 } })).status, 404);
  assert.equal((await admin("/api/admin/approve", { method: "POST", body: { id: "x" } })).status, 400);
});

test("deleting removes the response and its replies only", async () => {
  const gone = seed();
  const reply = seed({ parent: gone });
  const kept = seed();
  const keptReply = seed({ parent: kept });
  assert.deepEqual((await admin("/api/admin/delete", { method: "POST", body: { id: gone } })).body, { ok: true });
  assert.deepEqual(rows().map((r) => r.id), [kept, keptReply]);
  assert.notEqual(reply, kept);
  assert.equal((await admin("/api/admin/delete", { method: "POST", body: { id: gone } })).status, 404);
});

test("the owner's reply to an approved response is published at once as the author", async () => {
  const parent = seed();
  const res = await admin("/api/admin/reply", { method: "POST", body: { parent_id: parent, body: "  Thanks  ", is_author: 0, status: "pending", name: "Eve" } });
  assert.deepEqual(res.body, { ok: true });
  const [, r] = rows();
  assert.deepEqual([r.parent_id, r.post, r.name, r.body, r.status, r.is_author], [parent, POST, "abdyas", "Thanks", "approved", 1]);
  assert.equal((await call(`/api/responses?post=${POST}`)).body.responses.length, 2);
});

test("the owner cannot reply to a waiting response: it must be approved first, and stays waiting", async () => {
  const parent = seed({ status: "pending" });
  const res = await admin("/api/admin/reply", { method: "POST", body: { parent_id: parent, body: "Thanks" } });
  assert.equal(res.status, 404);
  const all = rows();
  assert.equal(all.length, 1);
  assert.equal(all[0].status, "pending");
});

test("the owner cannot reply to a reply or an unknown response, or send an empty or overlong reply", async () => {
  const top = seed();
  const reply = seed({ parent: top });
  assert.equal((await admin("/api/admin/reply", { method: "POST", body: { parent_id: reply, body: "x" } })).status, 404);
  assert.equal((await admin("/api/admin/reply", { method: "POST", body: { parent_id: 999, body: "x" } })).status, 404);
  assert.equal((await admin("/api/admin/reply", { method: "POST", body: { parent_id: top, body: " " } })).status, 400);
  assert.equal((await admin("/api/admin/reply", { method: "POST", body: { parent_id: top, body: "x".repeat(2001) } })).status, 400);
  assert.equal((await admin("/api/admin/reply", { method: "POST", body: { parent_id: "a", body: "x" } })).status, 400);
  assert.equal(rows().length, 2);
});

// --- database rules ---

test("the migration refuses a bad status, a missing parent, an empty or overlong text and a negative count", () => {
  const insert = (sql) => () => sqlite.exec(sql);
  assert.throws(insert("INSERT INTO responses (post, name, body, status) VALUES ('p', 'a', 'b', 'spam')"), /CHECK/);
  assert.throws(insert("INSERT INTO responses (post, parent_id, name, body) VALUES ('p', 99, 'a', 'b')"), /FOREIGN KEY/);
  assert.throws(insert("INSERT INTO responses (post, name, body) VALUES ('p', '', 'b')"), /CHECK/);
  assert.throws(insert(`INSERT INTO responses (post, name, body) VALUES ('p', 'a', '${"b".repeat(2001)}')`), /CHECK/);
  assert.throws(insert("INSERT INTO reads (post, count) VALUES ('p', -1)"), /CHECK/);
});

test("a new response defaults to pending, not author, no claps, with a timestamp", () => {
  sqlite.exec("INSERT INTO responses (post, name, body) VALUES ('p', 'a', 'b')");
  const [r] = rows();
  assert.deepEqual([r.status, r.is_author, r.claps], ["pending", 0, 0]);
  assert.match(r.created_at, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/);
});

test("deleting a response in the database takes its replies with it", () => {
  const top = seed();
  seed({ parent: top });
  sqlite.prepare("DELETE FROM responses WHERE id = ?").run(top);
  assert.equal(rows().length, 0);
});

test("two reads in a row count two, not one (the counter is one atomic statement)", async () => {
  await Promise.all([post("/api/reads", { post: POST }), post("/api/reads", { post: POST })]);
  assert.equal(sqlite.prepare("SELECT count FROM reads").get().count, 2);
});

