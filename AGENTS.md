# AGENTS.md

Guidance for AI agents (and humans) working in this repository.

## What this is

Landing page for **Beyond Convention Delhi 2027** — an evidence-based forum on
psychedelic science, harm reduction and the future of consciousness in the age
of AI. Modelled on the editorial style of tryp.de.

- **Stack:** plain HTML/CSS/JS static site + a thin Cloudflare Worker.
- **Host:** Cloudflare Workers, deployed with `wrangler`.
- **Repo:** https://github.com/bhavpreet/BeyondConvention

## Project layout

```
public/
  index.html        # page shell / template
  styles.css        # design tokens (:root) + component styles + responsive rules
  main.js           # renders content.json into the page + the email sign-up
  scene.js          # WebGL: living background and mushroom forest
  content.json      # editable copy: hero + sign-up form
  theme.json        # optional design-token overrides (re-theme without CSS)
src/index.js        # Worker: serves assets + POST /api/waitlist (KV)
wrangler.jsonc      # deployment config (KV namespace, assets binding)
```

## ⚠️ Mobile-friendliness is a HARD requirement

This site must be fully usable and look correct on phones. Before considering
any change "done", verify it on small screens. This is a non-negotiable project
standard — treat a mobile regression the same as a build failure.

Concrete rules:

- **No horizontal scrolling.** The page must never overflow the viewport width.
  `body` already sets `overflow-x: clip` as a safety net, but never rely on that
  to hide a broken layout — fix the element that overflows instead.
- **Test at these widths:** 320px, 375px (iPhone SE/13/15), 390px, 414px, 768px,
  and 1024px. On each, confirm `document.documentElement.scrollWidth <=
  document.documentElement.clientWidth`.
- **Display type must scale down.** The hero title and nav logo use
  `clamp()` / responsive `font-size` so big uppercase headings never overflow.
  Keep an eye on the longest strings ("THE ANCIENT.", "BEYOND CONVENTION’27").
- **Touch targets >= ~44px.** The theme toggle, the email field and the sign-up
  button must be comfortably tappable.
- **Responsive breakpoints** (defined at the bottom of `styles.css`). Most
  grids are fluid (`auto-fit` / `flex-wrap`), so they reflow on their own:
  - `760px`  — phone: compact nav (icon-only theme toggle), opaque unblurred glass.
  - `520px`  — small phone: sign-up button drops under the email field,
    smaller display type, tighter padding.
- **Viewport meta tag** must remain present in `index.html` (`width=device-width,
  initial-scale=1`).

How to check quickly during development:

```sh
wrangler dev
# then in DevTools: Responsive Design Mode at 375px and 320px, or run the
# scrollWidth check below in the console.
```

```js
// paste into the browser console at any width:
JSON.stringify({
  clientWidth: document.documentElement.clientWidth,
  scrollWidth: document.documentElement.scrollWidth,
  overflowing: document.documentElement.scrollWidth > document.documentElement.clientWidth,
});
```

## Pre-launch landing page

Until dates and venue are fixed, the site is a single landing screen (hero +
email sign-up). The full website (programme, speakers, tickets, venue, FAQ,
footer) is kept at the git tag `full-site`. To bring it back for launch, start
a branch from `main` and restore it, then make the launch changes:

```sh
git checkout full-site -- public src README.md AGENTS.md
```

Sign-ups collected by the landing page stay in the same `WAITLIST` KV namespace,
so they carry over.

## How to edit content (no code required)

All copy lives in `public/content.json`. The page is a single landing screen:
no dates, venue, tickets or programme until those are fixed.

| Change                          | File / key                                       |
| ------------------------------- | ------------------------------------------------ |
| Hero kicker / title / subtitle | `public/content.json` → `hero`                   |
| Sign-up form wording           | `public/content.json` → `signup`                 |

## How to re-theme

Two ways (see README for the token table):

1. **CSS tokens (for UI/UX).** Edit the `:root` block at the top of
   `public/styles.css` — the source of truth for colours, fonts, radii, spacing.
2. **Quick palette experiments.** Edit `public/theme.json`; values there override
   the CSS defaults at runtime. Delete the file (or any key) to fall back to CSS.

Key tokens: `--bg`, `--ink`, `--kicker`, `--accent`, `--violet`,
`--font-display`, `--font-body`. Light values live in `:root`, night values in
`:root[data-theme="night"]` — set both when adding a theme colour. In
`theme.json`, top-level keys override light and a `"night"` object overrides night.

The WebGL scene (`public/scene.js`) is the one place colours live outside the
tokens: they are in its GLSL shaders.

## Commands

```sh
wrangler dev        # local dev on http://localhost:8787
wrangler deploy     # deploy to the Beyond Conference account (beconv.beyond-convention.workers.dev)
```

## Conventions

- Content is **data, not markup** — don't hardcode copy into `index.html` or
  `main.js`; add it to the JSON files instead.
- Keep the design **token-driven** — no magic colour/font values outside the
  `:root` block (or `theme.json`).
- The sign-up endpoint is `POST /api/waitlist` (JSON `{ email }`); it validates
  the email and stores `{ email, at }` under `wl:<email>` in the `WAITLIST` KV
  namespace.
