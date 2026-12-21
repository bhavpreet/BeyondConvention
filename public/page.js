// Beyond Convention 2027 — the privacy and "delete my data" pages.
// Text comes from content.json (privacy, forget), like the landing page.

(function () {
  "use strict";

  const $ = (sel) => document.querySelector(sel);
  const text = (sel, value) => { const el = $(sel); if (el) el.textContent = value == null ? "" : value; };

  function initTheme() {
    const root = document.documentElement;
    const sync = () => {
      const night = root.dataset.theme === "night";
      document.querySelectorAll("[data-theme-toggle]").forEach((b) => b.setAttribute("aria-label", night ? "Switch to day mode" : "Switch to night mode"));
      document.querySelectorAll("[data-theme-word]").forEach((w) => (w.textContent = night ? "Day" : "Night"));
    };
    document.addEventListener("click", (e) => {
      if (!e.target.closest("[data-theme-toggle]")) return;
      root.dataset.theme = root.dataset.theme === "night" ? "light" : "night";
      try { localStorage.setItem("psycon-theme", root.dataset.theme); } catch {}
      sync();
    });
    sync();
  }

  function renderPrivacy(c) {
    const p = c.privacy;
    document.title = `${p.title} — ${c.brand.full}`;
    text("#p-title", p.title);
    text("#p-updated", p.updated);
    text("#p-intro", p.intro);
    text("#p-delete", p.deleteLink);
    text("#p-back", p.back);
    const box = $("#p-sections");
    for (const s of p.sections || []) {
      const h = document.createElement("h2");
      h.className = "page__h2";
      h.textContent = s.heading;
      box.appendChild(h);
      for (const para of [].concat(s.body || [])) {
        const el = document.createElement("p");
        el.textContent = para;
        box.appendChild(el);
      }
    }
  }

  async function post(path, body) {
    const res = await fetch(path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    return { ok: res.ok, body: await res.json().catch(() => ({})) };
  }

  function renderForget(c) {
    const f = c.forget;
    document.title = `${f.title} — ${c.brand.full}`;
    text("#f-title", f.title);
    text("#f-privacy", c.signup.privacyLink);
    text("#f-back", c.privacy.back);
    const msg = $("#f-msg");
    const done = (t) => { msg.textContent = ""; text("#f-done", t); $("#f-done").hidden = false; };

    const token = new URLSearchParams(location.search).get("t");
    const showRequest = () => {
      $("#f-confirm").hidden = true;
      $("#f-request").hidden = false;
      text("#f-intro", f.intro);
      text("#f-label", f.label);
      $("#f-email").placeholder = f.placeholder;
      text("#f-cta", f.cta);
    };

    if (token) {
      // Opening the page never deletes by itself (mail scanners open links);
      // the button does.
      $("#f-confirm").hidden = false;
      text("#f-title", f.confirmTitle);
      text("#f-confirm-text", f.confirmText);
      const btn = $("#f-confirm-btn");
      btn.textContent = f.confirmCta;
      btn.addEventListener("click", async () => {
        btn.disabled = true;
        msg.textContent = "";
        try {
          const r = await post("/api/forget", { t: token });
          if (r.ok && r.body.ok) {
            $("#f-confirm").hidden = true;
            history.replaceState(null, "", location.pathname);
            done(f.done);
          } else if (r.body.error === "invalid-link") {
            showRequest();
            msg.textContent = f.invalidLink;
          } else {
            msg.textContent = f.error;
          }
        } catch {
          msg.textContent = f.error;
        } finally {
          btn.disabled = false;
        }
      });
    } else {
      showRequest();
    }

    const bot = window.BCTurnstile ? window.BCTurnstile.mount($("#f-turnstile"), "delete") : null;
    $("#f-request").addEventListener("submit", async (e) => {
      e.preventDefault();
      const email = $("#f-email");
      msg.textContent = "";
      if (!email.value.trim() || !email.checkValidity()) {
        msg.textContent = c.signup.invalid;
        email.focus();
        return;
      }
      const btn = $("#f-cta");
      btn.disabled = true;
      try {
        const r = await post("/api/delete-request", { email: email.value, turnstile: bot ? bot.token() : "" });
        if (r.ok && r.body.ok) {
          $("#f-request").hidden = true;
          done(f.sent);
        } else {
          msg.textContent = r.body.error && r.body.error !== "failed" ? r.body.error : f.error;
        }
      } catch {
        msg.textContent = f.error;
      } finally {
        btn.disabled = false;
        if (bot) bot.reset(); // a token works once
      }
    });
  }

  async function boot() {
    initTheme();
    try {
      const c = await (await fetch("/content.json")).json();
      text("[data-footer-disclaimer]", c.footer.disclaimer);
      text("[data-footer-privacy]", c.footer.privacy);
      text("[data-footer-delete]", c.footer.delete);
      const page = document.body.dataset.page;
      if (page === "privacy") renderPrivacy(c);
      if (page === "forget") renderForget(c);
    } catch (err) {
      console.error("Beyond Convention page failed to load:", err);
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
