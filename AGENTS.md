# AGENTS.md

Guidance for AI agents (and humans) working in this repository.

## What this is

Landing page for **Beyond Convention Delhi 2027** — an evidence-based forum on
psychedelic science, harm reduction and the future of consciousness in the age
of AI. Styled to the Beyond Brand Guidelines v0.5 plus Madder. **Read
[BRAND.md](BRAND.md) before any visual change**: it holds the colour, type, logo
and pattern rules.

- **Stack:** plain HTML/CSS/JS static site + a thin Cloudflare Worker.
- **Host:** Cloudflare Workers, deployed with `wrangler`.
- **Repo:** https://github.com/bhavpreet/BeyondConvention

## Project layout

```
public/
  index.html        # page shell / template
  styles.css        # design tokens (:root) + component styles + responsive rules
  brand.js          # day/night switch, the opening replay, the privacy pages' footer pattern
  main.js           # renders content.json into the page + the email sign-up
  page.js           # renders the privacy and "delete my data" pages
  turnstile.js      # Cloudflare Turnstile bot check on both forms (public site key)
  privacy.html      # privacy notice (/privacy)
  privacy/delete.html  # unsubscribe / delete my data (/privacy/delete)
  content.json      # editable copy: hero, sign-up, privacy pages, emails
  theme.json        # optional design-token overrides (re-theme without CSS)
BRAND.md            # brand rules (guide v0.5 + Madder)
brand/logos/        # logo artwork, day and night versions
src/index.js        # Worker: routes requests, runs the cron
src/list.js         # mailing list: sign-up with consent, unsubscribe, delete my data
src/mail.js         # every call to Resend (email provider)
src/cms.js          # Notion CMS: cron sync of published text, serves /content.json
scripts/notion-setup.mjs  # creates/tops up the Notion table from content.json
wrangler.jsonc      # deployment config (KV, assets, Notion + mail vars, cron)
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
  Keep an eye on the longest strings ("THE ANCIENT," in Gasoek One, the
  BEYOND wordmark in the nav).
- **Touch targets >= ~44px.** The theme toggle, the email field, the consent
  checkbox (its whole label) and the buttons must be comfortably tappable.
- **Responsive breakpoints** (defined at the bottom of `styles.css`). Most
  grids are fluid (`auto-fit` / `flex-wrap`), so they reflow on their own:
  - `860px`  — the side panel (the column of eyes) moves on top of the copy.
  - `620px`  — phone: sign-up button drops under the email field, thinner
    footer pattern.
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

## Editing text in Notion (switched off)

**Off since 29 December 2026.** The site's text comes only from
`public/content.json`; editing the Notion table changes nothing. To switch it
back on, first bring the table's rows in line with `content.json` (published
rows override it), then set `NOTION_DATABASE_ID` in `wrangler.jsonc` to
`4374bad3bb7e80e498cad882c559dd19` and deploy. How it works when on:

The site's text can also be edited in a Notion table, without a deploy. Each
row is one piece of text:

| Column      | What it is                                                     |
| ----------- | -------------------------------------------------------------- |
| `Key`       | Where the text goes, as a path into `content.json`, e.g. `hero.kicker` |
| `Text`      | The text. For lists (e.g. `hero.subtitle`), separate paragraphs with a blank line; a single line break starts a new line |
| `Published` | Only ticked rows go live                                       |
| `Notes`     | Free notes for editors; the site ignores this                  |

How it works (`src/cms.js`): every 10 minutes a cron trigger reads the ticked
rows and saves them in the `WAITLIST` KV namespace (key `cms:overrides`).
`/content.json` is then served as `public/content.json` with that text applied.
A row that is unticked, empty or deleted falls back to the text in the repo,
and if Notion can't be reached the last good copy keeps serving. To publish
straight away instead of waiting, open
`/api/cms/refresh?key=<CMS_REFRESH_KEY>`. Plain text only: bold, italics and
links in Notion are not carried over.

One-time setup:

1. In Notion, create an internal integration (Settings → Connections →
   Develop or manage integrations) with *Read content*, *Update content* and *Insert content*,
   and copy its secret.
2. Create a page for the website text, and share it with the integration
   (page menu `•••` → Connections → add the integration).
3. Create the table, filled with the current text:
   `NOTION_TOKEN=<secret> node scripts/notion-setup.mjs <link to that page>`
   It prints the table's id. Put it in `wrangler.jsonc` → `vars.NOTION_DATABASE_ID`.
4. Give the Worker the secrets (never commit them):
   `wrangler secret put NOTION_TOKEN` and `wrangler secret put CMS_REFRESH_KEY`
   (any long random string), then `wrangler deploy`.

When new text is added to `content.json` (e.g. when the full site comes back),
add the missing rows without touching existing ones:
`NOTION_TOKEN=<secret> node scripts/notion-setup.mjs --database <table link or id>`

## Mailing list

Sign-ups go to Resend with one required box (18+ and email consent); a welcome email is sent at
once; unsubscribing (any route) or `/privacy/delete` deletes the person from
Resend and KV. Details and setup: README → "Mailing list (Resend)".

## How to re-theme

Two ways (see README for the token table):

1. **CSS tokens (for UI/UX).** Edit the `:root` block at the top of
   `public/styles.css` — the source of truth for colours, fonts, radii, spacing.
2. **Quick palette experiments.** Edit `public/theme.json`; values there override
   the CSS defaults at runtime. Delete the file (or any key) to fall back to CSS.

Key tokens: brand `--midnight`, `--chalk`, `--marigold`, `--madder`; theme
`--bg`, `--surface`, `--text`, `--muted`, `--btn-bg`, `--alert`, `--panel`, `--jaali-*`;
type `--font-display`, `--font-body`, `--size-*`; shape `--radius-*`. Theme values
live in `:root` and `:root[data-theme="night"]`; the brand colours are the same
in both.

**Brand rules:** follow `BRAND.md`. The ones most often broken: only those four
colours (plus White as paper), Madder used least and never for text, the iris
always Marigold, nothing on top of a pattern, Gasoek One for page headings only,
no plants, mushrooms, pills or powders, and a disclaimer in every page footer.

## Commands

```sh
wrangler dev        # local dev on http://localhost:8787
wrangler deploy     # deploy to the Beyond Conference account (beconv.beyond-convention.workers.dev)
```

## Conventions

- Content is **data, not markup** — don't hardcode copy into `index.html` or
  `main.js`; add it to the JSON files instead. When the Notion sync is on (it is off now), text published in Notion
  overrides `content.json` key by key, so after adding new keys run
  `scripts/notion-setup.mjs --database …` to give editors rows for them.
- Keep the design **token-driven** — no magic colour/font values outside the
  `:root` block (or `theme.json`).
- The sign-up endpoint is `POST /api/waitlist` (JSON `{ email, consent: true }`).
  See README → "Mailing list (Resend)" for the whole flow and its setup.
- **DPDP (India's data protection law):** collect only the email and the
  consent record; unsubscribing must delete the person everywhere (Resend and
  KV); never email anyone without a recorded consent. Keep every Resend call in
  `src/mail.js`.
