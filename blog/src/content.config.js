import { defineCollection, z } from "astro:content"
import { glob } from "astro/loaders"
import { CONTENT_DIR } from "../../content-dir.mjs"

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
    }),
})

export const collections = { posts }
