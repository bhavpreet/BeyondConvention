#!/usr/bin/env node
// Create (or top up) the Notion table that holds the site's text.
//
//   First time — creates a "Website text" table inside a Notion page you
//   have shared with your integration, filled with every text in content.json:
//     NOTION_TOKEN=secret_xxx node scripts/notion-setup.mjs <page link or id>
//
//   Existing table (yours, or after new keys are added) — sets up its columns
//   if needed and adds rows for keys that content.json has but the table doesn't
//   (e.g. after the full site comes back). Existing rows are never touched:
//     NOTION_TOKEN=secret_xxx node scripts/notion-setup.mjs --database <table link or id>
//
// New rows start with Published ticked, because their text is identical to
// what the site already shows.

import { readFile } from "node:fs/promises";

const API = "https://api.notion.com/v1";
const VERSION = "2022-06-28";
const token = process.env.NOTION_TOKEN;

const args = process.argv.slice(2);
const dbFlag = args.indexOf("--database");
const target = dbFlag >= 0 ? args[dbFlag + 1] : args[0];
if (!token || !target) {
  console.error(
    "Usage:\n" +
      "  NOTION_TOKEN=... node scripts/notion-setup.mjs <page link or id>\n" +
      "  NOTION_TOKEN=... node scripts/notion-setup.mjs --database <table link or id>"
  );
  process.exit(1);
}

// Pull the 32-hex-digit id out of a Notion link or a bare id.
function notionId(s) {
  const m = s.replace(/-/g, "").match(/([0-9a-f]{32})(?:[?#].*)?$/i) || s.replace(/-/g, "").match(/([0-9a-f]{32})/i);
  if (!m) throw new Error(`Can't find a Notion id in: ${s}`);
  return m[1];
}

async function notion(method, path, body) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: {
      authorization: `Bearer ${token}`,
      "notion-version": VERSION,
      "content-type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(`Notion ${method} ${path} -> ${res.status}: ${data.message || JSON.stringify(data)}`);
  }
  return data;
}

// Notion caps one text run at 2000 characters.
const richText = (s) =>
  (s.match(/[\s\S]{1,2000}/g) || [""]).map((content) => ({ type: "text", text: { content } }));

// Flatten content.json into [key, text, note] rows.
function flatten(obj, prefix = "", out = []) {
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (Array.isArray(v) && v.every((x) => typeof x === "string")) {
      out.push([key, v.join("\n\n"), "Separate paragraphs with a blank line."]);
    } else if (v && typeof v === "object") {
      flatten(v, key, out);
    } else if (typeof v === "string") {
      out.push([key, v, ""]);
    }
  }
  return out;
}

const content = JSON.parse(await readFile(new URL("../public/content.json", import.meta.url), "utf8"));
const rows = flatten(content);

let databaseId;
const existing = new Set();

if (dbFlag >= 0) {
  databaseId = notionId(target);

  // A table made by hand: name its title column "Key" and add any missing
  // columns. (Needs the integration's "Update content" capability.)
  const db = await notion("GET", `/databases/${databaseId}`);
  const props = db.properties || {};
  const titleName = Object.keys(props).find((n) => props[n].type === "title");
  const want = { Text: "rich_text", Published: "checkbox", Notes: "rich_text" };
  const patch = {};
  if (titleName && titleName !== "Key") patch[titleName] = { name: "Key" };
  for (const [name, type] of Object.entries(want)) {
    if (!props[name]) patch[name] = { [type]: {} };
    else if (props[name].type !== type) {
      throw new Error(`Column "${name}" should be of type ${type}, but is ${props[name].type}. Rename or delete it and run again.`);
    }
  }
  if (Object.keys(patch).length) {
    await notion("PATCH", `/databases/${databaseId}`, { properties: patch });
    console.log(`Set up columns: ${Object.keys(patch).map((n) => (n === titleName ? `${n} → Key` : n)).join(", ")}`);
  }

  let cursor;
  do {
    const page = await notion("POST", `/databases/${databaseId}/query`, {
      page_size: 100,
      ...(cursor ? { start_cursor: cursor } : {}),
    });
    for (const r of page.results) {
      const key = (r.properties.Key?.title || []).map((t) => t.plain_text).join("").trim();
      if (key) existing.add(key);
    }
    cursor = page.has_more ? page.next_cursor : undefined;
  } while (cursor);
} else {
  const db = await notion("POST", "/databases", {
    parent: { type: "page_id", page_id: notionId(target) },
    title: richText("Website text"),
    is_inline: true,
    properties: {
      Key: { title: {} },
      Text: { rich_text: {} },
      Published: { checkbox: {} },
      Notes: { rich_text: {} },
    },
  });
  databaseId = db.id.replace(/-/g, "");
  console.log(`Created table "Website text": ${db.url}`);
}

let added = 0;
for (const [key, text, note] of rows) {
  if (existing.has(key)) continue;
  await notion("POST", "/pages", {
    parent: { database_id: databaseId },
    properties: {
      Key: { title: richText(key) },
      Text: { rich_text: richText(text) },
      Published: { checkbox: true },
      Notes: { rich_text: note ? richText(note) : [] },
    },
  });
  added++;
  console.log(`  + ${key}`);
}

console.log(`\nAdded ${added} row(s); ${existing.size} already there.`);
console.log(`Database id (put this in wrangler.jsonc → vars.NOTION_DATABASE_ID):\n  ${databaseId}`);
