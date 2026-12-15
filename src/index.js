// Beyond Convention 2027 — Cloudflare Worker
//
// Responsibilities:
//   1. Serve the static site from ./public (via the ASSETS binding).
//   2. Handle POST /api/waitlist -> store a lead in the WAITLIST KV namespace.
//
// The site itself is a plain static site (HTML/CSS/JS + content.json), so this
// Worker only adds the one dynamic endpoint. Everything else is served straight
// from static assets.

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/waitlist" && request.method === "POST") {
      return handleWaitlist(request, env);
    }

    // Fall through to static assets for every other request.
    return env.ASSETS.fetch(request);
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

  const name = String(data.name || "").trim().slice(0, 120);
  const tier = String(data.tier || "").trim().slice(0, 60);
  const key = `wl:${email}`;

  await env.WAITLIST.put(
    key,
    JSON.stringify({
      email,
      name,
      tier,
      at: new Date().toISOString(),
    })
  );

  return json({ ok: true });
}
