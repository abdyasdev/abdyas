// Static build: Astro renders every page at build time; the Worker serves dist/ and its API (worker/).
import { copyFileSync, mkdirSync } from "node:fs"
import { defineConfig } from "astro/config"
import { CONTENT_DIR } from "../content-dir.mjs"
import mdx from "@astrojs/mdx"
import react from "@astrojs/react"
import sitemap from "@astrojs/sitemap"
import { unified } from "@astrojs/markdown-remark"

import rehypeCode from "./src/lib/rehype-code.js"
import rehypeLinks from "./src/lib/rehype-links.js"
import remarkFigure from "./src/lib/remark-figure.js"
import remarkExcerpt from "./src/lib/remark-excerpt.js"
import remarkWords from "./src/lib/reading-time.js"

// Brand files belong to the content, not the code (see content-dir.mjs): copied into public/.
const PUBLIC = new URL("./public/", import.meta.url)
const FAVICONS = ["favicon.ico", "favicon.svg", "apple-touch-icon.png", "android-chrome-192x192.png", "android-chrome-512x512.png"]
mkdirSync(new URL("favicons/", PUBLIC), { recursive: true })
for (const file of FAVICONS) copyFileSync(`${CONTENT_DIR}/home/${file}`, new URL(`favicons/${file}`, PUBLIC))
copyFileSync(`${CONTENT_DIR}/home/favicon.ico`, new URL("favicon.ico", PUBLIC)) // asked for by its fixed name
copyFileSync(`${CONTENT_DIR}/home/me.jpg`, new URL("me.jpg", PUBLIC)) // share image, see Base.astro
copyFileSync(`${CONTENT_DIR}/blog/avatar.png`, new URL("avatar.png", PUBLIC))

export default defineConfig({
  site: "https://blog.abdyas.dev",
  trailingSlash: "ignore",
  // The dev toolbar covers the footer line in `npm run dev`; it never ships to the live site.
  devToolbar: { enabled: false },
  // /admin is owner-only (Cloudflare Access): keep it out of the sitemap.
  integrations: [mdx(), react(), sitemap({ filter: page => !new URL(page).pathname.startsWith("/admin") })],
  // Script hashes in a <meta> CSP; the rest of the policy is in public/_headers.
  // Styles need 'unsafe-inline': MUI (emotion) writes <style> tags at runtime.
  security: {
    csp: {
      scriptDirective: {
        resources: ["'self'", "https://static.cloudflareinsights.com", "https://challenges.cloudflare.com", "'wasm-unsafe-eval'"],
      },
      styleDirective: { resources: ["'self'", "'unsafe-inline'"] },
    },
  },
  markdown: {
    syntaxHighlight: false,
    processor: unified({
      smartypants: true,
      remarkPlugins: [remarkExcerpt, remarkWords, remarkFigure],
      rehypePlugins: [rehypeCode, rehypeLinks],
    }),
  },
  vite: {
    ssr: { noExternal: ["@mui/material", "@mui/icons-material", "@mui/system", "@mui/utils"] },
    // the content folder for build-time imports (e.g. the home page's privacy.md in lib/posts.js)
    resolve: { alias: { "@content": CONTENT_DIR } },
    // `npm run dev` (hot reload) sends /api to the Worker of `npm run dev:api` (wrangler, :8787).
    server: {
      proxy: { "/api": "http://localhost:8787" },
      // post images live in the content folder beside blog/; the dev server may read them
      fs: { allow: [".", CONTENT_DIR] },
      // WSL on a Windows drive (/mnt/e) sends no file-change events: poll, or hot reload never fires
      watch: { usePolling: true, interval: 300 },
    },
  },
})
