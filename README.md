# Beyond Convention Delhi 2027 — Website

Single-page landing site for **Beyond Convention Delhi 2027**, modelled on the editorial
style of [tryp.de](https://tryp.de). Built as a static site on **Cloudflare
Workers** (deployed with `wrangler`).

## Stack

- **Static site** — plain HTML/CSS/JS, no build step.
- **Cloudflare Workers** — serves static assets from `public/` plus one dynamic
  endpoint (`POST /api/waitlist`) backed by KV.
- **Design tokens** — every colour, font and shape is a CSS custom property.

## Project layout

```
public/
  index.html        # page shell / template
  styles.css        # design tokens (:root) + all component styles
  main.js           # renders content.json into the page + the email sign-up
  scene.js          # WebGL: living background and mushroom forest
  content.json      # editable copy: hero + sign-up form
  theme.json        # optional design-token overrides (re-theme without CSS)
src/
  index.js          # Worker: serves assets + /api/waitlist
wrangler.jsonc      # deployment config (KV namespace, assets binding)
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

## How to edit content

All copy lives in **JSON**, so non-developers can
edit the site without touching code:

| What you want to change        | Where                                            |
| ------------------------------ | ------------------------------------------------ |
| Hero kicker / title / subtitle | `public/content.json` → `hero`                   |
| Sign-up form wording           | `public/content.json` → `signup`                 |

## How to re-theme

There are two ways, both safe:

1. **CSS tokens (recommended for UI/UX people).** Edit the `:root` block at the
   top of `public/styles.css`. It is the source of truth for colours, fonts,
   radii and spacing. Rename-free: just change a value and the whole site updates.
2. **Quick palette experiments (no CSS).** Edit `public/theme.json`. Values
   there override the CSS defaults at runtime. Delete `theme.json` (or any key)
   to fall back to the CSS defaults. Top-level keys override the light theme;
   keys inside a `"night"` object override the night theme.

The site has a **light / night** theme toggle in the nav; day (light) is the default
(set on `<html data-theme="light">` in `index.html`). Night tokens live in
the `:root[data-theme="night"]` block right below `:root`. The visitor's choice
is remembered in `localStorage`.

The WebGL background and mushroom forest (`scene.js`) have their own shader
palette. The forest sits fixed behind the whole page: alive on the hero and at
the footer, thinning in between, changing (fade out / sprout) as you scroll
down, and veiled by day past the hero so text reads. When WebGL is unavailable
the page falls back to the CSS `--bgfall` gradient, and low-power devices /
reduced-motion users get a still forest.

A few useful tokens:

| Token         | Default   | Purpose                     |
| ------------- | --------- | --------------------------- |
| `--bg`        | `#F7F4EE` | page background (light; night is `#0B0A10`) |
| `--ink`       | `#16131F` | primary text                |
| `--kicker`    | `#5236C9` | eyebrow labels, links       |
| `--accent`    | `#C6F135` | acid-lime primary accent    |
| `--violet`    | `#7A5CFF` | electric-violet secondary   |
| `--font-display` | Archivo | headings / display type   |
| `--font-body` | Inter     | body text                   |

## Run locally

```sh
wrangler dev
```

Then open the printed `http://localhost:8787` (the waitlist form also works
locally, writing to your local KV).

## Deploy

```sh
wrangler deploy
```

This publishes to the Beyond Conference Cloudflare account at
https://beconv.beyond-convention.workers.dev (see `wrangler.jsonc`).

## Waitlist backend

The landing page's email sign-up posts JSON `{ email }` to `POST /api/waitlist`.
The Worker validates the email and stores `{ email, at }` in the `WAITLIST` KV
namespace under the key `wl:<email>` (one entry per address; signing up again
refreshes the timestamp).
