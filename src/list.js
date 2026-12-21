// The mailing list: sign-up with consent, welcome email, unsubscribe, and
// "delete my data" (DPDP). Unsubscribing also deletes: we keep no data about
// people who are not on the list.
//
// Our own record of each subscriber lives in the WAITLIST KV namespace:
//   wl:<email>  ->  { email, at, consent: { text, at } }
//   metadata       { s: 1 }        a subscriber who ticked the consent box
//                  { s: 1, p: n }  Resend not done yet (n = failed tries so far)
// Entries from before the consent box have no metadata and are left alone.
// KV list() returns metadata, so the cron finds pending sign-ups and counts
// subscribers without reading every entry.
//
// Links in emails carry a signed token (LINK_SECRET), so only the owner of an
// inbox can unsubscribe or delete that address.

import { getContent } from "./cms.js";
import { addContact, mailConfigured, removeContact, sendPlain, sendWelcome, verifyWebhook } from "./mail.js";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_TRIES = 6; // failed Resend attempts (not counting the daily quota) before giving up
const DELETE_LINK_HOURS = 24;

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });

const site = (env) => (env.SITE_URL || "https://thebeyondconvention.com").replace(/\/$/, "");
const fill = (s, vars) => String(s || "").replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));

async function readBody(request) {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

// --- Signed links ------------------------------------------------------------

const b64u = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64u = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

async function hmac(env, data) {
  if (!env.LINK_SECRET) throw new Error("LINK_SECRET is not set");
  const key = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(env.LINK_SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]
  );
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(data)));
}

// expires: unix seconds, or 0 for a link that never expires (unsubscribe).
async function makeToken(env, email, expires = 0) {
  const payload = `${b64u(new TextEncoder().encode(email))}.${expires}`;
  return `${payload}.${b64u(await hmac(env, payload))}`;
}

async function readToken(env, token) {
  const parts = String(token || "").split(".");
  if (parts.length !== 3) return null;
  const [e, expires, sig] = parts;
  try {
    const expected = await hmac(env, `${e}.${expires}`);
    const given = unb64u(sig);
    if (given.length !== expected.length || !crypto.subtle.timingSafeEqual(given, expected)) return null;
    if (Number(expires) && Number(expires) < Date.now() / 1000) return null;
    return new TextDecoder().decode(unb64u(e));
  } catch {
    return null;
  }
}

const unsubscribeUrl = async (env, email) => `${site(env)}/privacy/delete?t=${await makeToken(env, email)}`;
const oneClickUrl = async (env, email) => `${site(env)}/api/forget?t=${await makeToken(env, email)}`;

// --- Bot check (Cloudflare Turnstile) -----------------------------------------
// The browser sends the widget's one-time token; we check it with Cloudflare.
// Without TURNSTILE_SECRET_KEY the check is skipped (e.g. before setup).
async function humanCheck(request, env, token, action) {
  if (!env.TURNSTILE_SECRET_KEY) return true;
  if (!token || typeof token !== "string" || token.length > 2048) return false;
  const form = new FormData();
  form.append("secret", env.TURNSTILE_SECRET_KEY);
  form.append("response", token);
  const ip = request.headers.get("cf-connecting-ip");
  if (ip) form.append("remoteip", ip);
  try {
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body: form });
    const out = await res.json();
    // The action ties a token to the form it was made for.
    return out.success === true && (!out.action || out.action === action);
  } catch (err) {
    console.error("turnstile: siteverify failed:", err);
    return false;
  }
}

// --- Sign-up -----------------------------------------------------------------

// POST /api/waitlist  { email, adult: true, consent: true, turnstile }
export async function handleSignup(request, env, ctx) {
  const data = await readBody(request);
  if (!data) return json({ ok: false, error: "Invalid request body." }, 400);

  const email = String(data.email || "").trim().toLowerCase();
  if (!EMAIL_RE.test(email) || email.length > 254) {
    return json({ ok: false, error: "Please enter a valid email address." }, 400);
  }
  const content = await getContent(env);
  if (data.adult !== true) {
    return json({ ok: false, error: content.signup.adultRequired }, 400);
  }
  if (data.consent !== true) {
    return json({ ok: false, error: content.signup.consentRequired }, 400);
  }
  if (!(await humanCheck(request, env, data.turnstile, "signup"))) {
    return json({ ok: false, error: content.signup.botCheck }, 403);
  }

  const key = `wl:${email}`;
  const existing = await env.WAITLIST.getWithMetadata(key, "json");
  // Already subscribed and set up in Resend: nothing to do (and no second welcome).
  if (existing.value?.consent && existing.metadata?.s && !existing.metadata.p) {
    return json({ ok: true });
  }

  const now = new Date().toISOString();
  const record = {
    email,
    at: existing.value?.at || now,
    // The exact wording they agreed to, and when: our proof of consent.
    consent: {
      text: `${content.signup.adult} ${content.signup.consent} (${content.signup.privacyLink}: ${site(env)}/privacy)`,
      at: now,
    },
  };
  await env.WAITLIST.put(key, JSON.stringify(record), { metadata: { s: 1, p: 0 } });

  // Resend runs after the reply; if it fails, the cron tries again.
  ctx.waitUntil(finishSignup(env, record, 0).catch((err) => console.error("signup: Resend step failed:", err)));
  return json({ ok: true });
}

// Add to Resend + welcome email, then clear the pending flag.
async function finishSignup(env, record, tries) {
  if (!mailConfigured(env)) return; // picked up by the cron once Resend is set up
  const key = `wl:${record.email}`;
  try {
    await addContact(env, record.email);
    await sendWelcome(env, record.email, await unsubscribeUrl(env, record.email), await oneClickUrl(env, record.email));
  } catch (err) {
    const next = err.quota ? tries : tries + 1;
    if (next !== tries) await env.WAITLIST.put(key, JSON.stringify(record), { metadata: { s: 1, p: next } });
    throw err;
  }
  await env.WAITLIST.put(key, JSON.stringify(record), { metadata: { s: 1 } });
}

// --- Unsubscribe / delete ----------------------------------------------------

// Remove someone everywhere. Resend first: if that fails we keep our record,
// so the person can try again and nothing is left half-deleted.
async function forget(env, email) {
  if (mailConfigured(env)) await removeContact(env, email);
  await env.WAITLIST.delete(`wl:${email}`);
}

// POST /api/forget  { t }            from the unsubscribe / delete page
// POST /api/forget?t=...             one-click unsubscribe from a mail app
export async function handleForget(request, env) {
  const url = new URL(request.url);
  let token = url.searchParams.get("t");
  if (!token) token = (await readBody(request))?.t;
  const email = await readToken(env, token);
  if (!email) return json({ ok: false, error: "invalid-link" }, 400);
  try {
    await forget(env, email);
  } catch (err) {
    console.error("forget failed:", err);
    return json({ ok: false, error: "failed" }, 502);
  }
  return json({ ok: true });
}

// POST /api/delete-request  { email, turnstile }
// Emails a 24-hour link that deletes the address. Answers the same whether or
// not the address is on the list, so nobody can test who signed up.
export async function handleDeleteRequest(request, env) {
  const data = await readBody(request);
  const email = String(data?.email || "").trim().toLowerCase();
  if (!EMAIL_RE.test(email) || email.length > 254) {
    return json({ ok: false, error: "Please enter a valid email address." }, 400);
  }
  if (!(await humanCheck(request, env, data.turnstile, "delete"))) {
    return json({ ok: false, error: (await getContent(env)).signup.botCheck }, 403);
  }
  const known = await env.WAITLIST.get(`wl:${email}`);
  // At most one link per address every 10 minutes, so this can't flood an inbox.
  const throttle = `dr:${email}`;
  if (known && mailConfigured(env) && !(await env.WAITLIST.get(throttle))) {
    await env.WAITLIST.put(throttle, "1", { expirationTtl: 600 });
    const content = await getContent(env);
    const expires = Math.floor(Date.now() / 1000) + DELETE_LINK_HOURS * 3600;
    const link = `${site(env)}/privacy/delete?t=${await makeToken(env, email, expires)}`;
    try {
      await sendPlain(env, {
        to: email,
        subject: content.emails.deleteSubject,
        text: fill(content.emails.deleteBody, { link, hours: DELETE_LINK_HOURS }),
      });
    } catch (err) {
      console.error("delete-request: email failed:", err);
      return json({ ok: false, error: "failed" }, 502);
    }
  }
  return json({ ok: true });
}

// POST /api/resend/webhook
// Someone unsubscribed on Resend's own page (from a newsletter): delete them.
// A contact deleted in the Resend dashboard is deleted here too.
export async function handleWebhook(request, env) {
  const event = await verifyWebhook(request, env);
  if (!event) return json({ ok: false }, 401);
  const email = String(event.data?.email || "").trim().toLowerCase();
  if (!email) return json({ ok: true });
  try {
    if (event.type === "contact.updated" && event.data.unsubscribed === true) {
      await forget(env, email);
    } else if (event.type === "contact.deleted") {
      await env.WAITLIST.delete(`wl:${email}`);
    }
  } catch (err) {
    console.error("webhook failed:", err);
    return json({ ok: false }, 500); // Resend retries
  }
  return json({ ok: true });
}

// --- Cron ------------------------------------------------------------------

// Every 10 minutes: retry pending sign-ups, and tell the team once the list
// nears the free plan's 1,000 contacts.
export async function listCron(env) {
  let cursor;
  let subscribers = 0;
  const pending = [];
  do {
    const page = await env.WAITLIST.list({ prefix: "wl:", cursor });
    for (const k of page.keys) {
      if (!k.metadata?.s) continue;
      subscribers++;
      if (typeof k.metadata.p === "number" && k.metadata.p < MAX_TRIES) pending.push(k);
    }
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);

  if (mailConfigured(env)) {
    // A few per run keeps well inside the Worker's limits.
    for (const k of pending.slice(0, 10)) {
      const record = await env.WAITLIST.get(k.name, "json");
      if (!record) continue;
      try {
        await finishSignup(env, record, k.metadata.p);
      } catch (err) {
        console.error(`cron: retry failed for a pending sign-up:`, err.message);
        if (err.quota) break; // daily quota used up: try again tomorrow
      }
    }
    await maybeAlert(env, subscribers);
  }
  return { subscribers, pending: pending.length };
}

async function maybeAlert(env, subscribers) {
  const at = Number(env.ALERT_AT || 900);
  if (!env.ALERT_EMAIL || subscribers < at) return;
  const flag = `alert:${at}`;
  if (await env.WAITLIST.get(flag)) return;
  const content = await getContent(env);
  await sendPlain(env, {
    to: env.ALERT_EMAIL,
    subject: fill(content.emails.alertSubject, { count: subscribers }),
    text: fill(content.emails.alertBody, { count: subscribers }),
  });
  await env.WAITLIST.put(flag, new Date().toISOString());
}
