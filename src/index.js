// Beyond Convention 2027 — Cloudflare Worker
//
// Responsibilities:
//   1. Serve the static site from ./public (via the ASSETS binding).
//   2. The mailing list (src/list.js): sign-up with consent, welcome email via
//      Resend (src/mail.js), unsubscribe and "delete my data".
//   3. Serve /content.json with the published text from Notion applied, and
//      sync that text on a cron trigger or via GET /api/cms/refresh (src/cms.js).
//
// The site itself is a plain static site (HTML/CSS/JS + content.json); this
// Worker only adds the endpoints below. Everything else is served straight
// from static assets.

import { cmsConfigured, handleRefresh, serveContent, syncFromNotion } from "./cms.js";
import { handleDeleteRequest, handleForget, handleSignup, handleWebhook, listCron } from "./list.js";

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (request.method === "POST") {
      switch (url.pathname) {
        case "/api/waitlist": return handleSignup(request, env, ctx);
        case "/api/forget": return handleForget(request, env);
        case "/api/delete-request": return handleDeleteRequest(request, env);
        case "/api/resend/webhook": return handleWebhook(request, env);
      }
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

  // Cron trigger (see wrangler.jsonc): pull the latest published text from
  // Notion, and retry sign-ups that haven't reached Resend yet.
  async scheduled(event, env, ctx) {
    if (cmsConfigured(env)) ctx.waitUntil(syncFromNotion(env));
    ctx.waitUntil(listCron(env));
  },
};
