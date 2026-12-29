# Beyond brand rules for this website

The rules every page and every future change follows. Source: **Beyond Brand
Guidelines v0.5 (December 2026)**, plus **Madder**, which the team added to the
palette on 29 December 2026. When the guide changes, change this file and the
tokens at the top of `public/styles.css` together.

## Colour

| Colour   | Hex       | RGB         | CMYK        | Job                                                            |
| -------- | --------- | ----------- | ----------- | -------------------------------------------------------------- |
| Midnight | `#120E3D` | 18 14 61    | 70 77 0 76  | Leads. The ground at night, the words by day. Use it most.     |
| Chalk    | `#F8F3E7` | 248 243 231 | 0 2 7 3     | Letters and shapes on Midnight; soft panels on White.          |
| Marigold | `#FFB000` | 255 176 0   | 0 31 100 0  | The light: the iris, highlights, calls to action. Keep it small. |
| Madder   | `#E63A1E` | 230 58 30   | 0 75 87 10  | The hot accent. Use the least.                                 |

White is the paper in light mode, not a fifth colour. Indigo, Neel and the older
Lilac, Green and Butter are retired: don't use them.

- Aim for about 60% Midnight, 30% Chalk or White, 10% Marigold. Madder comes
  out of that last 10%: one small use per screen.
- If a layout looks busy, take Marigold away first.
- Flat colour only: no gradients, neon, shadows or effects.

**Text pairings.** Allowed for all text: Chalk on Midnight (16.4:1), Marigold on
Midnight (9.9:1), Midnight on Marigold (9.9:1), Midnight on Chalk or White.
Madder is for shapes only: it reaches 4.2:1 on White, 4.3:1 on Midnight, 3.8:1
under Chalk and 2.3:1 on Marigold, and body text needs 4.5:1. Marigold is never
text on White or Chalk (1.8:1).

**Day and night.** Night is the default. Only the grounds change; the accents stay.

| Role       | Day      | Night             |
| ---------- | -------- | ----------------- |
| Page       | White    | Midnight          |
| Panels     | Chalk    | Surface `#241F4C` |
| Text       | Midnight | Chalk             |
| Muted text | `#595677`| `#B3AEB4`         |
| Button     | Midnight | Marigold          |

## Type

| Use               | Style                                 |
| ----------------- | ------------------------------------- |
| Page heading      | Gasoek One, capitals, 32–120px        |
| Subheading        | Inter Bold, 18–28px                   |
| Body              | Inter Regular, 16px, line height 1.55 |
| Labels, buttons   | Inter SemiBold, 13–15px               |
| Captions, legal   | Inter Regular, 12–13px                |

Gasoek One is only for page headings. Form fields stay at 16px or more, or
iPhones zoom in when they are tapped. Both fonts are in `public/fonts`.

## Logo

Artwork is in `brand/logos`: the eye, the wordmark and the event lockup, each
for Midnight and for White. Place the file; never retype it.

- By day: Midnight letters and lids. At night: Chalk letters and lids.
- The iris is always Marigold, with one small Chalk highlight.
- The ring around the iris is the background showing through. Never fill it.
- Never on Marigold, never on a pattern, never stretched, tilted, outlined or recoloured.
- Leave one iris of empty space on every side.
- Smallest sizes: wordmark 120px wide, eye 48px. Below that, drop the highlight.
- The primary logo is a column: the point, the closed eye, the opening, the open
  eye, then the event lockup. Use it only where there is real room.
- Icons: the eye alone on Midnight, centred, 72% of the width.

The downloaded logo pack is older than v0.5 (Indigo grounds, a blue iris on
Midnight), so use the files here instead of the pack's.

## Patterns and pictures

- Patterns are built from the eye: the point, the line, the lens. They use
  Midnight, Marigold and Chalk, with Madder only as a small detail.
- Never put text or the logo on a pattern. Give them a solid block beside it.
- One pattern per screen. The landing page has none: it uses the primary
  logo column. The privacy pages have the jaali in the footer (`public/brand.js`).
- Never mushrooms, leaves, pills, powders, "trippy" visuals or people who look intoxicated.

## Page parts

- Menu bar: logo left, actions right, a Marigold underline on the current page.
- Buttons and tags are pills; cards and pattern tiles have rounded corners.
- A disclaimer in the footer of every page (`content.json` → `footer.disclaimer`).
  Its wording is fixed: change it only with Legal's approval.
- Errors: a Madder bar beside the message, with the words in the normal text colour.

Everything must also pass the phone checks in `AGENTS.md`.
