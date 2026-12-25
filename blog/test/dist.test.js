// Smoke checks on the built site (dist/), run by `npm run build` before Workers Builds
// deploys it. They catch a build that "succeeds" but ships a broken or incomplete site.
import { test } from "node:test"
import assert from "node:assert/strict"
import { existsSync, readFileSync, readdirSync } from "node:fs"
import { gunzipSync } from "node:zlib"
import { CONTENT_DIR } from "../../content-dir.mjs"

const DIST = new URL("../dist/", import.meta.url)
const read = path => readFileSync(new URL(path, DIST), "utf8")
const posts = readdirSync(`${CONTENT_DIR}/blog/posts`, { recursive: true })
  .filter(f => /(^|\/)index\.mdx?$/.test(f))
  .map(f => f.replace(/\/index\.mdx?$/, ""))

// --- every URL the Gatsby site had still exists ---

test("home, topics, 404, feed, sitemap and old service worker are built", () => {
  for (const f of ["index.html", "tags/index.html", "404.html", "rss.xml", "sitemap-index.xml", "sw.js", "_headers", "manifest.webmanifest", "robots.txt"]) {
    assert.ok(existsSync(new URL(f, DIST)), f)
  }
})

test("every post in <content>/blog/posts has a page at /post/<year>/<slug>/", () => {
  assert.ok(posts.length > 0)
  for (const p of posts) assert.ok(existsSync(new URL(`post/${p}/index.html`, DIST)), p)
})

// --- brand files copied from the content folder (astro.config.mjs) ---

test("the tab, home-screen and share pictures the pages name are built", () => {
  const icons = JSON.parse(read("manifest.webmanifest")).icons.map(icon => icon.src)
  const linked = [...read("index.html").matchAll(/<link rel="(?:icon|apple-touch-icon)" href="([^"]+)"/g)].map(m => m[1])
  const shared = read("index.html").match(/<meta property="og:image" content="https:\/\/blog\.abdyas\.dev([^"]+)"/)[1]
  assert.equal(linked.length, 3)
  for (const path of [...icons, ...linked, shared, "/favicon.ico"]) assert.ok(existsSync(new URL(`.${path}`, DIST)), path)
})

// --- the moving logo (HeaderCat.jsx, lib/logo-morph.js, _home/public/logo-motion.js) ---

test("the logo has the shapes the cat is made from, or is a plain one that doesn't move", () => {
  const drawing = file => readFileSync(`${CONTENT_DIR}/home/${file}`, "utf8")
  const [head, chevron, block] = drawing("logo.svg").match(/ d="([^"]+)"/)?.[1].split(/(?=M)/) ?? []
  const moving = drawing("logo-alive.svg")
  if (!moving.includes('class="parts"')) return
  assert.ok(chevron && block)
  assert.equal(head.match(/[CQS]/g).length, 11) // STRETCHES in logo-morph.js cuts it at these curves
  for (const part of ["whole", "look", "eye", "ear-left", "ear-right"]) assert.match(moving, new RegExp(`class="${part}"`), part)
})

test("a post has the places its greetings wait for", () => {
  const page = read(`post/${posts[0]}/index.html`)
  for (const name of ["mark", "pg-title", "pe"]) assert.match(page, new RegExp(`class="${name}"`), name)
})

// --- the feed the home page build reads (_home/build.js) ---

test("the privacy popup carries the home page's privacy summary", () => {
  const summary = readFileSync(`${CONTENT_DIR}/home/privacy.md`, "utf8").split(/^## summary\s*$/im)[1]
  assert.ok(summary, "privacy.md has a ## Summary")
  const start = summary.trim().split(/[,.\n]/)[0] // first words, free of characters HTML would escape
  assert.ok(read("index.html").includes(start), start)
})

test("the RSS feed lists every post with a title, a blog link and a date", () => {
  // Same parsing as _home/build.js: if this fails, the home deploy fails too.
  const text = (item, tag) => item.match(new RegExp(`<${tag}>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?</${tag}>`))?.[1].trim() ?? ""
  const items = read("rss.xml").split("<item>").slice(1)
  assert.equal(items.length, posts.length)
  for (const i of items) {
    assert.ok(text(i, "title"))
    assert.ok(text(i, "link").startsWith("https://blog.abdyas.dev/post/"))
    assert.ok(Date.parse(text(i, "pubDate")) > 0)
  }
})

// --- what every page must carry ---

test("every page has a script CSP, the analytics beacon and no Google or Algolia calls", () => {
  const pages = ["index.html", "tags/index.html", "404.html", ...posts.map(p => `post/${p}/index.html`)]
  for (const p of pages) {
    const html = read(p)
    assert.match(html, /<meta http-equiv="content-security-policy" content="script-src 'self'[^"]*'sha256-/, p)
    assert.match(html, /static\.cloudflareinsights\.com\/beacon\.min\.js/, p)
    assert.doesNotMatch(html, /googletagmanager|fonts\.googleapis|algolia/i, p)
  }
})

test("search is indexed: Pagefind ran and post pages mark their body", () => {
  assert.ok(existsSync(new URL("pagefind/pagefind.js", DIST)))
  for (const p of posts) assert.match(read(`post/${p}/index.html`), /data-pagefind-body/, p)
})

test("the old offline service worker is replaced by one that unregisters itself", () => {
  assert.match(read("sw.js"), /registration\.unregister\(\)/)
})

test("pages and scripts call no third-party host except analytics and Turnstile", () => {
  // Each of these once sent every visitor's IP elsewhere (images, follower count, fonts).
  const banned = /framerusercontent\.com|flaticon\.com|api\.github\.com|b-r\.io|fonts\.googleapis|getform\.io|lyket/
  const files = ["index.html", ...readdirSync(new URL("_astro/", DIST)).filter(f => f.endsWith(".js")).map(f => `_astro/${f}`)]
  for (const f of files) assert.doesNotMatch(read(f), banned, f)
})

test("a video in a post loads nothing from YouTube before the click", () => {
  for (const p of posts) assert.doesNotMatch(read(`post/${p}/index.html`), /<iframe|youtube-nocookie|ytimg/, p)
})

// --- the owner's /admin page stays private ---

test("/admin is built, tells search engines to stay away", () => {
  assert.match(read("admin/index.html"), /<meta name="robots" content="noindex, nofollow">/)
})

test("/admin is in neither the sitemap, the RSS feed nor the search index", () => {
  assert.doesNotMatch(read("sitemap-0.xml"), /\/admin/)
  assert.doesNotMatch(read("rss.xml"), /\/admin/)
  assert.doesNotMatch(read("admin/index.html"), /data-pagefind-body/)
  // Pagefind fragments are gzip files that hold each indexed page's url.
  const urls = readdirSync(new URL("pagefind/fragment/", DIST))
    .map(f => gunzipSync(readFileSync(new URL(`pagefind/fragment/${f}`, DIST))).toString("latin1").match(/"url":"([^"]*)"/)?.[1])
  assert.ok(urls.length > 0)
  assert.deepEqual(urls.filter(u => !u?.startsWith("/post/")), [])
})

test("post pages are not marked noindex", () => {
  for (const p of posts) assert.doesNotMatch(read(`post/${p}/index.html`), /name="robots"/, p)
})

test("no email address is in any built page, and no Worker secret name is in the site", () => {
  const all = readdirSync(DIST, { recursive: true }).filter(f => /\.(html|xml|js|json|txt|webmanifest)$/.test(f))
  for (const f of all) {
    // Vendor scripts carry authors' addresses in comments: only pages and feeds are checked for those.
    if (/\.(html|xml)$/.test(f)) assert.doesNotMatch(read(f), /[\w.+-]+@[\w-]+\.[a-z]{2,}/i, f)
    assert.doesNotMatch(read(f), /cloudflareaccess|ACCESS_AUD|OWNER_EMAIL|TURNSTILE_SECRET|CONTACT_EMAIL/, f)
  }
})
