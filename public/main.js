// Beyond Convention 2027 — site renderer.
// Reads content.json (+ optional theme.json) and renders the landing page.
// The WebGL background and mushroom forest live in scene.js.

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

  const scene = window.PsyconScene;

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
    ["#nav-logo", "#footer-logo"].forEach((s) => text(s, c.brand.short));
    ["#nav-logo-suffix", "#footer-logo-suffix"].forEach((s) => text(s, c.brand.suffix));

    text("#hero-kicker", c.hero.kicker);
    text("#hero-line1", c.hero.titleLine1);
    text("#hero-line2", c.hero.titleLine2);
    text("#hero-sub", c.hero.subtitle);
    $("#hero-canvas").setAttribute("aria-label", c.hero.artLabel);

    const s = c.signup;
    text("#signup-title", s.title);
    text("#signup-label", s.label);
    $("#signup-email").placeholder = s.placeholder;
    text("#signup-cta", s.cta);
    text("#signup-note", s.note);
    text("#signup-done", s.success);

    // Every topic and every star is its own flex item, so one gap spaces them all
    // evenly, including where the loop joins up.
    const run = c.marquee.map((m) => `<span>${esc(m)}</span><span class="marquee__star">✺</span>`).join("");
    $("#marquee").innerHTML = run + run; // two copies → seamless loop

    text("#footer-line", c.footer.line);
    const contact = $("#footer-contact");
    contact.textContent = c.footer.contact;
    contact.href = `mailto:${c.footer.contact}`;
    $("#footer-socials").innerHTML = c.socials
      .map((l) => `<a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.label)}</a>`)
      .join("");
  }

  /* ---------- Interactions ---------- */

  function initTheme() {
    const root = document.documentElement;
    const sync = () => {
      const night = root.dataset.theme === "night";
      $$("[data-theme-toggle]").forEach((b) => b.setAttribute("aria-label", night ? "Switch to day mode" : "Switch to night mode"));
      $$("[data-theme-word]").forEach((w) => (w.textContent = night ? "Day" : "Night"));
      if (scene) scene.setTheme(night);
    };
    document.addEventListener("click", (e) => {
      if (!e.target.closest("[data-theme-toggle]")) return;
      root.dataset.theme = root.dataset.theme === "night" ? "light" : "night";
      try { localStorage.setItem("psycon-theme", root.dataset.theme); } catch {}
      sync();
    });
    sync();
  }

  function initScene(c) {
    if (!scene) return;
    const heroEl = $("#top");
    const canvas = $("#hero-canvas");
    const applyTier = (tier) => {
      canvas.hidden = tier === "none";
    };
    canvas.hidden = false; // must be laid out before WebGL sizes it
    const tier = scene.init({
      bgCanvas: $("#bg-canvas"),
      heroCanvas: canvas,
      heroEl,
      dotEl: $("#era-dot"),
      night: document.documentElement.dataset.theme === "night",
      onTier: applyTier,
    });
    applyTier(tier);
  }

  function initSignup(c) {
    const form = $("#signup");
    const msg = $("#form-msg");
    const btn = $("#signup-cta");
    const email = $("#signup-email");
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      msg.textContent = "";
      if (!email.value.trim() || !email.checkValidity()) {
        msg.textContent = c.signup.invalid;
        email.focus();
        return;
      }
      btn.disabled = true;
      try {
        const res = await fetch("/api/waitlist", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ email: email.value }),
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
      initScene(content);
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
