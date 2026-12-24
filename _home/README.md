<div align="center">

# abdyas.dev home

Personal home page: who I am, how to reach me, without being scraped or tracked.

[Quick start](#quick-start) • [Getting started](#getting-started) • [Deployment](#deployment-and-operations) • [Open questions](#open-questions)

</div>

The home page at https://abdyas.dev: one static page plus a small Cloudflare Worker that
hides the email address behind Cloudflare Turnstile and forwards the contact form to an
inbox. Free tier only. The blog lives in `../blog` and deploys separately.

Status: live at https://abdyas.dev since 2026-12-06; `www` redirects there.

## Quick start

```bash
cd _home
npm install
printf 'CONTACT_EMAIL=you@example.com\nPUBLIC_EMAIL=me@example.com\nTURNSTILE_SECRET=1x0000000000000000000000000000000AA\n' > .dev.vars
TURNSTILE_SITE_KEY=1x00000000000000000000AA npm run dev -- --port 8787 --local-upstream localhost:8787
# open http://localhost:8787
```

Sent emails are logged in the terminal, not delivered. Both keys above are Cloudflare's
always-pass test keys; the real site key refuses localhost.

## Purpose

- **Problem:** the old page was a Framer site mirrored by `../_worker.js`: it depended on
  Framer, showed the phone number and a scrapeable email.
- **Owner and user:** abdyas. Visitors are recruiters and peers.
- **Constraints:** free Cloudflare tier; no tracking; the address must not be in the HTML;
  page copy is the owner's own words.
- **Decisions:** [ADR 0001: Worker with static assets, not Pages](../docs/adr/0001-home-on-cloudflare-worker.md),
  [ADR 0002: email behind Turnstile, no tracking](../docs/adr/0002-email-behind-turnstile.md).

## Getting started

Prerequisites: Node.js 24.23.0 (`.nvmrc`), npm.

- **Edit the content:** all text is in `content/home/content.md` (private `abdyas-content` repo; sample in [content.example](../content.example/home/content.md)): page title, search
  description, profile and links at the top (`key: value`), the bio
  below (`## ` heading, then paragraphs separated by a blank line). Save, then
  `npm run build` (dev and deploy run it for you). The build stops with a clear error if
  a field is missing or a link isn't `https://`.
- **Latest blog post:** read from the blog's RSS feed at build time, so a new post shows
  after the next home deploy. The build stops if the feed can't be read.
- `public/index.html` is generated (git-ignored): change the layout in
  [template.html](template.html), never the generated file. Privacy text (page and popup):
  `privacy.md` in the content folder; page layout in [privacy.template.html](privacy.template.html). Styles: [public/app.css](public/app.css).
  The blog's privacy popup shows the same `## Summary`, and both popups (contact, privacy) copy
  the blog's `Popup.jsx`; the privacy notice (`public/notice.js`) copies its `PrivacyNotice.jsx`.
  Change them on both sites together.
- `public/lib/` is copied from skillbook `code-standard`: never edit it here.
- Run locally: see [Quick start](#quick-start). `.dev.vars` is git-ignored.
- Without `--local-upstream`, `wrangler dev` uses the `routes` host as the request URL and
  the API refuses the browser's `Origin`.

## Configuration

| Name | Where | What |
| --- | --- | --- |
| `FROM_EMAIL` | `wrangler.jsonc` vars | Sender of contact-form mail, on the onboarded domain |
| `CONTACT_EMAIL` | secret | Inbox for messages (a verified destination address); never shown |
| `PUBLIC_EMAIL` | secret | Address shown to visitors after the check |
| `TURNSTILE_SECRET` | secret | Turnstile secret key |
| `turnstile-sitekey` | `<meta>` in `template.html` | Turnstile site key (public) |

Secrets live in Cloudflare (`npx wrangler secret put <NAME>`) and locally in `.dev.vars`.

## Architecture

- **Build** ([build.js](build.js)): `content.md` + `template.html` → `public/index.html`,
  with title, description, canonical, Open Graph and schema.org `Person` for search
  engines and link previews. `public/robots.txt` and `public/sitemap.xml` are static.
- **Static page** (`public/`): served by Cloudflare straight from the assets store, with
  security headers from [public/_headers](public/_headers).
- **Worker** ([src/worker.js](src/worker.js)): runs only for `/api/*`.
  - `POST /api/email {token}` → `{email}`
  - `POST /api/contact {name, email, message, token}` → `{ok}`, sent with the
    `send_email` binding; Reply goes to the visitor.
  - Both check POST, JSON, same `Origin` and a Turnstile token; input is validated again.

## Deployment and operations

First time (done 2026-12-06, kept for a rebuild):

1. **Turnstile:** dashboard → Turnstile → add widget for `abdyas.dev` (mode: Managed).
   Put the site key in `template.html`; keep the secret key for step 3.
2. **Email sending:** dashboard → Email → onboard `abdyas.dev` for sending, and verify the
   inbox that receives messages as a destination address (Free plan: verified addresses only).
3. **Secrets:**
   ```bash
   npx wrangler login
   npx wrangler secret put CONTACT_EMAIL
   npx wrangler secret put PUBLIC_EMAIL
   npx wrangler secret put TURNSTILE_SECRET
   ```
4. Detach `abdyas.dev` from the old mirror (Pages project `abdyas`) and delete any old
   `www` DNS record: the deploy fails while either exists.
5. `npm run deploy`.
6. **www → apex:** dashboard → Rules → Redirect Rules: `www.abdyas.dev/*` →
   `https://abdyas.dev/${1}`, 301. The worker no longer redirects, since static files skip it.

Later deploys: `npm run deploy`. Logs: dashboard → Workers → `abdyas-home` → Logs
(observability is on). Roll back: dashboard → Deployments → previous version.

## Security

- No secrets in the repo; see [Configuration](#configuration).
- The email address is only served by `/api/email` after a Turnstile check.
- CSP allows scripts only from this site, `challenges.cloudflare.com` (Turnstile) and
  `static.cloudflareinsights.com` (Cloudflare Web Analytics, cookieless).
- No cookies set by the site; theme choice is in the visitor's `localStorage`.

## Maintenance

- Owner: abdyas.
- Wrangler is pinned in `package.json` (`4.172.1`), Node in `.nvmrc`; bump it with skillbook `update-deps`.
- Style and code follow skillbook `code-standard`. Known exception: the text fade-in on
  load (owner's request).
- Tests: `npm test` (`test/worker.test.js`, Node's built-in runner; Turnstile and email
  are faked, no network). Run before every deploy.

## Performance

- Static files never run the worker, so they don't count toward the Workers Free daily
  request limit; only `/api/*` calls do.
- Page weight: about 100 KB in `public/` (photo 35 KB), plus the Turnstile script.

## Pending

- [ ] Confirm the email button and contact form work in production (real Turnstile, real inbox).
- [ ] Maybe deploy on push: connect `abdyas-home` to GitHub (Workers Builds, root `_home`).
- [ ] Maybe a fresh inbox via Cloudflare Email Routing (`me@abdyas.dev` was public).

## Open questions

- Email Sending free-plan limits (messages per day): not checked. Owner, before launch.
- CSP with Turnstile in production: only testable after deploy.
