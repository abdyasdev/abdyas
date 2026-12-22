# 0003. Blog on Astro, keeping the MUI look

Status: accepted
Date: 2026-12-09

## Context
The blog ran on Gatsby 5, which is in maintenance only (last release 5.16.1, Feb 2026).
Its dependency tree had 216 npm advisories (build-time), its Algolia search app no longer
existed, and the offline plugin cached old pages in visitors' browsers. The site must stay
static on the Cloudflare free tier, keep its URLs, and look the same until a redesign.

Rejected:
- **Stay on Gatsby:** no new features or security fixes to wait for; the advisories stay.
- **Next.js static export:** heavier build and runtime for a blog with no server logic.
- **Plain React (single-page app):** pages would be empty without JavaScript, bad for search
  engines and link previews.

## Decision
Astro, static build served by the `abdyas-blog` Worker. Posts stay MDX in
`blog/content/posts/`. Each page renders the old MUI components as one React island
(`client:load`); the post text is static HTML from Astro. Search is Pagefind (built from
`dist/`, no third party).

## Consequences
- Easier: 0 npm advisories at the switch; supported framework (Astro is owned by
  Cloudflare since January 2026); search without Algolia; same URLs, RSS and look.
- Harder: every page still ships React + MUI (about 200 KB gzip of JS, as before);
  MUI writes styles at runtime, so the CSP needs `style-src 'unsafe-inline'`. The planned
  redesign can drop MUI and most of the JavaScript.
