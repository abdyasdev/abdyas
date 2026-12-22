# 0001. Home page as a Cloudflare Worker with static assets

Status: accepted
Date: 2026-12-04

## Context
The home page was a Framer site mirrored onto abdyas.dev by `_worker.js`. It depended on
Framer and its template licence (designed by a third party), and the contact form needed
somewhere to send mail. It had to stay on Cloudflare's free tier.

Rejected:
- **Keep Framer:** template licence limits reuse outside Framer; no control over what the
  page exposes.
- **Snapshot of the Framer output:** Framer's runtime code is theirs; hard to edit.
- **Cloudflare Pages + Functions:** the `send_email` binding is documented for Workers; no
  confirmation it works from Pages Functions.
- **Merge into the Gatsby blog:** most work, two concerns in one build.

## Decision
`_home/`: static files in `public/` served by Workers static assets, and a Worker
(`src/worker.js`) that runs only for `/api/*`. Own design and code; the owner's copy kept
word for word. Mail goes out through the `send_email` binding.

## Consequences
- Easier: no framework or build step; edit HTML and deploy; static files cost no worker
  requests.
- Harder: www → apex needs a Cloudflare Redirect Rule (the worker no longer sees asset
  requests); Email Sending is in beta, and on the Free plan only sends to verified addresses.
