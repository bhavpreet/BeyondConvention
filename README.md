# Beyond Convention Delhi 2027 — Website

Single-page landing site for **Beyond Convention Delhi 2027**, styled to the
**Beyond Brand Guidelines v0.5 (December 2026)**: Midnight, Chalk, Marigold and
a little Madder, big Gasoek One headlines, and the brand's column of opening eyes beside the copy.
The rules are in [BRAND.md](BRAND.md).

## Stack

- **Static site** — plain HTML/CSS/JS, no build step.
- **Cloudflare Workers** — serves static assets from `public/` plus the mailing
  list endpoints (KV + Resend) and the Notion text sync.
- **Design tokens** — every colour, font and shape is a CSS custom property.

## Project layout

```
public/
  index.html        # page shell / template
  styles.css        # design tokens (:root) + all component styles
  brand.js          # day/night switch + the opening replay, on every page
  main.js           # renders content.json into the page + the email sign-up
  page.js           # renders the privacy and "delete my data" pages
  turnstile.js      # Cloudflare Turnstile bot check on both forms (public site key)
  privacy.html      # privacy notice (/privacy)
  privacy/delete.html  # unsubscribe / delete my data (/privacy/delete)
  content.json      # editable copy: hero, sign-up, privacy pages, emails
  theme.json        # optional design-token overrides (re-theme without CSS)
src/
  index.js          # Worker: routes requests, runs the cron
  list.js           # mailing list: sign-up, unsubscribe, delete my data
  mail.js           # every call to Resend (email provider)
  cms.js            # Notion CMS: sync published text, serve /content.json
scripts/
  notion-setup.mjs  # creates/tops up the Notion table from content.json
wrangler.jsonc      # deployment config (KV, assets, Notion + mail vars, cron)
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
| `Text`      | The text. For lists (e.g. `hero.subtitle`), separate paragraphs with a blank line |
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

## How to re-theme

There are two ways, both safe:

1. **CSS tokens (recommended for UI/UX people).** Edit the `:root` block at the
   top of `public/styles.css`. It is the source of truth for colours, fonts,
   radii and spacing. Rename-free: just change a value and the whole site updates.
2. **Quick palette experiments (no CSS).** Edit `public/theme.json`. Values
   there override the CSS defaults at runtime. Delete `theme.json` (or any key)
   to fall back to the CSS defaults. Top-level keys override the light theme;
   keys inside a `"night"` object override the night theme.

The site always shows the **night** theme (set on `<html data-theme="night">` in
each page). The day/night button was removed on 30 December 2026, but the light
theme is still in `styles.css` (`:root`; night is the block right below it) and
the switching code in `brand.js`: a button with `data-theme-toggle` works again.
To remember the visitor's choice, also restore the small `psycon-theme` script in
each page's `<head>` (see git history).

The brand rules (colour, type, logo, patterns) are in [BRAND.md](BRAND.md).
How this site applies them:

- **Logo:** the event lockup, inline in each page's header. Source files are in
  `brand/logos`.
- **Side panel:** the primary logo column, on every page. On the landing page it
  opens step by step on load, and again after a sign-up. On phones it moves on
  top; the text pages then show only the logo.
- **Pattern:** none at the moment.
- **Icons and link preview** (`favicon.*`, `icon-*.png`, `beyond-share-*.png`)
  are made from the same logo files.
- **Footer:** the guide's short website disclaimer on every page
  (`content.json` → `footer.disclaimer`); the full one is the last section of
  the privacy notice.
- **Sign-up:** one unticked box covers the 18+ confirmation and email consent.

A few useful tokens:

| Token            | Value      | Purpose                                  |
| ---------------- | ---------- | ---------------------------------------- |
| `--midnight`     | `#120E3D`  | leads: text and buttons by day, page by night |
| `--chalk`        | `#F8F3E7`  | panels by day, text by night             |
| `--marigold`     | `#FFB000`  | the iris; buttons by night               |
| `--madder`       | `#E63A1E`  | rare: tiny pattern dots, the error bar   |
| `--bg` / `--surface` / `--text` / `--muted` / `--btn-bg` | | theme colours (light and night) |
| `--size-*`       |            | the guide's type sizes                   |
| `--panel`        |            | the side panel on every page             |
| `--font-display` | Gasoek One | page headings, caps only                 |
| `--font-body`    | Inter      | everything else                          |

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

## Mailing list (Resend)

Sign-ups go to a mailing list in [Resend](https://resend.com), which also sends
the emails. Code: `src/list.js` (the list logic) and `src/mail.js` (every call
to Resend, so moving provider means rewriting only that file).

- **Sign-up:** the form posts `{ email, consent: true }` to `POST /api/waitlist`.
  The box (18+ and email consent in one, unticked by default) is required. The Worker stores
  `{ email, at, consent: { text, at } }` under `wl:<email>` in the `WAITLIST`
  KV namespace (the exact consent wording is our proof of consent), then adds
  the person to Resend and sends the welcome email.
- **Welcome email:** a Resend template the team edits in the Resend dashboard
  (drafts are safe; only the published version is sent). Its id or alias goes
  in `wrangler.jsonc` → `vars.RESEND_WELCOME_TEMPLATE`. The template must link
  to `{{{UNSUBSCRIBE_URL}}}`, the person's own unsubscribe link.
- **Unsubscribe deletes.** Whichever way someone unsubscribes (the link in the
  welcome email, one-click in their mail app, or Resend's own page from a
  newsletter, reported by webhook), they are deleted from Resend and from KV.
- **Delete my data:** `/privacy/delete` emails a 24-hour link; opening it and
  pressing the button deletes the address. The privacy notice is at `/privacy`.
  Both pages' text is in `content.json` (`privacy`, `forget`), as are the
  emails the Worker writes (`emails`).
- **Bot check:** both forms carry a Cloudflare Turnstile widget
  (`public/turnstile.js`, which holds the public site key; localhost uses
  Cloudflare's test key). The Worker checks the token with Cloudflare before
  a sign-up or a delete link is accepted (`TURNSTILE_SECRET_KEY`; without it
  the check is skipped).
- **Retries:** if Resend fails or the free plan's 100 emails a day are used up,
  the sign-up is kept and the 10-minute cron tries again.
- **Size alert:** once the list reaches `ALERT_AT` (900) subscribers, the cron
  emails `ALERT_EMAIL` once (the free plan covers 1,000 newsletter contacts).

Endpoints: `POST /api/waitlist`, `POST /api/delete-request` `{ email }`,
`POST /api/forget` `{ t }` (or `?t=` for one-click), `POST /api/resend/webhook`.

One-time setup:

1. In Resend, add and verify the domain `thebeyondconvention.com` (add the DNS
   records it shows in Cloudflare, not proxied), and create an API key with
   full access.
2. Create a webhook to `https://thebeyondconvention.com/api/resend/webhook`
   with the `contact.updated` and `contact.deleted` events, and copy its
   signing secret.
3. Give the Worker the secrets (never commit them):
   `wrangler secret put RESEND_API_KEY`, `wrangler secret put RESEND_WEBHOOK_SECRET`,
   and `wrangler secret put LINK_SECRET` (any long random string; changing it
   breaks unsubscribe links already sent).
4. In Cloudflare → Turnstile, add a widget (Managed) for the site's
   hostnames; put its site key in `public/turnstile.js` and
   `wrangler secret put TURNSTILE_SECRET_KEY`.
5. Create and publish the welcome template, put its id in
   `vars.RESEND_WELCOME_TEMPLATE`, and `wrangler deploy`.

Sign-ups made before the Resend keys are set are kept and picked up by the cron
once they are. Entries from before the consent box (no consent recorded) are
left alone and are not added to Resend.
