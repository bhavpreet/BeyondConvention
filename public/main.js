// PsyCon 2027 — site renderer.
// Reads content.json + programme.json (+ optional theme.json) and renders the page.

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

  const KIND_LABELS = {
    registration: "Registration",
    opening: "Opening",
    keynote: "Keynote",
    panel: "Panel",
    dialogue: "Dialogue",
    qa: "Q&A",
    break: "Break",
    performance: "Performance",
    workshop: "Workshop",
    reflection: "Reflection",
    transition: "Transition",
    closing: "Closing",
  };

  async function loadJSON(path) {
    const res = await fetch(path, { cache: "no-cache" });
    if (!res.ok) throw new Error(`Failed to load ${path}`);
    return res.json();
  }

  function applyTheme(theme) {
    const root = document.documentElement.style;
    Object.entries(theme).forEach(([key, value]) => {
      if (value && typeof value === "string") root.setProperty(`--${key}`, value);
    });
  }

  /* ---------- Renderers ---------- */

  function renderChrome(c) {
    document.title = `${c.brand.full} — The Ancient. The New.`;
    if (c.announcement && c.announcement.enabled) {
      $("#announce").hidden = false;
      $("#announce-text").textContent = c.announcement.text;
      const cta = $("#announce-cta");
      cta.textContent = c.announcement.cta || "";
      cta.href = c.announcement.ctaUrl || "#tickets";
    }
    $("#nav-logo").textContent = c.brand.short;
    $("#nav-cta").textContent = "Get Tickets";
  }

  function renderHero(c) {
    $("#hero-kicker").textContent = c.hero.kicker;
    $("#hero-line1").textContent = c.hero.titleLine1;
    $("#hero-line2").textContent = c.hero.titleLine2;
    $("#hero-sub").textContent = c.hero.subtitle;
    const cta = $("#hero-cta");
    cta.textContent = c.hero.cta;
    cta.href = c.hero.ctaUrl;
    const sec = $("#hero-secondary");
    sec.textContent = c.hero.secondary;
    sec.href = c.hero.secondaryUrl;
  }

  function renderAbout(c) {
    $("#about-label").textContent = c.about.label;
    $("#about-title").textContent = c.about.title;
    $("#about-body").textContent = c.about.body;
    $("#pillars-label").textContent = c.about.pillarsLabel;
    $("#pillars").innerHTML = c.about.pillars
      .map(
        (p, i) => `
        <article class="pillar">
          <span class="pillar__num">0${i + 1}</span>
          <h3>${esc(p.title)}</h3>
          <p>${esc(p.body)}</p>
        </article>`
      )
      .join("");
  }

  function renderStats(c) {
    $("#stats-grid").innerHTML = c.stats
      .map(
        (s) => `
        <div class="stat">
          <div class="stat__value">${esc(s.value)}</div>
          <div class="stat__label">${esc(s.label)}</div>
        </div>`
      )
      .join("");
  }

  function renderHalls(c) {
    $("#halls-grid").innerHTML = c.halls
      .map(
        (h) => `
        <article class="hall hall--${esc(h.kind)}">
          <span class="hall__tag">${esc(h.tag)}</span>
          <h3>${esc(h.name)}</h3>
          <p>${esc(h.body)}</p>
        </article>`
      )
      .join("");
  }

  function renderProgramme(p) {
    $("#programme-label").textContent = p.label;
    $("#programme-title").textContent = p.title;
    $("#programme-body").textContent = p.body;

    $("#programme-tabs").innerHTML = p.days
      .map(
        (d, i) => `
        <button class="tab" role="tab" data-day="${i}" aria-selected="${i === 0}">
          ${esc(d.label)}<span class="tab__theme">${esc(d.theme)}</span>
        </button>`
      )
      .join("");

    $("#programme-days").innerHTML = p.days
      .map(
        (d, i) => `
        <div class="day${i === 0 ? " is-active" : ""}" data-day-panel="${i}" role="tabpanel">
          <div class="day__head"><span class="day__theme">${esc(d.theme)}</span></div>
          <div class="day__grid">
            ${d.halls.map((h) => renderTrack(h)).join("")}
          </div>
        </div>`
      )
      .join("");
  }

  function renderTrack(h) {
    const items = (h.items || [])
      .map(
        (it) => `
        <div class="item item--${esc(it.k || "workshop")}">
          <span class="item__time">${esc(it.t)}</span>
          <div>
            <div class="item__title">${esc(it.ti)}</div>
            ${it.d ? `<div class="item__desc">${esc(it.d)}</div>` : ""}
            <span class="item__kind">${esc(KIND_LABELS[it.k] || "Session")}</span>
          </div>
        </div>`
      )
      .join("");
    return `
      <div class="track track--${esc(h.kind)}">
        <div class="track__head">
          <span class="track__name">${esc(h.short || h.name)}</span>
          <span class="track__kind">${esc(h.kind === "main" ? "Cognitive" : "Experiential")}</span>
        </div>
        ${items}
      </div>`;
  }

  function renderSpeakers(c) {
    $("#speakers-label").textContent = c.speakers.label;
    $("#speakers-title").textContent = c.speakers.title;
    const items = c.speakers.items || [];
    if (items.length === 0) {
      $("#speakers-grid").innerHTML = `
        <div class="speakers__empty">
          <strong>Speakers announced soon.</strong><br>${esc(c.speakers.note)}
        </div>`;
      return;
    }
    $("#speakers-grid").innerHTML = `
      <div class="speakers">
        ${items
          .map(
            (s) => `
          <article class="speaker">
            <div class="speaker__avatar">${esc((s.name || "?").charAt(0))}</div>
            <h3>${esc(s.name)}</h3>
            <p>${esc(s.role)}</p>
          </article>`
          )
          .join("")}
      </div>`;
  }

  function renderTickets(c) {
    $("#tickets-label").textContent = c.tickets.label;
    $("#tickets-title").textContent = c.tickets.title;
    $("#tickets-note").textContent = c.tickets.note;
    $("#ticket-tiers").innerHTML = c.tickets.tiers
      .map(
        (t) => `
        <article class="tier${t.highlight ? " tier--highlight" : ""}">
          ${t.highlight ? '<span class="tier__flag">Most popular</span>' : ""}
          <div class="tier__name">${esc(t.name)}</div>
          <div class="tier__unit">${esc(t.unit)}</div>
          <div class="tier__price">${esc(t.price)}</div>
          <ul class="tier__features">
            ${t.features.map((f) => `<li>${esc(f)}</li>`).join("")}
          </ul>
          <button class="btn" data-tier="${esc(t.name)}">${esc(t.cta)}</button>
        </article>`
      )
      .join("");
  }

  function renderVenue(c) {
    $("#venue-label").textContent = c.venue.label;
    $("#venue-title").textContent = c.venue.title;
    $("#venue-body").textContent = c.venue.body;
    $("#venue-date").textContent = c.venue.date;
    const cta = $("#venue-cta");
    cta.textContent = c.venue.cta;
    cta.href = c.venue.ctaUrl;
  }

  function renderGetInvolved(c) {
    $("#gi-label").textContent = c.getInvolved.label;
    $("#gi-title").textContent = c.getInvolved.title;
    $("#gi-body").textContent = c.getInvolved.body;
    $("#gi-grid").innerHTML = c.getInvolved.items
      .map(
        (it) => `
        <article class="gi__item">
          <h3>${esc(it.title)}</h3>
          <p>${esc(it.body)}</p>
        </article>`
      )
      .join("");
    const cta = $("#gi-cta");
    cta.textContent = c.getInvolved.cta;
    cta.href = c.getInvolved.ctaUrl;
  }

  function renderFaq(c) {
    $("#faq-list").innerHTML = c.faq
      .map(
        (f) => `
        <details>
          <summary>${esc(f.q)}</summary>
          <p>${esc(f.a)}</p>
        </details>`
      )
      .join("");
  }

  function renderFooter(c) {
    $("#footer-line").textContent = c.footer.line;
    $("#footer-contact").textContent = c.footer.contact;
    $("#footer-contact").href = `mailto:${c.footer.contact}`;
    $("#footer-socials").innerHTML = c.socials
      .map((s) => `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.label)}</a>`)
      .join("");
  }

  /* ---------- Interactions ---------- */

  function initTabs() {
    const tabs = Array.from(document.querySelectorAll("#programme-tabs .tab"));
    const panels = Array.from(document.querySelectorAll("#programme-days .day"));
    tabs.forEach((tab) => {
      tab.addEventListener("click", () => {
        const i = tab.dataset.day;
        tabs.forEach((t) => t.setAttribute("aria-selected", t === tab));
        panels.forEach((p) => p.classList.toggle("is-active", p.dataset.dayPanel === i));
      });
    });
  }

  function initMenu() {
    const nav = $("#site-nav");
    const toggle = $("#nav-toggle");
    toggle.addEventListener("click", () => {
      const open = nav.classList.toggle("is-open");
      toggle.setAttribute("aria-expanded", String(open));
    });
  }

  function initModal() {
    const modal = $("#waitlist-modal");
    const form = $("#waitlist-form");
    const msg = $("#form-msg");
    const select = form.querySelector('select[name="tier"]');

    const open = (tier) => {
      if (tier) select.value = tier;
      modal.hidden = false;
      document.body.style.overflow = "hidden";
      setTimeout(() => form.querySelector('input[name="name"]').focus(), 50);
    };
    const close = () => {
      modal.hidden = true;
      document.body.style.overflow = "";
    };

    document.addEventListener("click", (e) => {
      const tierBtn = e.target.closest("[data-tier]");
      if (tierBtn) return open(tierBtn.dataset.tier);
      if (e.target.closest("#nav-cta, #hero-cta")) return open();
      if (e.target.closest("[data-close]")) return close();
      if (e.target === modal) close();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !modal.hidden) close();
    });

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      msg.textContent = "";
      msg.className = "form__msg";
      const data = Object.fromEntries(new FormData(form).entries());
      if (!data.email) {
        msg.textContent = "Please enter your email address.";
        msg.className = "form__msg is-error";
        return;
      }
      try {
        const res = await fetch("/api/waitlist", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(data),
        });
        const body = await res.json().catch(() => ({}));
        if (res.ok && body.ok) {
          msg.textContent = "You're on the list — we'll be in touch!";
          msg.className = "form__msg is-success";
          form.reset();
        } else {
          msg.textContent = body.error || "Something went wrong. Please email hello@psycon2027.in";
          msg.className = "form__msg is-error";
        }
      } catch {
        msg.textContent = "Something went wrong. Please email hello@psycon2027.in";
        msg.className = "form__msg is-error";
      }
    });
  }

  /* ---------- Boot ---------- */

  async function boot() {
    try {
      const [content, programme] = await Promise.all([loadJSON("/content.json"), loadJSON("/programme.json")]);

      // Optional theme overrides (design tokens).
      try {
        const theme = await loadJSON("/theme.json");
        applyTheme(theme);
      } catch {
        /* no theme.json — use CSS defaults */
      }

      renderChrome(content);
      renderHero(content);
      renderAbout(content);
      renderStats(content);
      renderHalls(content);
      renderProgramme(programme);
      renderSpeakers(content);
      renderTickets(content);
      renderVenue(content);
      renderGetInvolved(content);
      renderFaq(content);
      renderFooter(content);

      initTabs();
      initMenu();
      initModal();
    } catch (err) {
      console.error("PsyCon site failed to load:", err);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
