// Beyond Convention 2027 — site renderer.
// Reads content.json (+ optional theme.json) and renders the landing page.

(function () {
  "use strict";

  const esc = (s) =>
    String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");

  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));
  const text = (sel, value) => { const el = $(sel); if (el) el.textContent = value == null ? "" : value; };

  async function loadJSON(path) {
    // No cache option: the server already says to revalidate every time, and a
    // plain fetch can reuse the <link rel="preload"> download from index.html.
    const res = await fetch(path);
    if (!res.ok) throw new Error(`Failed to load ${path}`);
    return res.json();
  }

  // theme.json: flat keys override light tokens; an optional "night" object
  // overrides night tokens. Injected as a stylesheet so the night theme still
  // wins over light overrides.
  function applyTheme(theme) {
    const decls = (obj) =>
      Object.entries(obj)
        .filter(([k, v]) => typeof v === "string" && !k.startsWith("_"))
        .map(([k, v]) => `--${k}: ${v};`)
        .join(" ");
    const style = document.createElement("style");
    style.textContent =
      `:root { ${decls(theme)} }` +
      (theme.night && typeof theme.night === "object" ? ` :root[data-theme="night"] { ${decls(theme.night)} }` : "");
    document.head.appendChild(style);
  }

  /* ---------- Renderers ---------- */

  function renderPage(c) {
    document.title = `${c.brand.full} — ${c.hero.titleLine1} ${c.hero.titleLine2}`;
    text("#nav-logo", c.brand.short);
    text("#nav-logo-suffix", c.brand.suffix);

    text("#hero-kicker", c.hero.kicker);
    text("#hero-line1", c.hero.titleLine1);
    text("#hero-line2", c.hero.titleLine2);
    // subtitle: a string, or a list of strings for several paragraphs.
    $("#hero-sub").innerHTML = [].concat(c.hero.subtitle).map((t) => `<p>${esc(t)}</p>`).join("");
    $("#hero-art").setAttribute("aria-label", c.hero.artLabel);

    const s = c.signup;
    text("#signup-title", s.title);
    text("#signup-label", s.label);
    $("#signup-email").placeholder = s.placeholder;
    text("#signup-cta", s.cta);
    text("#signup-adult-text", s.adult);
    text("#signup-consent-text", s.consent);
    text("#signup-privacy", s.privacyLink);
    text("#signup-done", s.success);

    // Footer: the brand disclaimer, word for word, on every page.
    text("[data-footer-disclaimer]", c.footer.disclaimer);
    text("[data-footer-privacy]", c.footer.privacy);
    text("[data-footer-delete]", c.footer.delete);
  }

  /* ---------- Interactions ---------- */

  function initTheme() {
    const root = document.documentElement;
    const sync = () => {
      const night = root.dataset.theme === "night";
      $$("[data-theme-toggle]").forEach((b) => b.setAttribute("aria-label", night ? "Switch to day mode" : "Switch to night mode"));
      $$("[data-theme-word]").forEach((w) => (w.textContent = night ? "Day" : "Night"));
    };
    document.addEventListener("click", (e) => {
      if (!e.target.closest("[data-theme-toggle]")) return;
      root.dataset.theme = root.dataset.theme === "night" ? "light" : "night";
      try { localStorage.setItem("psycon-theme", root.dataset.theme); } catch {}
      sync();
    });
    sync();
  }

  function initSignup(c) {
    const form = $("#signup");
    const msg = $("#form-msg");
    const btn = $("#signup-cta");
    const email = $("#signup-email");
    const adult = $("#signup-adult");
    const consent = $("#signup-consent");
    const bot = window.BCTurnstile ? window.BCTurnstile.mount($("#signup-turnstile"), "signup") : null;
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      msg.textContent = "";
      if (!email.value.trim() || !email.checkValidity()) {
        msg.textContent = c.signup.invalid;
        email.focus();
        return;
      }
      if (!adult.checked) {
        msg.textContent = c.signup.adultRequired;
        adult.focus();
        return;
      }
      if (!consent.checked) {
        msg.textContent = c.signup.consentRequired;
        consent.focus();
        return;
      }
      btn.disabled = true;
      try {
        const res = await fetch("/api/waitlist", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ email: email.value, adult: adult.checked, consent: consent.checked, turnstile: bot ? bot.token() : "" }),
        });
        const body = await res.json().catch(() => ({}));
        if (res.ok && body.ok) {
          $("#signup-fields").hidden = true;
          $("#signup-done").hidden = false;
        } else {
          msg.textContent = body.error || c.signup.error;
        }
      } catch {
        msg.textContent = c.signup.error;
      } finally {
        btn.disabled = false;
        if (bot) bot.reset(); // a token works once
      }
    });
  }

  /* ---------- Boot ---------- */

  async function boot() {
    try {
      // theme.json is optional: a missing one means CSS defaults.
      const [content, theme] = await Promise.all([
        loadJSON("/content.json"),
        loadJSON("/theme.json").catch(() => null),
      ]);
      if (theme) applyTheme(theme);

      renderPage(content);
      initTheme();
      initSignup(content);
    } catch (err) {
      console.error("Beyond Convention site failed to load:", err);
    }
    // Lift the loader (index.html) once the page has painted: two frames, built then drawn.
    requestAnimationFrame(() => requestAnimationFrame(() => document.documentElement.classList.add("is-ready")));
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
