<div align="center">

# abdyas.dev

Personal home page and blog of abdyas.

[Getting started](#getting-started) • [Deployment](#deployment-and-operations) • [Open questions](#open-questions)

</div>

Two sites on Cloudflare's free tier, one repo. Status: both live. Current as of 2026-12-10.

| Part | URL | Folder | Docs |
| --- | --- | --- | --- |
| Home page | https://abdyas.dev | [`_home/`](_home/) | [`_home/README.md`](_home/README.md) |
| Blog | https://blog.abdyas.dev | [`blog/`](blog/) | [`blog/README.md`](blog/README.md) |

## Purpose

- **Problem:** a personal page and a technical blog that are not scraped, tracked or tied
  to a site builder.
- **Constraints:** Cloudflare free tier; no tracking (only Turnstile and cookieless
  Cloudflare Web Analytics); the email address is never in the HTML; page copy is the
  owner's own words.
- **Decisions:** [ADR 0001: home as a Worker](docs/adr/0001-home-on-cloudflare-worker.md),
  [ADR 0002: email behind Turnstile](docs/adr/0002-email-behind-turnstile.md),
  [ADR 0003: blog on Astro](docs/adr/0003-blog-on-astro.md).

## Getting started

Prerequisites: Node.js 24.23.0 (`.nvmrc` in each part), npm.

Content (home text, photo, posts) is not in this repo. Without it the builds use the sample
in `content.example/`. The owner clones the private content repo into `content/` (git-ignored):

```bash
git clone git@github.com:abdyasdev/abdyas-content.git content   # owner only
cd _home && npm install && npm run build   # home page, see _home/README.md to run it
cd blog && npm install && npm run dev      # blog at http://localhost:4321
```

## Deployment and operations

| Part | Worker | Deploy |
| --- | --- | --- |
| Home page | `abdyas-home` | `cd _home && npm run deploy` (manual); a push to `abdyas-content` also starts a build, through its workflow |
| Blog | `abdyas-blog` | push to `main`: Workers Builds runs `sh ../fetch-content.sh && npm run build` and `npx wrangler deploy` in `blog/` |

Logs and rollback: Cloudflare dashboard → Workers → the Worker → Logs / Deployments.

Gotchas:
- Build variables go under Worker → Settings → Build → "Build variables and secrets"; the
  create wizard takes only one.
- A Pages custom domain leaves its DNS record behind: the Worker custom domain fails (code
  100117) until both are gone.
- Without `content/`, both builds silently use `content.example/`: a deploy from a fresh
  clone publishes the sample.
- Astro 7 `astro dev` detaches: stop it with `npx astro dev stop`.
- The home build reads the blog RSS, so it fails while the blog is redeploying: retry.
- Recreating the GitHub repo breaks Workers Builds: reinstall the Cloudflare GitHub App, then
  disconnect and connect the repo in each Worker. That drops its build variables (enter them
  again, `CONTENT_TOKEN` included); the deploy hook stays.

## Maintenance

- Dependencies: once a month (first week), run skillbook `update-deps` in `_home/` and
  `blog/`, then `npm audit` in both; commit as `build:`. Versions are pinned exactly;
  Node in each `.nvmrc`.
- Tests: `cd _home && npm test`; the blog's smoke tests run inside `npm run build`.
- `CONTENT_TOKEN` (Workers Builds secret, one per Worker; GitHub fine-grained tokens
  `abdyas-content-read` for the blog and `abdyas-home-content` for the home page, Contents
  read-only on `abdyas-content`): both expire 2027-11-12, renew before then or builds fail.

## Open questions

- Home deploy on push (Workers Builds, root `_home`), like the blog: owner to decide.
