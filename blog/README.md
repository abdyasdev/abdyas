# blog.abdyas.dev

The blog: an [Astro](https://astro.build) static site served by the Cloudflare Worker
`abdyas-blog` (static pages plus a small API in `worker/`). Look and layout come from the
[Gatsby Medium Blog](https://github.com/BrianRuizy/gatsby-medium-blog) template, kept as
MUI React components.

## How it works

- Posts: `content/blog/posts/<year>/<slug>/index.mdx` (repo root; private `abdyas-content` repo, sample in `content.example/`) with their images beside them.
  URL: `/post/<year>/<slug>/`. Frontmatter: `title`, `description`, `date`, `category`,
  `tags`, `featuredImage`, `pinned`, and an optional square `thumbnail` for the lists (else the
  cover's centre is cropped; schema in `src/content.config.js`). Required: `slowdowns`, what makes
  the post slower to read (`[]` for none; the build fails without it).
- Reading time (`src/lib/reading-time.js`): the words a reader sees / a speed from 175 words a
  minute (no slowdown) to 100 (all four), plus a few seconds per picture, rounded.
- Each page is Astro HTML plus one React island (`src/views/*.jsx`, `client:load`) for the
  MUI layout. The post text is static HTML passed into that island; its styles are in
  `src/styles/post-body.css`. The page frame and lists (three columns from 1181px: newsletter,
  content, search/topics/GitHub; one column below) are plain classes in `src/styles/frame.css`.
- Markdown plugins in `src/lib/`: Prism highlighting with line numbers, image captions,
  links in a new tab, and the 140-character excerpt used by post cards and RSS.
- Every post gets these without extra work: text in self-hosted Charis SIL (the free Charter
  design, so Windows and Android match Mac); an image alone in a paragraph becomes a figure
  whose alt text is the caption (write the alt as the caption) and opens full size on tap;
  the post ends with Claps, Share, Responses and three More stories.
- Responses and reads (API in `worker/index.js`, database D1 `abdyas-blog`, schema in
  `migrations/`): a post shows its read count and approved responses; the topic lists show
  each post's response and read counts (one `GET /api/counts` call) and clap count; the home
  list shows reading time only. A reader posts a
  response with a name and text (no account, Turnstile check); it waits until the owner
  approves it on `/admin`, and the owner gets an email notice. Replies go one level deep;
  the owner's reply shows with an Author tag. Reads and claps count once per browser
  (localStorage), so the numbers are approximate. Decision and options rejected:
  [ADR 0005](../docs/adr/0005-responses-on-the-blog-worker.md).
- Search: [Pagefind](https://pagefind.app) indexes `dist/` after the build; the dialog
  loads `/pagefind/pagefind.js`. Not available in `npm run dev`.
- RSS at `/rss.xml` (the home page build reads its newest post), sitemap at
  `/sitemap-index.xml`.
- `public/sw.js` removes the offline service worker the Gatsby version installed.
- Claps: [Lyket](https://lyket.dev); the public key comes from the build variable
  `PUBLIC_LYKET_API_KEY`. The lists read all their counts in one batched Lyket call, without
  a Lyket session id (`src/lib/claps.js`). Contact form: posts to `https://abdyas.dev/api/contact` (the home Worker, same Turnstile check as the home page; it allows this origin by CORS). The footer's Privacy opens the `## Summary` of the home page's `privacy.md` (content folder) in the same popup (`src/components/Popup.jsx`, copied by the home page). A privacy notice (`src/components/PrivacyNotice.jsx`) shows on every page until the reader clicks OK (kept in localStorage).

## Security

- Headers for every file in [public/_headers](public/_headers): CSP, nosniff, referrer,
  HSTS; long cache for `/_astro/*`. Astro adds a `<meta>` CSP with hashes for each inline
  script (`security.csp` in `astro.config.mjs`); both policies apply.
- A new third-party host (image, API, form) must be added to the CSP in `_headers`, or the
  browser blocks it.
- The API (`worker/index.js`): every state change is POST + JSON + same `Origin`; SQL uses
  bound parameters only; Workers rate limits per caller (IPv4, or IPv6 /64; only a key) and
  site-wide (writes stay under D1's free daily limit); at most 200 responses waiting; name
  1-50 and text 1-2000 characters, a name containing "abdyas" is refused; Turnstile tokens
  must come from this host. It stores no email, IP or cookie, and Workers invocation logs
  are off (they would keep each request's IP). Responses render as plain text (links are
  not clickable).
- `/admin` and `/api/admin/*`: Cloudflare Access lets only the owner in, and the Worker
  checks the Access token again on every call (signature, audience, issuer, expiry, email).
  `/admin` has `noindex` and is left out of the sitemap and search.
- Secrets live in Cloudflare (`npx wrangler secret put <NAME>`), never in the repo: the Lyket
  key is public by design; the API needs `TURNSTILE_SECRET`, `CONTACT_EMAIL`, `OWNER_EMAIL`,
  `ACCESS_TEAM`, `ACCESS_AUD`. Secrets, not dashboard vars: `wrangler deploy` removes vars
  that are not in `wrangler.jsonc`.

## Run and deploy

```bash
npm install
npm run dev        # http://localhost:4321, hot reload; /api goes to dev:api below
npm run build      # astro build, Pagefind index, then smoke tests on dist/
npm test           # smoke tests only (needs a build)
npm run preview    # serve dist/
npm run dev:api    # after a build: local D1 + Worker on http://localhost:8787 (needs .dev.vars)
```

`.dev.vars` (git-ignored) for `dev:api`: `TURNSTILE_SECRET=1x0000000000000000000000000000000AA`
(Turnstile's always-pass test secret), `CONTACT_EMAIL` and `DEV_EMAIL` (any address;
`DEV_EMAIL` skips Access on localhost only). Mail is only simulated locally.

Run `npm run dev` with `ASTRO_DEV_BACKGROUND=0` when an AI agent starts it: Astro 7 then puts
the server in the background with a 30 s start limit, which the slow `/mnt/e` drive misses.

The page background `public/bg-doodle.webp` is cut from a free Freepik/Magnific illustration
("Illustration of social media concept", file 18312); its credit line is UNVERIFIED.

One-time Cloudflare setup for the API, done 2026-12-15 (each step changes the live account):
1. `npx wrangler d1 create abdyas-blog`, put its id in `wrangler.jsonc`, then
   `npx wrangler d1 migrations apply DB --remote`.
2. `npx wrangler secret put` (run in `blog/`) for `TURNSTILE_SECRET` (same as the home
   Worker), `CONTACT_EMAIL`, `OWNER_EMAIL`, `ACCESS_TEAM`, `ACCESS_AUD`.
3. Zero Trust: an Access application (public hostnames, not the Worker itself, which would
   lock the whole blog) for `blog.abdyas.dev/admin` and `blog.abdyas.dev/api/admin`,
   allowing only the owner's email. `ACCESS_AUD` is its AUD tag (Additional settings);
   `ACCESS_TEAM` is the team domain's first part (`<team>.cloudflareaccess.com`, made up by
   Cloudflare at onboarding, not a name of your choice; a wrong one lets you log in but
   every admin call fails).
4. The `send_email` binding uses Email Routing on abdyas.dev with `CONTACT_EMAIL` as a
   verified destination (set up for the home Worker's contact form). Verified 2026-12-15:
   a test response mailed the owner.

Deploy: push to `main`. Workers Builds (root `blog`, build `npm run build`, deploy
`npx wrangler deploy`) publishes `dist/` to blog.abdyas.dev. Node version: `.nvmrc`;
wrangler is pinned in `package.json`. To check headers locally: `npm run build`, then
`npx wrangler dev` (serves `dist/` with `_headers`).
