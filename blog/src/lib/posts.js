// Everything the pages need about posts, computed once at build time.
import { getCollection, render } from "astro:content"
import { getImage } from "astro:assets"
import kebabCase from "lodash/kebabCase.js"

import privacyText from "@content/home/privacy.md?raw" // alias in astro.config.mjs
import { minutesToRead, wordsIn } from "./reading-time.js"

export const SITE = {
  title: "blog.abdyas.dev",
  author: "Abdyas",
  description:
    "This blog is where I learn out loud, and share my technical notes and tutorials as I work through problems with a security-engineering mindset.",
  url: "https://blog.abdyas.dev",
}

// Lyket keeps claps per id; these two posts were clapped under their Gatsby node ids.
const LYKET_IDS = {
  "2026/hello-world": "522d2f1a-282d-5094-a20c-8269b9c1d31b",
  "2026/reverse-shells-that-beat-windows-defender": "83338107-bf8a-56d7-8887-f3eaff2e568a",
}

export const tagPath = tag => `/tag/${kebabCase(tag)}/`

const fmt = (date, opts) => date.toLocaleDateString("en-US", { timeZone: "UTC", ...opts })
const longDate = d => fmt(d, { month: "long", day: "2-digit", year: "numeric" }) // November 07, 2026
const shortDate = d => fmt(d, { month: "short", year: "numeric" }).replace(" ", ", ") // Nov, 2026

let cache
export async function getPosts() {
  if (cache) return cache
  const entries = (await getCollection("posts")).sort((a, b) => b.data.date - a.data.date)
  cache = await Promise.all(
    entries.map(async entry => {
      const { remarkPluginFrontmatter } = await render(entry)
      // list thumbnail: the post's own square thumbnail, else the centre of the cover cropped square
      const thumbSource = entry.data.thumbnail ?? entry.data.featuredImage
      const square = await getImage({ src: thumbSource, width: 200, height: 200, fit: "cover", position: "centre" })
      return {
        entry,
        id: entry.id,
        lyketId: LYKET_IDS[entry.id] ?? entry.id,
        slug: `/post/${entry.id}/`,
        title: entry.data.title,
        description: entry.data.description,
        category: entry.data.category ?? null,
        tags: entry.data.tags,
        pinned: entry.data.pinned,
        date: entry.data.date,
        dateLong: longDate(entry.data.date),
        dateShort: shortDate(entry.data.date),
        // the title, description and cover are read and looked at too
        timeToRead: minutesToRead(
          remarkPluginFrontmatter.words + wordsIn(`${entry.data.title} ${entry.data.description}`),
          entry.data.slowdowns,
          remarkPluginFrontmatter.pictures + 1
        ),
        excerpt: remarkPluginFrontmatter.excerpt ?? "",
        thumb: square.src,
      }
    })
  )
  return cache
}

// Card data for React islands: plain values only.
export const card = p => ({
  id: p.id, // the API's key for counts
  lyketId: p.lyketId,
  slug: p.slug,
  title: p.title,
  description: p.description,
  category: p.category,
  dateLong: p.dateLong,
  dateShort: p.dateShort,
  timeToRead: p.timeToRead,
  excerpt: p.excerpt,
  thumb: p.thumb,
})

// Tags with counts, sorted like Gatsby's group (plain string order: capitals first).
export async function getTags() {
  const counts = new Map()
  for (const p of await getPosts()) for (const t of p.tags) counts.set(t, (counts.get(t) ?? 0) + 1)
  return [...counts]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([name, count]) => ({ name, count, path: tagPath(name) }))
}

// Data the shared layout needs on every page.
export async function getSiteData() {
  const posts = await getPosts()
  // Pinned in file order (Gatsby listed them unsorted, so by path).
  const pinned = posts.filter(p => p.pinned).sort((a, b) => (a.id < b.id ? -1 : 1))
  return { pinned: pinned.map(card), tags: await getTags(), privacy: privacySummary() }
}

/** The "## Summary" paragraphs of the home page's privacy.md: the privacy popup, the same text on both sites. */
function privacySummary() {
  const section = privacyText.split(/^## /m).find(s => /^summary\s*$/i.test(s.split("\n")[0])) // as the home build.js
  if (!section) throw new Error("privacy.md: needs a ## Summary section")
  return section
    .split("\n")
    .slice(1)
    .join("\n")
    .split(/\n\s*\n/)
    .map(p => p.trim().replace(/\s*\n\s*/g, " "))
    .filter(Boolean)
}
