# 0005. Reader responses and read counts on the blog Worker

Status: accepted
Date: 2026-12-15

## Context
The owner wanted readers to answer a post and to see how many people read it, with as
little risk as possible. The repo allows no third-party script except Turnstile, Cloudflare
Web Analytics and Lyket (CLAUDE.md), the site stays on the Cloudflare free tier, and only
the handle "abdyas" may appear in public.

Rejected:
- **Giscus (GitHub Discussions):** readers need a GitHub account, and it adds a third-party
  script and iframe.
- **Sign in with Google (or other SSO):** stores readers' email addresses, adds Google's
  script and a longer privacy policy, and keeps most readers from writing at all.
- **The API in the home Worker (`abdyas-home`):** needs CORS from the blog, and mixes
  blog data into the Worker that guards the email address.
- **Lyket for claps on responses:** one more id space in a third-party service for small
  counters that D1 holds for free.
- **Side panel for responses (first mockup):** extra open/close state for a blog with few
  responses; the owner picked responses inline under the post.

## Decision
The blog's own Worker gets a small API (`blog/worker/index.js`, run only for `/api/*`) and a
D1 database `abdyas-blog`. Readers post a name and text, no account; Turnstile, rate limits
per caller and site-wide, length limits and a cap of 200 waiting responses keep spam out;
every response waits for the owner's approval on `/admin`, which Cloudflare Access guards
and the Worker checks again. The owner gets an email notice with a fixed subject. Read counts and claps are
plain counters, counted once per browser.

## Consequences
- Easier: same origin (no CORS, CSP `connect-src 'self'`); no new dependency or third party;
  nothing personal stored (no email, IP or cookie).
- Harder: the blog Worker now runs code and needs one-time Cloudflare setup (D1, secrets,
  Access); a push before the D1 exists would deploy a Worker without its database. Read and
  clap counts can be inflated by a script within the rate limit: they are approximate.
