# CLAUDE.md

Personal site of abdyas: the home page at abdyas.dev and the blog at
blog.abdyas.dev. Each part has its own README; they win on domain facts, this file on tooling.

## Layout

- `_home/` — home page: static files in `_home/public/` + Cloudflare Worker `_home/src/worker.js`
  (email reveal and contact form behind Turnstile). How to edit, run and deploy: `_home/README.md`.
- `blog/` — Astro blog (MUI React islands, posts in `content/blog/posts/`): Worker
  `abdyas-blog` (`blog/wrangler.jsonc`) serving the static pages plus the responses/reads API
  in `blog/worker/` (D1, owner-only `/admin` behind Cloudflare Access), built and deployed by
  Workers Builds on every push to `main`. How it works: `blog/README.md`.
- `docs/adr/` — decisions and the options rejected (why a Worker, why the email is hidden).

## Commands

```bash
cd _home && npm install             # pinned wrangler
cd _home && npm run build           # content.md + template.html -> public/index.html
cd _home && npm run dev             # local, needs _home/.dev.vars (see _home/README.md)
cd _home && npm test                # Worker tests (node --test, no network)
cd _home && npm run deploy          # deploy the home page
cd blog && npm run dev              # blog locally (no search: Pagefind runs only in build)
cd blog && npm run build            # astro build + Pagefind + smoke tests on blog/dist
cd blog && npm run preview          # serve blog/dist locally
cd blog && npm run dev:api          # after a build: local D1 + blog Worker API (needs blog/.dev.vars)
```

## Rules

- Personal repo: no PR flow, push to `main`; commit with the
  repo-local `abdyas` identity, never the global one; no employer names, internal hosts
  or the owner's real name in repo docs.
- Before every push that changes how a page looks: build, serve it locally, and look at each
  changed page plus one page of every other kind at desktop 1440x900, tablet 1024x768 and
  phone 390x844, in dark and light. No console errors, no sideways scroll, nothing cut off or
  overlapping. Give the owner the local link; push only when all of it is clean.
- Page copy (bio, headings, labels) is the owner's own words: never rewrite it; add new
  text only when asked, and say which.
- Content (home text, photo, posts) lives in `content/`, a git-ignored clone of the private
  `abdyas-content` repo; `content.example/` is the fallback (see `content-dir.mjs`). Home text: `content/home/content.md`; layout in `_home/template.html`.
  `_home/public/index.html` is generated and git-ignored: never edit it.
- `_home/public/lib/` is copied from skillbook `code-standard`: never edit it here.
- Secrets (`CONTACT_EMAIL`, `PUBLIC_EMAIL`, `TURNSTILE_SECRET`) live in Cloudflare (`wrangler secret put`)
  and in git-ignored `_home/.dev.vars`; never in a committed file.
- The email address must never appear in HTML, JS or config the browser can fetch; it is
  served only by `POST /api/email` after a Turnstile check. Same goal for the blog.
- No tracking: no third-party scripts except Cloudflare Turnstile, Cloudflare Web Analytics
  (cookieless), Lyket (post likes) and YouTube videos in posts, loaded only after the reader
  presses play; `blog/test/dist.test.js` guards the list. Anything else only with a consent banner.
- Style follows skillbook `code-standard` (tokens from `lib/ui.css`, style by class).
  Known exception: the text fade-in on load, requested by the owner.
- A changed post or page URL gets a 301 in `blog/public/_redirects` in the same commit
  (two lines: the bare path, and `/*` → `:splat`).
- Writing a post: first read the style guide `content/blog/writing-style.md`, the home text
  and only the posts not yet in its "Posts learned" list; every push of a post (new or
  revised) adds it to that list in the same push. Rules in the guide's header.
- A draft post's slug or title never goes into this public repo before the post is live.
  The canvas capture job lives in the private content repo (`content/mockups.json`) for that
  reason.

## Learned the hard way

- `wrangler dev` uses the `routes` host as the request URL: local API calls need
  `Origin: http://abdyas.dev`.
- An inline color on an element blocks its `:hover`; style by class.
- `withBusy()` replaces a button's whole content: keep icons outside the button.
- The worker runs only for `/api/*`: page headers go in `_home/public/_headers`, and
  www → apex is a Cloudflare Redirect Rule, not code.
- Turnstile never passes silently in the agenthub browser (one click on the box may give a
  token): test forms in a real browser.
- The reverse-shell/Defender post trips Opus 5.5's cyber safeguard whatever the prompt says:
  work on it with Opus 4.8.

## Ask before

- `wrangler deploy`, changing DNS, custom domains or routes, `wrangler secret put`.
