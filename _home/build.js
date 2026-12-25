// Builds public/index.html from content.md and public/privacy.html from privacy.md (in the content folder, see content-dir.mjs) + template.html. The latest blog post comes from the
// blog's RSS feed, so the build fails if the feed can't be read. Runs before every
// `wrangler dev` / `wrangler deploy` (the "build" step in wrangler.jsonc).
// content.md supports only what the page uses: front matter `key: value` lines (`#` = comment),
// `## ` headings and plain paragraphs. Everything is HTML-escaped.
import { copyFileSync, readFileSync, writeFileSync } from "node:fs";
import { CONTENT_DIR } from "../content-dir.mjs";

const HOME = `${CONTENT_DIR}/home`;

const FIELDS = [
  "title", "description", "url",
  "name", "role", "tag", "github",
];
const URL_FIELDS = ["url", "github"];

const FEED_URL = "https://blog.abdyas.dev/rss.xml";

const ESCAPES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const esc = (s) => s.replace(/[&<>"']/g, (c) => ESCAPES[c]);

const XML_ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
/** Plain text of an XML value, so esc() doesn't escape it twice. */
const unescapeXml = (s) => s.replace(/&(?:#x([\da-f]+)|#(\d+)|(amp|lt|gt|quot|apos));/gi, (_, hex, dec, name) =>
  name ? XML_ENTITIES[name.toLowerCase()] : String.fromCodePoint(hex ? parseInt(hex, 16) : Number(dec)));

/** Front matter fields and the body text of a `---`-fenced Markdown file. */
function parse(md) {
  const m = md.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!m) throw new Error("content.md: missing the --- front matter block at the top");
  const fields = new Map();
  for (const line of m[1].split("\n")) {
    if (line.trim().startsWith("#")) continue;
    const i = line.indexOf(":");
    if (i > 0) fields.set(line.slice(0, i).trim(), line.slice(i + 1).trim());
  }
  return { fields, body: m[2] };
}

/** Bio HTML: the first `## ` heading labels the section; each block fades in one step later. */
function bioHtml(body) {
  const blocks = body.split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);
  let step = 2;
  let headingDone = false;
  return blocks
    .map((block) => {
      const cls = `fx d${Math.min(step++, 6)}`;
      if (block.startsWith("## ")) {
        const id = headingDone ? "" : ' id="about-h"';
        headingDone = true;
        return `        <h2 class="${cls} eyebrow"${id}>${esc(block.slice(3).trim())}</h2>`;
      }
      return `        <p class="${cls}">${esc(block.replace(/\s*\n\s*/g, " "))}</p>`;
    })
    .join("\n");
}

/** Newest 3 {title, url, date} in the RSS feed, throws if offline, blog down or format changed. */
async function latestPosts() {
  const res = await fetch(FEED_URL, { signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const text = (item, tag) => {
    const m = item.match(new RegExp(`<${tag}>(<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?</${tag}>`));
    if (!m) return "";
    return (m[1] ? m[2] : unescapeXml(m[2])).trim(); // CDATA holds plain text already
  };
  const posts = (await res.text()).split("<item>").slice(1)
    .map((i) => ({ title: text(i, "title"), url: text(i, "link"), date: Date.parse(text(i, "pubDate")) || 0 }))
    .filter((p) => p.title && p.url.startsWith(new URL(FEED_URL).origin + "/"));
  if (!posts.length) throw new Error("no posts found");
  return posts.sort((a, b) => b.date - a.date).slice(0, 3);
}

const { fields, body } = parse(readFileSync(`${HOME}/content.md`, "utf8"));
// Brand files belong to the content, not the code: copy them next to the page.
for (const f of ["me.jpg", "favicon.svg", "favicon.ico", "apple-touch-icon.png"]) copyFileSync(`${HOME}/${f}`, `public/${f}`);
// Drawn into the page: its colour follows the theme button and public/logo.js moves it.
const logo = readFileSync(`${HOME}/logo-alive.svg`, "utf8").trim();
// Header logo and name heading: SVG paths in the logo font, so both look the same on every device.
const wordmark = readFileSync(`${HOME}/wordmark.svg`, "utf8").trim();
const nameSvg = readFileSync(`${HOME}/name.svg`, "utf8").trim();
const missing = FIELDS.filter((f) => !fields.get(f));
if (missing.length) throw new Error(`content.md: missing ${missing.join(", ")}`);
const notHttps = URL_FIELDS.filter((f) => !fields.get(f).startsWith("https://"));
if (notHttps.length) throw new Error(`content.md: ${notHttps.join(", ")} must start with https://`);
if (!fields.get("url").endsWith("/")) throw new Error("content.md: url must end with /");

// Latest posts as rows; dates in UTC so they match the feed whatever the build machine's timezone.
const blogPosts = (await latestPosts()).map((p) => {
  const d = new Date(p.date);
  const day = d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  return `          <a class="bpost" href="${esc(p.url)}" title="${esc(p.title)}">
            <span class="post"><span class="track">${esc(p.title)}</span></span>
            <span class="meta"><time datetime="${d.toISOString().slice(0, 10)}">${day}</time></span>
          </a>`;
}).join("\n");

/** schema.org Person for search engines; `<` escaped so the JSON can't close its <script>. */
function personJson(f) {
  const person = {
    "@context": "https://schema.org",
    "@type": "Person",
    name: f.get("name"),
    jobTitle: "Software Engineer",
    description: f.get("description"),
    url: f.get("url"),
    image: `${f.get("url")}me.jpg`,
    sameAs: [f.get("github"), new URL(FEED_URL).origin + "/"],
  };
  return JSON.stringify(person).replace(/</g, "\\u003c");
}

/** privacy.md: `## Summary` paragraphs feed the popup, `## Policy` paragraphs the /privacy page. */
function privacyParts() {
  const { fields, body } = parse(readFileSync(`${HOME}/privacy.md`, "utf8"));
  const updated = fields.get("updated") ?? "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(updated)) throw new Error("privacy.md: updated must be YYYY-MM-DD");
  const parts = {};
  for (const sec of body.split(/^## /m).slice(1)) {
    const [head, ...rest] = sec.split("\n");
    parts[head.trim().toLowerCase()] = rest.join("\n").split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean)
      .map((b) => `        <p>${esc(b.replace(/\s*\n\s*/g, " "))}</p>`).join("\n");
  }
  if (!parts.summary || !parts.policy) throw new Error("privacy.md: needs a ## Summary and a ## Policy section");
  const date = new Date(`${updated}T00:00:00Z`);
  return {
    ...parts,
    updated_iso: updated,
    updated: date.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }),
  };
}

const privacy = privacyParts();
let page = readFileSync("privacy.template.html", "utf8")
  .replace("{{policy}}", privacy.policy)
  .replaceAll("{{updated_iso}}", privacy.updated_iso)
  .replaceAll("{{updated}}", privacy.updated)
  .replaceAll("{{url}}", esc(fields.get("url")))
  .replaceAll("{{year}}", String(new Date().getFullYear()))
  .replace("{{wordmark}}", wordmark);
if (page.includes("{{")) throw new Error("privacy.template.html: a {{placeholder}} has no value");
writeFileSync("public/privacy.html", page);
console.log("built public/privacy.html");

let html = readFileSync("template.html", "utf8")
  .replace("{{privacy}}", privacy.summary)
  .replace("{{wordmark}}", wordmark)
  .replace("{{logo}}", logo)
  .replace("{{name_svg}}", nameSvg)
  .replace("{{bio}}", bioHtml(body))
  .replace("{{blog_posts}}", blogPosts)
  .replace("{{person_json}}", personJson(fields));
// "A | B" in the role shows as two lines, so a long role never breaks mid-phrase.
html = html.replace("{{role}}", esc(fields.get("role")).replaceAll(" | ", "<br>"));
html = html.replace("{{tags}}", fields.get("tag").split(/\s*(?:&|,)\s*/).filter(Boolean).map((t) => `<li>${esc(t)}</li>`).join(""));
for (const f of FIELDS) html = html.replaceAll(`{{${f}}}`, esc(fields.get(f)));
if (html.includes("{{")) throw new Error("template.html: a {{placeholder}} has no value");

// Local preview only: the real Turnstile site key refuses localhost.
const testKey = process.env.TURNSTILE_SITE_KEY;
if (testKey) {
  html = html.replace(/(name="turnstile-sitekey" content=")[^"]*/, `$1${esc(testKey)}`);
}

writeFileSync("public/index.html", html);
console.log("built public/index.html");
