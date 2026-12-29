// Notion as the CMS for the site's text.
//
// Editors change text in a Notion table with these columns:
//   Key        (title)     dotted path into content.json, e.g. "hero.kicker"
//   Text       (text)      the copy itself
//   Published  (checkbox)  only ticked rows go live
//   Notes      (text)      free notes for editors; ignored by the site
//
// A cron trigger (and a secret refresh link) reads the published rows and
// stores them in KV as a map of { key: text }. GET /content.json then serves
// the bundled public/content.json with those overrides applied. So:
//   - a row that is unticked, deleted or empty falls back to the repo's text;
//   - if Notion is down or misconfigured, the last good copy keeps serving;
//   - with no Notion configured (NOTION_DATABASE_ID empty, as now), the site
//     serves content.json as is and ignores any text left in KV.

const KV_KEY = "cms:overrides";
const NOTION_VERSION = "2022-06-28";

export function cmsConfigured(env) {
  return Boolean(env.NOTION_TOKEN && env.NOTION_DATABASE_ID);
}

// --- Reading Notion --------------------------------------------------------

const plain = (richText = []) => richText.map((t) => t.plain_text || "").join("");

async function notionPublishedRows(env) {
  const api = env.NOTION_API || "https://api.notion.com/v1";
  const id = env.NOTION_DATABASE_ID.replace(/-/g, "");
  const rows = [];
  let cursor;
  do {
    const res = await fetch(`${api}/databases/${id}/query`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${env.NOTION_TOKEN}`,
        "notion-version": NOTION_VERSION,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        filter: { property: "Published", checkbox: { equals: true } },
        page_size: 100,
        ...(cursor ? { start_cursor: cursor } : {}),
      }),
    });
    if (!res.ok) {
      throw new Error(`Notion answered ${res.status}: ${(await res.text()).slice(0, 300)}`);
    }
    const page = await res.json();
    for (const r of page.results || []) {
      const p = r.properties || {};
      const key = plain(p.Key?.title).trim();
      const text = plain(p.Text?.rich_text);
      if (key && text.trim()) rows.push({ key, text });
    }
    cursor = page.has_more ? page.next_cursor : undefined;
  } while (cursor);
  return rows;
}

// Fetch Notion and store the overrides. Throws (and stores nothing) on failure,
// so a bad sync never replaces the last good copy. Writes only when the text
// changed: KV's free plan allows 1,000 writes a day, shared with sign-ups.
export async function syncFromNotion(env) {
  const rows = await notionPublishedRows(env);
  const overrides = {};
  for (const { key, text } of [...rows].sort((a, b) => a.key.localeCompare(b.key))) {
    overrides[key] = text;
  }
  const stored = await env.WAITLIST.get(KV_KEY, "json").catch(() => null);
  const changed = !stored || JSON.stringify(stored.overrides) !== JSON.stringify(overrides);
  if (changed) {
    await env.WAITLIST.put(
      KV_KEY,
      JSON.stringify({ at: new Date().toISOString(), overrides })
    );
  }
  return { rows: rows.length, changed, keys: Object.keys(overrides) };
}

// --- Applying overrides ----------------------------------------------------

// Set `text` at a dotted path. Where the repo's value is a list (e.g. the hero
// subtitle paragraphs), the text is split into items on blank lines.
export function applyOverrides(content, overrides) {
  const out = structuredClone(content);
  for (const [key, text] of Object.entries(overrides || {})) {
    const parts = key.split(".").map((s) => s.trim()).filter(Boolean);
    if (!parts.length || parts.some((s) => s === "__proto__" || s === "constructor" || s === "prototype")) continue;
    let node = out;
    for (const part of parts.slice(0, -1)) {
      if (node[part] === null || typeof node[part] !== "object") node[part] = {};
      node = node[part];
    }
    const last = parts[parts.length - 1];
    if (Array.isArray(node) && /^\d+$/.test(last)) {
      node[Number(last)] = text.trim();
    } else if (Array.isArray(node[last])) {
      node[last] = text.split(/\n\s*\n/).map((s) => s.trim()).filter(Boolean);
    } else {
      node[last] = text.trim();
    }
  }
  return out;
}

// GET /content.json: the bundled file plus the latest published Notion text.
// If KV can't be read (e.g. the free plan's daily read limit), or anything
// else goes wrong, serve the repo's content.json rather than an error.
export async function serveContent(request, env) {
  if (!cmsConfigured(env)) return env.ASSETS.fetch(request);
  let stored = null;
  try {
    stored = await env.WAITLIST.get(KV_KEY, "json");
  } catch (err) {
    console.error("cms: KV read failed, serving repo text:", err);
  }
  if (!stored || !stored.overrides || !Object.keys(stored.overrides).length) {
    return env.ASSETS.fetch(request);
  }
  const base = await env.ASSETS.fetch(new URL("/content.json", request.url));
  if (!base.ok) return base;
  let content;
  try {
    content = applyOverrides(await base.clone().json(), stored.overrides);
  } catch (err) {
    console.error("cms: applying Notion text failed, serving repo text:", err);
    return base;
  }
  return new Response(JSON.stringify(content), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      // Short cache so Notion edits show up within a minute of a sync.
      "cache-control": "public, max-age=60",
      "x-content-updated-at": stored.at || "",
    },
  });
}

// The site's text as the page sees it (repo content.json + Notion overrides),
// for emails the Worker writes. Falls back to the repo text on any KV error.
export async function getContent(env) {
  const base = await env.ASSETS.fetch(new Request("https://assets.local/content.json"));
  const content = await base.json();
  if (!cmsConfigured(env)) return content;
  try {
    const stored = await env.WAITLIST.get(KV_KEY, "json");
    if (stored && stored.overrides) return applyOverrides(content, stored.overrides);
  } catch (err) {
    console.error("cms: KV read failed, using repo text:", err);
  }
  return content;
}

// GET /api/cms/refresh?key=<CMS_REFRESH_KEY>: sync now instead of waiting
// for the next cron run.
export async function handleRefresh(request, env) {
  const json = (body, status = 200) =>
    new Response(JSON.stringify(body, null, 2), {
      status,
      headers: { "content-type": "application/json", "cache-control": "no-store" },
    });

  const given = new URL(request.url).searchParams.get("key") || "";
  if (!env.CMS_REFRESH_KEY || !(await sameSecret(given, env.CMS_REFRESH_KEY))) {
    return json({ ok: false, error: "Not found." }, 404);
  }
  if (!cmsConfigured(env)) {
    return json({ ok: false, error: "Notion is not configured (NOTION_TOKEN / NOTION_DATABASE_ID)." }, 500);
  }
  try {
    const result = await syncFromNotion(env);
    return json({ ok: true, ...result });
  } catch (err) {
    return json({ ok: false, error: String(err.message || err) }, 502);
  }
}

// Compare secrets without leaking their length or contents through timing.
async function sameSecret(a, b) {
  const enc = new TextEncoder();
  const [ha, hb] = await Promise.all(
    [a, b].map((s) => crypto.subtle.digest("SHA-256", enc.encode(s)))
  );
  return crypto.subtle.timingSafeEqual(ha, hb);
}
