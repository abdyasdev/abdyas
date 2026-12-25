// blog.abdyas.dev API: read counts, claps and reader responses. Only /api/* runs this Worker
// (run_worker_first in wrangler.jsonc); every page is a static file.
// Settings live in Cloudflare, not in the repo:
//   vars: FROM_EMAIL
//   secrets: TURNSTILE_SECRET, CONTACT_EMAIL (inbox for new-response notices), OWNER_EMAIL,
//            ACCESS_TEAM (<team>.cloudflareaccess.com), ACCESS_AUD (the Access app's AUD tag)
//   local only, in git-ignored .dev.vars: DEV_EMAIL (skips Access on localhost)
//
// Public:
//   GET  /api/responses?post=<slug>                     -> {reads, claps, responses}  (approved only)
//   GET  /api/counts                                    -> {<slug>: {responses, reads, claps}}  (approved top-level; posts with none left out)
//   POST /api/reads     {post}                          -> {reads}
//   POST /api/responses {post, name, body, parent_id?, token} -> {ok}  (saved as pending)
//   POST /api/claps     {id}                            -> {claps}  (on a response)
//   POST /api/post-claps {post}                         -> {claps}  (on a post)
// Owner only (Cloudflare Access on /admin and /api/admin/*, token checked here too):
//   GET  /api/admin/responses?status=pending|approved   -> {responses}
//   POST /api/admin/approve {id}                        -> {ok}
//   POST /api/admin/delete  {id}                        -> {ok}  (its replies go too)
//   POST /api/admin/reply   {parent_id, body}           -> {ok}  (to an approved response; published at once)

const AUTHOR_NAME = "abdyas";
const LIMITS = { name: 50, body: 2000 };
const MAX_PENDING = 200; // a flood of spam stops here until the owner clears it
const MAX_LISTED = 500; // responses returned per call, newest first
const MAX_COUNTED = 1000; // posts in one /api/counts answer; the blog has far fewer
const MAX_BODY_BYTES = 8 * 1024; // a request body; the largest real one is about 4 KB
const SLUG_RE = /^\d{4}\/[a-z0-9]+(?:-[a-z0-9]+)*$/;
const JWKS_CACHE_MS = 60 * 60 * 1000;
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1"]);
const PUBLIC_COLUMNS = "id, parent_id, name, body, is_author, claps, created_at";

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    try {
      const admin = url.pathname.startsWith("/api/admin/");
      if (admin) await requireOwner(request, url, env);
      const route = (admin ? ADMIN_ROUTES : PUBLIC_ROUTES)[`${request.method} ${url.pathname}`];
      if (!route) throw new HttpError(404, "Not found");
      const input = request.method === "POST" ? await readJson(request, url) : url.searchParams;
      const call = { env, url, input, ctx, caller: callerKey(request.headers.get("CF-Connecting-IP") || "") };
      return json(await route(call));
    } catch (e) {
      if (e instanceof HttpError) return json({ error: e.message }, e.status);
      console.error("api failed", url.pathname, e?.stack || e);
      return json({ error: "Something went wrong. Please try again later." }, 500);
    }
  },
};

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    },
  });

/** A state change: same origin, JSON body, an object. */
async function readJson(request, url) {
  if (request.headers.get("Origin") !== url.origin) throw new HttpError(403, "Bad origin");
  if (!(request.headers.get("content-type") || "").startsWith("application/json")) {
    throw new HttpError(415, "Expected JSON");
  }
  if (Number(request.headers.get("content-length") || 0) > MAX_BODY_BYTES) {
    throw new HttpError(413, "Too long");
  }
  const raw = await request.text(); // a chunked body has no content-length: check it here too
  if (raw.length > MAX_BODY_BYTES) throw new HttpError(413, "Too long");
  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    throw new HttpError(400, "Invalid JSON");
  }
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    throw new HttpError(400, "Invalid JSON");
  }
  return body;
}

// ---- who is calling ------------------------------------------------------------------

/** Rate-limit key for a caller: the IPv4 address, or the IPv6 /64 (one home gets a whole /64,
    so single IPv6 addresses would give endless keys). Only a key: never stored. */
function callerKey(ip) {
  return ip.includes(":") ? ip.split(":").slice(0, 4).join(":") : ip;
}

/** One request more under `limiter` (a Workers rate limit binding) for `key`. */
async function withinLimit(limiter, key) {
  const { success } = await limiter.limit({ key });
  if (!success) throw new HttpError(429, "Too many requests. Please wait a minute.");
}

/** A database write: per caller, and site-wide so no crowd of callers can use up D1's
    free daily writes (RATE_TOTAL x 1440 stays under 100k). */
async function withinWriteLimits(call) {
  await withinLimit(call.env.RATE_COUNT, call.caller);
  await withinLimit(call.env.RATE_TOTAL, "all");
}

async function requireHuman(token, url, env) {
  if (typeof token !== "string" || !token || token.length > 2048) {
    throw new HttpError(403, "Couldn't verify you're human. Please retry.");
  }
  const form = new FormData();
  form.append("secret", env.TURNSTILE_SECRET);
  form.append("response", token);
  let out;
  try {
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      body: form,
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) throw new Error(`siteverify HTTP ${res.status}`);
    out = await res.json();
  } catch (e) {
    // Turnstile down or answering garbage: an outage, not a bot verdict.
    console.error("turnstile unreachable", e?.message);
    throw new HttpError(503, "Verification is unavailable right now. Please try again later.");
  }
  // The site key is shared with abdyas.dev: a token solved there must not work here.
  const ownHost = out.hostname === url.hostname || LOCAL_HOSTS.has(url.hostname);
  if (out.success !== true || !ownHost) {
    console.warn("turnstile rejected", out["error-codes"], out.hostname);
    throw new HttpError(403, "Couldn't verify you're human. Please retry.");
  }
}

/** Only the owner, proven by a valid Access token (or DEV_EMAIL, on localhost only). */
async function requireOwner(request, url, env) {
  if (env.DEV_EMAIL && LOCAL_HOSTS.has(url.hostname)) return;
  const token = request.headers.get("Cf-Access-Jwt-Assertion");
  if (!token || !env.ACCESS_TEAM || !env.ACCESS_AUD || !env.OWNER_EMAIL) {
    throw new HttpError(401, "Sign in first");
  }
  const claims = await verifyAccessToken(token, env);
  if (String(claims.email || "").toLowerCase() !== env.OWNER_EMAIL.toLowerCase()) {
    throw new HttpError(403, "Not allowed");
  }
}

let jwksCache = { team: "", keys: [], fetchedAt: 0 };

async function accessKeys(team, refresh) {
  const fresh = Date.now() - jwksCache.fetchedAt < JWKS_CACHE_MS;
  if (jwksCache.team === team && fresh && !refresh) return jwksCache.keys;
  const res = await fetch(`https://${team}.cloudflareaccess.com/cdn-cgi/access/certs`);
  if (!res.ok) throw new Error(`access certs ${res.status}`);
  const { keys } = await res.json();
  jwksCache = { team, keys, fetchedAt: Date.now() };
  return keys;
}

const b64urlBytes = (part) =>
  Uint8Array.from(atob(part.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

/** RS256 Access JWT: signature by the team's key, our audience, our issuer, not expired. */
export async function verifyAccessToken(token, env) {
  const parts = token.split(".");
  if (parts.length !== 3) throw new HttpError(401, "Sign in first");
  let header, claims;
  try {
    header = JSON.parse(new TextDecoder().decode(b64urlBytes(parts[0])));
    claims = JSON.parse(new TextDecoder().decode(b64urlBytes(parts[1])));
  } catch {
    throw new HttpError(401, "Sign in first");
  }
  if (header.alg !== "RS256") throw new HttpError(401, "Sign in first");

  let jwk = (await accessKeys(env.ACCESS_TEAM, false)).find((k) => k.kid === header.kid);
  if (!jwk) jwk = (await accessKeys(env.ACCESS_TEAM, true)).find((k) => k.kid === header.kid);
  if (!jwk) throw new HttpError(401, "Sign in first");
  const key = await crypto.subtle.importKey(
    "jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  const signed = new TextEncoder().encode(`${parts[0]}.${parts[1]}`);
  const valid = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, b64urlBytes(parts[2]), signed);

  const audiences = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  const now = Math.floor(Date.now() / 1000);
  if (!valid
    || !audiences.includes(env.ACCESS_AUD)
    || claims.iss !== `https://${env.ACCESS_TEAM}.cloudflareaccess.com`
    || typeof claims.exp !== "number" || claims.exp <= now) {
    throw new HttpError(401, "Sign in first");
  }
  return claims;
}

// ---- input --------------------------------------------------------------------------

function positiveId(value, name) {
  const id = typeof value === "string" && /^\d{1,15}$/.test(value) ? Number(value) : value;
  if (!Number.isSafeInteger(id) || id < 1) throw new HttpError(400, `${name} must be a positive id`);
  return id;
}

/** Trimmed text of 1 to `max` characters. `singleLine` folds line breaks into spaces. */
function text(value, field, max, singleLine = false) {
  const raw = typeof value === "string" ? value : "";
  const cleaned = (singleLine ? raw.replace(/[\r\n]+/g, " ") : raw).trim();
  if (!cleaned || cleaned.length > max) throw new HttpError(400, `${field} must be 1 to ${max} characters`);
  return cleaned;
}

/** A reader's name, which must not pass for the author's (lookalike letters and invisible
    characters folded away first). */
function readerName(value) {
  const name = text(value, "Name", LIMITS.name, true);
  const plain = name.normalize("NFKC").replace(/\p{Cf}/gu, "").toLowerCase();
  if (plain.includes(AUTHOR_NAME)) throw new HttpError(400, "Please use another name");
  return name;
}

/** A slug whose post page exists in the built site, so no row is ever made for junk. */
async function existingPost(value, { env, url }) {
  if (typeof value !== "string" || value.length > 150 || !SLUG_RE.test(value)) {
    throw new HttpError(404, "No such post");
  }
  const page = await env.ASSETS.fetch(new URL(`/post/${value}/`, url.origin));
  if (page.status !== 200) throw new HttpError(404, "No such post");
  return value;
}

/** A reader may answer only an approved top-level response of the same post (one level deep). */
async function requireApprovedTopLevel(db, id, post) {
  const row = await db.prepare(
    `SELECT id FROM responses
      WHERE id = ? AND post = ? AND parent_id IS NULL AND status = 'approved'`)
    .bind(id, post).first();
  if (!row) throw new HttpError(404, "No such response");
}

// ---- side effects ---------------------------------------------------------------------

/** Tell the owner a response waits. The subject is fixed: no reader text in mail headers. */
async function notifyOwner(env, post, name, body) {
  try {
    await env.EMAIL.send({
      to: env.CONTACT_EMAIL,
      from: { email: env.FROM_EMAIL, name: "blog.abdyas.dev" },
      subject: "New response waiting on blog.abdyas.dev",
      text: `${name} on /post/${post}/:\n\n${body}\n\n--\nApprove or delete: https://blog.abdyas.dev/admin`,
    });
  } catch (e) {
    console.error("notify failed", e?.message); // the response is saved; the owner sees it on /admin
  }
}

// ---- routes -------------------------------------------------------------------------

const publicResponse = (row) => ({ ...row, is_author: row.is_author === 1 });

const PUBLIC_ROUTES = {
  async "GET /api/responses"(call) {
    await withinLimit(call.env.RATE_COUNT, call.caller);
    const post = await existingPost(call.input.get("post"), call);
    const db = call.env.DB;
    const reads = await db.prepare("SELECT count FROM reads WHERE post = ?").bind(post).first();
    const claps = await db.prepare("SELECT count FROM post_claps WHERE post = ?").bind(post).first();
    const { results } = await db.prepare(
      `SELECT ${PUBLIC_COLUMNS} FROM responses
        WHERE post = ? AND status = 'approved' ORDER BY id DESC LIMIT ?`)
      .bind(post, MAX_LISTED).all();
    return { reads: reads?.count ?? 0, claps: claps?.count ?? 0, responses: results.map(publicResponse) };
  },

  // Response, read and clap counts for the post lists (home, topics): one call instead of one per post.
  async "GET /api/counts"(call) {
    await withinLimit(call.env.RATE_COUNT, call.caller);
    const { results } = await call.env.DB.prepare(
      `SELECT post, SUM(responses) AS responses, SUM(reads) AS reads, SUM(claps) AS claps FROM (
          SELECT post, COUNT(*) AS responses, 0 AS reads, 0 AS claps FROM responses
           WHERE status = 'approved' AND parent_id IS NULL GROUP BY post
          UNION ALL
          SELECT post, 0, count, 0 FROM reads WHERE count > 0
          UNION ALL
          SELECT post, 0, 0, count FROM post_claps WHERE count > 0)
        GROUP BY post ORDER BY post LIMIT ?`)
      .bind(MAX_COUNTED).all();
    return Object.fromEntries(results.map((r) => [r.post, { responses: r.responses, reads: r.reads, claps: r.claps }]));
  },

  async "POST /api/reads"(call) {
    await withinWriteLimits(call);
    const post = await existingPost(call.input.post, call);
    const row = await call.env.DB.prepare(
      `INSERT INTO reads (post, count) VALUES (?, 1)
       ON CONFLICT (post) DO UPDATE SET count = count + 1 RETURNING count`)
      .bind(post).first();
    return { reads: row.count };
  },

  async "POST /api/post-claps"(call) {
    await withinWriteLimits(call);
    const post = await existingPost(call.input.post, call);
    const row = await call.env.DB.prepare(
      `INSERT INTO post_claps (post, count) VALUES (?, 1)
       ON CONFLICT (post) DO UPDATE SET count = count + 1 RETURNING count`)
      .bind(post).first();
    return { claps: row.count };
  },

  async "POST /api/responses"(call) {
    const { env, input } = call;
    await withinLimit(env.RATE_WRITE, call.caller);
    await withinLimit(env.RATE_TOTAL, "all");
    const post = await existingPost(input.post, call);
    const name = readerName(input.name);
    const body = text(input.body, "Response", LIMITS.body);
    const parentId = input.parent_id == null ? null : positiveId(input.parent_id, "parent_id");
    if (parentId) await requireApprovedTopLevel(env.DB, parentId, post);
    const { pending } = await env.DB.prepare(
      "SELECT COUNT(*) AS pending FROM responses WHERE status = 'pending'").first();
    if (pending >= MAX_PENDING) throw new HttpError(429, "Too many responses waiting. Please try again later.");
    await requireHuman(input.token, call.url, env);

    await env.DB.prepare("INSERT INTO responses (post, parent_id, name, body) VALUES (?, ?, ?, ?)")
      .bind(post, parentId, name, body).run();
    call.ctx.waitUntil(notifyOwner(env, post, name, body));
    return { ok: true };
  },

  async "POST /api/claps"(call) {
    await withinWriteLimits(call);
    const id = positiveId(call.input.id, "id");
    const row = await call.env.DB.prepare(
      "UPDATE responses SET claps = claps + 1 WHERE id = ? AND status = 'approved' RETURNING claps")
      .bind(id).first();
    if (!row) throw new HttpError(404, "No such response");
    return { claps: row.claps };
  },
};

const ADMIN_ROUTES = {
  // shortcut: shows the newest 500 per status; page it if a list ever grows past that.
  async "GET /api/admin/responses"(call) {
    const status = call.input.get("status");
    if (status !== "pending" && status !== "approved") {
      throw new HttpError(400, "status must be pending or approved");
    }
    const { results } = await call.env.DB.prepare(
      `SELECT r.id, r.post, r.parent_id, p.name AS parent_name, substr(p.body, 1, 60) AS parent_excerpt,
              r.name, r.body,
              r.is_author, r.claps, r.created_at
         FROM responses r LEFT JOIN responses p ON p.id = r.parent_id
        WHERE r.status = ? ORDER BY r.id DESC LIMIT ?`)
      .bind(status, MAX_LISTED).all();
    return { responses: results.map(publicResponse) };
  },

  async "POST /api/admin/approve"(call) {
    const id = positiveId(call.input.id, "id");
    const row = await call.env.DB.prepare(
      "UPDATE responses SET status = 'approved' WHERE id = ? AND status = 'pending' RETURNING id")
      .bind(id).first();
    if (!row) throw new HttpError(404, "No such pending response");
    return { ok: true };
  },

  async "POST /api/admin/delete"(call) {
    const id = positiveId(call.input.id, "id");
    const row = await call.env.DB.prepare("DELETE FROM responses WHERE id = ? RETURNING id")
      .bind(id).first();
    if (!row) throw new HttpError(404, "No such response");
    return { ok: true };
  },

  async "POST /api/admin/reply"(call) {
    const db = call.env.DB;
    const parentId = positiveId(call.input.parent_id, "parent_id");
    const body = text(call.input.body, "Reply", LIMITS.body);
    // Only an approved top-level response: a waiting one must be approved first (owner's rule).
    const parent = await db.prepare(
      "SELECT post FROM responses WHERE id = ? AND parent_id IS NULL AND status = 'approved'")
      .bind(parentId).first();
    if (!parent) throw new HttpError(404, "No such approved response");
    await db.prepare(
      `INSERT INTO responses (post, parent_id, name, body, status, is_author)
       VALUES (?, ?, ?, ?, 'approved', 1)`).bind(parent.post, parentId, AUTHOR_NAME, body).run();
    return { ok: true };
  },
};
