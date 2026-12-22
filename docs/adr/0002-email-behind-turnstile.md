# 0002. Email behind Turnstile, no tracking

Status: accepted
Date: 2026-12-04

## Context
The owner works in security and doesn't want the site to help anyone profile them: scrape
the email, collect the phone number, or track visitors. The old page showed the phone
number and an email that Cloudflare's obfuscation only lightly encodes.

Rejected:
- **Plain or obfuscated address in the HTML** (`[at]`, JS decoding, image): scrapers and
  AI agents read these.
- **Cookie banner + analytics:** adds tracking the owner doesn't want; a banner without a
  real choice breaks GDPR anyway.

## Decision
- The address is never in the page. `POST /api/email` returns it only with a valid
  Cloudflare Turnstile token; the contact form needs one too.
- No phone, no location badge, socials limited to GitHub.
- No cookies, analytics or third-party scripts except Turnstile; a Privacy page says so.
- Update 2026-12-09: Cloudflare Web Analytics (cookieless, no personal data) is allowed
  on both sites, replacing Google Tag Manager on the blog. CSP allows its script.

## Consequences
- Easier: no consent banner; spam bots get nothing from the HTML.
- Harder: Turnstile (a Cloudflare script) is the one third-party dependency; a browser
  agent that passes Turnstile can still read the address. The blog must follow the same
  rules (it still has GTM and the address in its config: see `_home/README.md` Pending).
