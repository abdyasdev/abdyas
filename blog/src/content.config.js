import { defineCollection, z } from "astro:content"
import { glob } from "astro/loaders"
import { CONTENT_DIR } from "../../content-dir.mjs"
import { SLOWDOWNS } from "./lib/reading-time.js"

// <content>/blog/posts/<year>/<slug>/index.mdx -> id "<year>/<slug>" -> URL /post/<year>/<slug>/
const posts = defineCollection({
  loader: glob({
    base: `${CONTENT_DIR}/blog/posts`,
    pattern: "**/index.{md,mdx}",
    generateId: ({ entry }) => entry.replace(/\/index\.mdx?$/, ""),
  }),
  schema: ({ image }) =>
    z.object({
      title: z.string(),
      description: z.string(),
      date: z.coerce.date(),
      category: z.string().optional(),
      tags: z.array(z.string()).default([]),
      featuredImage: image(),
      // square list thumbnail (owner: a cover cropped square cuts its text); none: the cover's centre
      thumbnail: image().optional(),
      pinned: z.boolean().default(false),
      // what makes the post slower to read, for its reading time; required, [] for none
      slowdowns: z.array(z.enum(SLOWDOWNS)).refine(a => new Set(a).size === a.length, "a slowdown is listed twice"),
    }),
})

export const collections = { posts }
