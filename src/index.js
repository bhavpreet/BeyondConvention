// Beyond Convention 2027 — Cloudflare Worker
//
// Responsibilities:
//   1. Serve the static site from ./public (via the ASSETS binding).
//   2. Handle POST /api/waitlist -> store an email in the WAITLIST KV namespace.
//   3. Serve /content.json with the published text from Notion applied, and
//      sync that text on a cron trigger or via GET /api/cms/refresh (src/cms.js).
//
// The site itself is a plain static site (a single landing page: HTML/CSS/JS + content.json), so this
// Worker only adds the one dynamic endpoint. Everything else is served straight
// from static assets.

import { cmsConfigured, handleRefresh, serveContent, syncFromNotion } from "./cms.js";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/waitlist" && request.method === "POST") {
      return handleWaitlist(request, env);
    }

    if (url.pathname === "/content.json" && request.method === "GET") {
      return serveContent(request, env);
    }

    if (url.pathname === "/api/cms/refresh") {
      return handleRefresh(request, env);
    }

    // Fall through to static assets for every other request.
    return env.ASSETS.fetch(request);
  },

  // Cron trigger (see wrangler.jsonc): pull the latest published text from Notion.
  async scheduled(event, env, ctx) {
    if (!cmsConfigured(env)) return;
    ctx.waitUntil(syncFromNotion(env));
  },
};

async function handleWaitlist(request, env) {
  const json = (body, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: {
        "content-type": "application/json",
        "cache-control": "no-store",
      },
    });

  let data;
  try {
    data = await request.json();
  } catch {
    return json({ ok: false, error: "Invalid request body." }, 400);
  }

  const email = String(data.email || "").trim().toLowerCase();
  if (!EMAIL_RE.test(email)) {
    return json({ ok: false, error: "Please enter a valid email address." }, 400);
  }

  // One entry per email: signing up again just refreshes the timestamp.
  await env.WAITLIST.put(`wl:${email}`, JSON.stringify({ email, at: new Date().toISOString() }));

  return json({ ok: true });
}
