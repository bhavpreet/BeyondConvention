// Resend: the email provider. Everything that talks to Resend is in this file,
// so moving to another provider later means rewriting only this file.
//
// Config (wrangler.jsonc vars / secrets):
//   RESEND_API_KEY            secret: API key with full access (contacts + sending)
//   RESEND_WEBHOOK_SECRET     secret: signing secret of the Resend webhook (whsec_...)
//   RESEND_WELCOME_TEMPLATE   var: id or alias of the published welcome template
//   MAIL_FROM                 var: e.g. "Beyond Convention <no-reply@thebeyondconvention.com>"

export function mailConfigured(env) {
  return Boolean(env.RESEND_API_KEY && env.MAIL_FROM);
}

export class ResendError extends Error {
  constructor(status, body) {
    super(`Resend answered ${status}: ${String(body).slice(0, 300)}`);
    this.status = status;
    // Free plan: 100 emails a day / 3,000 a month. Resend refuses (429) and
    // does not queue, so callers retry on a later cron run.
    this.quota = status === 429;
  }
}

async function call(env, method, path, body, headers = {}) {
  const api = env.RESEND_API || "https://api.resend.com";
  const res = await fetch(`${api}${path}`, {
    method,
    headers: {
      authorization: `Bearer ${env.RESEND_API_KEY}`,
      "content-type": "application/json",
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) {
    const err = new ResendError(res.status, text);
    err.text = text;
    throw err;
  }
  try {
    return text ? JSON.parse(text) : {};
  } catch {
    return {};
  }
}

const contactPath = (email) => `/contacts/${encodeURIComponent(email)}`;

// Add (or re-subscribe) a contact. Contacts are global in Resend; Broadcasts
// skip anyone marked unsubscribed.
export async function addContact(env, email) {
  try {
    await call(env, "POST", "/contacts", { email, unsubscribed: false });
  } catch (err) {
    // Already a contact: make sure they are subscribed again.
    if (err.status === 409 || (err.status === 422 && /exist/i.test(err.text || ""))) {
      await call(env, "PATCH", contactPath(email), { unsubscribed: false });
      return;
    }
    throw err;
  }
}

// Delete a contact. Not being a contact (404) counts as done.
export async function removeContact(env, email) {
  try {
    await call(env, "DELETE", contactPath(email));
  } catch (err) {
    if (err.status === 404) return;
    throw err;
  }
}

// The welcome email, from the template the team edits in Resend. It gets the
// person's own unsubscribe link (UNSUBSCRIBE_URL in the template) and the
// one-click unsubscribe headers mail apps use.
export async function sendWelcome(env, email, unsubscribeUrl, oneClickUrl) {
  if (!env.RESEND_WELCOME_TEMPLATE) return false;
  await call(
    env,
    "POST",
    "/emails",
    {
      from: env.MAIL_FROM,
      to: [email],
      template: {
        id: env.RESEND_WELCOME_TEMPLATE,
        variables: { UNSUBSCRIBE_URL: unsubscribeUrl },
      },
      headers: {
        "List-Unsubscribe": `<${oneClickUrl}>`,
        "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
      },
    },
    // Resend drops a repeat of the same key, so a retry never sends twice.
    { "idempotency-key": `welcome/${email}` }
  );
  return true;
}

// A plain email written by the site (delete links, alerts to the team).
export async function sendPlain(env, { to, subject, text }) {
  const html = text
    .split(/\n\s*\n/)
    .map((p) => `<p>${escapeHtml(p).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1">$1</a>').replace(/\n/g, "<br>")}</p>`)
    .join("\n");
  await call(env, "POST", "/emails", { from: env.MAIL_FROM, to: [to], subject, text, html });
}

const escapeHtml = (s) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// --- Webhooks ---------------------------------------------------------------
// Resend signs webhooks the Svix way: HMAC-SHA256 over "id.timestamp.body"
// with the base64 secret after "whsec_", sent as "v1,<base64>" (space-separated
// if several). Returns the parsed event, or null if the signature is wrong.
export async function verifyWebhook(request, env) {
  if (!env.RESEND_WEBHOOK_SECRET) return null;
  const id = request.headers.get("svix-id");
  const ts = request.headers.get("svix-timestamp");
  const sigs = request.headers.get("svix-signature");
  if (!id || !ts || !sigs) return null;
  if (Math.abs(Date.now() / 1000 - Number(ts)) > 300) return null; // 5-minute window
  const body = await request.text();
  const secret = Uint8Array.from(atob(env.RESEND_WEBHOOK_SECRET.replace(/^whsec_/, "")), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey("raw", secret, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${id}.${ts}.${body}`)));
  const expected = btoa(String.fromCharCode(...mac));
  const ok = sigs.split(" ").some((s) => {
    const [version, value] = s.split(",");
    return version === "v1" && value && value.length === expected.length &&
      crypto.subtle.timingSafeEqual(new TextEncoder().encode(value), new TextEncoder().encode(expected));
  });
  if (!ok) return null;
  try {
    return JSON.parse(body);
  } catch {
    return null;
  }
}
