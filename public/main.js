// PsyCon 2027 — site renderer.
// Reads content.json + programme.json (+ optional theme.json) and renders the
// page. The WebGL background / hero / pillar specimens live in scene.js.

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

  // Session kinds in programme.json → tag label. Tag colours: .tag--<kind> in styles.css.
  const KIND_LABELS = {
    arrival: "Arrival",
    talk: "Talk",
    keynote: "Keynote",
    qa: "Q&A",
    panel: "Panel",
    dialogue: "Dialogue",
    performance: "Performance",
    workshop: "Workshop",
    space: "Space",
    break: "Break",
    mainhall: "Main Hall",
  };

  const svg = (body, size = 26) =>
    `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

  // Pillar icons, referenced by "icon" in content.json → about.pillars.
  const ICONS = {
    flask: svg('<path d="M9 3h6"/><path d="M10 3v6L4.6 18.2A1.8 1.8 0 0 0 6.2 21h11.6a1.8 1.8 0 0 0 1.6-2.8L14 9V3"/><path d="M7.2 14h9.6"/><circle cx="10.5" cy="17.2" r=".6" fill="currentColor"/><circle cx="13.8" cy="16.2" r=".6" fill="currentColor"/>'),
    shield: svg('<path d="M12 3l7 3v5.5c0 4.4-3 8-7 9.5-4-1.5-7-5.1-7-9.5V6z"/><path d="M12 9v6M9 12h6"/>'),
    lotus: svg('<path d="M12 6c1.8 2 2.6 4.2 2.6 6.4S13.8 16.6 12 18c-1.8-1.4-2.6-3.4-2.6-5.6S10.2 8 12 6z"/><path d="M9.6 10.4C7.4 9.6 5.2 9.8 3.5 10.8c.6 3.6 3.6 6.6 8.5 7.2"/><path d="M14.4 10.4c2.2-.8 4.4-.6 6.1.4-.6 3.6-3.6 6.6-8.5 7.2"/><path d="M5 21h14"/>'),
    chip: svg('<rect x="6" y="6" width="12" height="12" rx="2.5"/><path d="M9.5 9.5h5v5h-5z"/><path d="M9 3v3M15 3v3M9 18v3M15 18v3M3 9h3M3 15h3M18 9h3M18 15h3"/>'),
    scales: svg('<path d="M12 3v18M8 21h8"/><path d="M5 7h14"/><path d="M12 5.5V7"/><path d="M5 7l-2.5 6a2.5 2.5 0 0 0 5 0z"/><path d="M19 7l-2.5 6a2.5 2.5 0 0 0 5 0z"/>'),
  };
  const CHEVRON = '<svg class="pillar__chev" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
  const PERSON = '<svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/></svg>';

  const phone = window.matchMedia("(max-width: 760px)");
  const state = { day: 0, hall: "main", faqOpen: 0, pillarsOpen: [] };
  const scene = window.PsyconScene;

  async function loadJSON(path) {
    const res = await fetch(path, { cache: "no-cache" });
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

  function renderChrome(c) {
    document.title = `${c.brand.full} — ${c.hero.titleLine1} ${c.hero.titleLine2}`;
    ["#nav-logo", "#footer-logo"].forEach((s) => text(s, c.brand.short));
    ["#nav-logo-suffix", "#footer-logo-suffix"].forEach((s) => text(s, c.brand.suffix));
    $("#nav-links").innerHTML = c.nav.map((l) => `<a href="${esc(l.url)}">${esc(l.label)}</a>`).join("");
    const cta = $("#nav-cta");
    cta.textContent = c.navCta.label;
    cta.href = c.navCta.url;
    $("#nav-menu").innerHTML =
      c.nav.map((l) => `<a href="${esc(l.url)}">${esc(l.label)}</a>`).join("") +
      `<a class="btn btn--accent" href="${esc(c.navCta.url)}">${esc(c.navCta.label)}</a>`;
    text("#era-from", c.era.from);
    text("#era-to", c.era.to);
  }

  function renderHero(c) {
    text("#hero-kicker", c.hero.kicker);
    text("#hero-line1", c.hero.titleLine1);
    text("#hero-line2", c.hero.titleLine2);
    text("#hero-sub", c.hero.subtitle);
    const cta = $("#hero-cta");
    cta.textContent = c.hero.cta;
    cta.href = c.hero.ctaUrl;
    const sec = $("#hero-secondary");
    sec.textContent = c.hero.secondary;
    sec.href = c.hero.secondaryUrl;
    $("#hero-canvas").setAttribute("aria-label", c.hero.artLabel);
  }

  function renderMarquee(c) {
    const run = `<span>${c.marquee.map((m) => `${esc(m)} ✺ `).join("")}</span>`;
    $("#marquee").innerHTML = run + run; // two copies → seamless loop
  }

  function renderAbout(c) {
    text("#about-label", c.about.label);
    text("#about-title", c.about.title);
    text("#about-body", c.about.body);
    renderPillars(c);
  }

  // Desktop: specimen cards. Phone: an accordion (re-rendered on breakpoint change).
  function renderPillars(c) {
    const compact = phone.matches;
    const items = c.about.pillars;
    if (state.pillarsOpen.length !== items.length) state.pillarsOpen = items.map(() => false);

    $("#pillars").innerHTML = items
      .map((p, i) => {
        const n = String(i + 1).padStart(2, "0");
        const icon = `<span class="pillar__chip">${ICONS[p.icon] || ""}</span>`;
        if (!compact) {
          return `
          <article class="pillar card-lift glass">
            <canvas class="pillar__art" aria-hidden="true"></canvas>
            <div class="pillar__top">${icon}<span class="pillar__num">${n}</span></div>
            <div class="pillar__text">
              <h3 class="pillar__title">${esc(p.title)}</h3>
              <p class="pillar__body">${esc(p.body)}</p>
            </div>
          </article>`;
        }
        const open = state.pillarsOpen[i];
        return `
          <article class="pillar pillar--compact glass">
            ${open ? '<canvas class="pillar__art" aria-hidden="true"></canvas>' : ""}
            <h3 class="pillar__head">
              <button type="button" class="pillar__btn" data-pillar="${i}" aria-expanded="${open}" aria-controls="pillar-body-${i}">
                ${icon}
                <span class="pillar__label"><span class="pillar__num">${n}</span><span class="pillar__title">${esc(p.title)}</span></span>
                ${CHEVRON}
              </button>
            </h3>
            <p class="pillar__body" id="pillar-body-${i}"${open ? "" : " hidden"}>${esc(p.body)}</p>
          </article>`;
      })
      .join("");

    // Give the scene one canvas slot per pillar (null where the card is collapsed).
    const cards = $$("#pillars .pillar").map((el) => el.querySelector(".pillar__art"));
    if (scene) scene.setCards(cards);
  }

  function renderStats(c) {
    $("#stats").innerHTML = c.stats
      .map(
        (s) => `
        <div class="stat${s.lead ? " stat--lead" : ""}">
          <div class="stat__value${s.tone ? ` stat__value--${esc(s.tone)}` : ""}">${esc(s.value)}</div>
          <div class="stat__label">${esc(s.label)}</div>
        </div>`
      )
      .join("");
  }

  function renderProgramme(p) {
    text("#programme-label", p.label);
    text("#programme-title", p.title);
    text("#programme-body", p.body);

    $("#programme-days").innerHTML = p.days
      .map(
        (d, i) => `
        <button type="button" class="day-btn glass" data-day="${i}" aria-pressed="${i === state.day}">
          <span class="day-btn__label">${esc(d.label)}</span>
          <span class="day-btn__theme">${esc(d.theme)}</span>
        </button>`
      )
      .join("");

    $("#programme-halls").innerHTML = p.halls
      .map((h) => `<button type="button" class="hall-btn" data-hall="${esc(h.key)}" aria-pressed="${h.key === state.hall}"><span class="hall-btn__name">${esc(h.name)}</span><span class="hall-btn__sub">${esc(h.sub)}</span></button>`)
      .join("");

    renderSessions(p);
  }

  function renderSessions(p) {
    const items = (p.days[state.day].halls[state.hall] || []);
    $("#programme-list").innerHTML = items
      .map(
        (s) => `
        <li class="session">
          <div class="session__time">${esc(s.t)}</div>
          <div class="session__main">
            <div class="session__head">
              <span class="tag tag--${esc(s.k)}">${esc(KIND_LABELS[s.k] || "Session")}</span>
              <h3 class="session__title">${esc(s.ti)}</h3>
            </div>
            ${s.d ? `<p class="session__note">${esc(s.d)}</p>` : ""}
          </div>
        </li>`
      )
      .join("");
  }

  function renderSpeakers(c) {
    const sp = c.speakers;
    text("#speakers-label", sp.label);
    text("#speakers-title", sp.title);
    text("#speakers-note", sp.note);
    const confirmed = (sp.items || []).map(
      (s) => `
      <div class="speaker speaker--confirmed card-lift">
        <div class="speaker__photo">${s.photo ? `<img src="${esc(s.photo)}" alt="${esc(s.name)}" loading="lazy">` : PERSON}</div>
        <div class="speaker__role">${esc(s.role)}</div>
        <div class="speaker__name">${esc(s.name)}</div>
      </div>`
    );
    // Fill remaining announced slots with "To be announced" cards.
    const slots = (sp.slots || []).slice(confirmed.length).map(
      (role) => `
      <div class="speaker card-lift">
        <div class="speaker__photo">${PERSON}</div>
        <div class="speaker__role">${esc(role)}</div>
        <div class="speaker__name">${esc(sp.placeholder)}</div>
      </div>`
    );
    $("#speakers-grid").innerHTML = confirmed.concat(slots).join("");
  }

  function renderTickets(c) {
    const t = c.tickets;
    text("#tickets-label", t.label);
    text("#tickets-title", t.title);
    text("#tickets-note", t.note);
    $("#ticket-tiers").innerHTML = t.tiers
      .map(
        (tr) => `
        <article class="tier card-lift${tr.highlight ? " tier--highlight" : " glass"}">
          <div class="tier__top">
            <h3 class="tier__name">${esc(tr.name)}</h3>
            ${tr.highlight ? `<span class="tier__flag">${esc(t.flag)}</span>` : ""}
          </div>
          <div class="tier__price">${esc(tr.price)}</div>
          <div class="tier__unit">${esc(tr.unit)}</div>
          <ul class="tier__features">${tr.features.map((f) => `<li>${esc(f)}</li>`).join("")}</ul>
          <a class="btn btn--ink" href="#waitlist" data-tier="${esc(tr.name)}">${esc(tr.cta)}</a>
        </article>`
      )
      .join("");
  }

  function renderVenue(c) {
    const v = c.venue;
    text("#venue-label", v.label);
    text("#venue-title", v.title);
    text("#venue-body", v.body);
    text("#venue-date", v.date);
    const cta = $("#venue-cta");
    cta.textContent = v.cta;
    cta.href = v.ctaUrl;
    $("#venue-photo").innerHTML = v.photo
      ? `<img src="${esc(v.photo)}" alt="${esc(v.photoAlt)}" loading="lazy">`
      : esc(v.photoPlaceholder);
  }

  function renderGetInvolved(c) {
    const g = c.getInvolved;
    text("#gi-label", g.label);
    text("#gi-title", g.title);
    $("#gi-grid").innerHTML = g.items
      .map((it) => `<div class="involve__item"><h3>${esc(it.title)}</h3><p>${esc(it.body)}</p></div>`)
      .join("");
    const cta = $("#gi-cta");
    cta.textContent = g.cta;
    cta.href = g.ctaUrl;
  }

  function renderFaq(c) {
    text("#faq-title", c.faqTitle);
    $("#faq-list").innerHTML = c.faq
      .map((f, i) => {
        const open = i === state.faqOpen;
        return `
        <div class="faq__item">
          <button type="button" class="faq__q" data-faq="${i}" aria-expanded="${open}" aria-controls="faq-a-${i}">
            <span>${esc(f.q)}</span><span class="faq__icon" aria-hidden="true">+</span>
          </button>
          <p class="faq__a" id="faq-a-${i}"${open ? "" : " hidden"}>${esc(f.a)}</p>
        </div>`;
      })
      .join("");
  }

  function renderWaitlist(c) {
    const w = c.waitlist;
    text("#waitlist-title", w.title);
    text("#waitlist-body", w.body);
    text("#waitlist-cta", w.cta);
    text("#waitlist-done", w.success);
  }

  function renderFooter(c) {
    text("#footer-line", c.footer.line);
    const contact = $("#footer-contact");
    contact.textContent = c.footer.contact;
    contact.href = `mailto:${c.footer.contact}`;
    $("#footer-socials").innerHTML = c.socials
      .map((s) => `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.label)}</a>`)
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

  function initMenu() {
    const toggle = $("#nav-toggle");
    const menu = $("#nav-menu");
    const set = (open) => {
      menu.hidden = !open;
      toggle.setAttribute("aria-expanded", String(open));
    };
    toggle.addEventListener("click", () => set(menu.hidden));
    menu.addEventListener("click", (e) => { if (e.target.closest("a")) set(false); });
    phone.addEventListener("change", () => set(false));
  }

  // Sticky section headings: while a titled section is on screen but its big
  // title has scrolled under the nav, show a slim bar with its label + title.
  function initSectionBar() {
    const header = $("#site-nav");
    const bar = $("#section-bar");
    const menu = $("#nav-menu");
    const sections = $$("main section[id]")
      .map((el) => ({ el, title: el.querySelector(".section-title, .involve__title"), kicker: el.querySelector(".kicker") }))
      .filter((s) => s.title && s.kicker);
    let current = null;
    let queued = false;

    const update = () => {
      queued = false;
      const navBottom = header.getBoundingClientRect().height;
      const barH = bar.offsetHeight;
      let next = null;
      if (menu.hidden) {
        for (const s of sections) {
          const r = s.el.getBoundingClientRect();
          if (s.title.getBoundingClientRect().bottom < navBottom && r.bottom > navBottom + barH) next = s;
        }
      }
      if (next === current) return;
      current = next;
      if (next) {
        $("#section-bar-kicker").textContent = next.kicker.textContent;
        $("#section-bar-title").textContent = next.title.textContent.replace(/\s+/g, " ").trim();
      }
      header.classList.toggle("has-section", !!next);
    };
    const queue = () => { if (!queued) { queued = true; requestAnimationFrame(update); } };
    window.addEventListener("scroll", queue, { passive: true });
    window.addEventListener("resize", queue);
    $("#nav-toggle").addEventListener("click", queue);
    update();
  }

  function initScene(c) {
    if (!scene) return;
    const heroEl = $("#top");
    const canvas = $("#hero-canvas");
    const applyTier = (tier) => {
      canvas.hidden = tier === "none";
      document.body.classList.toggle("is-live", tier === "3d"); // EXPERIMENT: forest spans the page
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
    if (new URLSearchParams(location.search).has("tune")) initTuner();
  }

  // EXPERIMENT: ?tune shows sliders for the day-mode forest below the hero.
  function initTuner() {
    const box = document.createElement("div");
    box.className = "tuner glass";
    const rows = [
      ["s", "Less colour", 0, 1, 0],
      ["w", "Paler", 0, 1, 1],
      ["a", "Solid", 0.2, 1, 1],
    ];
    box.innerHTML =
      `<strong>Day forest below the hero</strong>` +
      rows.map(([k, label, min, max, v]) =>
        `<label>${label} <output data-o="${k}">${v.toFixed(2)}</output>` +
        `<input type="range" data-k="${k}" min="${min}" max="${max}" step="0.01" value="${v}"></label>`).join("") +
      `<button type="button" data-reset>Original</button>`;
    document.body.appendChild(box);
    const read = () => {
      const t = {};
      box.querySelectorAll("input").forEach((i) => {
        t[i.dataset.k] = Number(i.value);
        box.querySelector(`[data-o="${i.dataset.k}"]`).textContent = Number(i.value).toFixed(2);
      });
      scene.setTune(t);
    };
    box.addEventListener("input", read);
    box.querySelector("[data-reset]").addEventListener("click", () => {
      rows.forEach(([k, , , , v]) => { box.querySelector(`[data-k="${k}"]`).value = v; });
      read();
    });
  }

  function initPage(content, programme) {
    document.addEventListener("click", (e) => {
      const day = e.target.closest("[data-day]");
      if (day) {
        state.day = Number(day.dataset.day);
        $$("[data-day]").forEach((b) => b.setAttribute("aria-pressed", String(b === day)));
        renderSessions(programme);
        if (scene) scene.setDay(state.day + 1);
        return;
      }
      const hall = e.target.closest("[data-hall]");
      if (hall) {
        state.hall = hall.dataset.hall;
        $$("[data-hall]").forEach((b) => b.setAttribute("aria-pressed", String(b === hall)));
        renderSessions(programme);
        return;
      }
      const faq = e.target.closest("[data-faq]");
      if (faq) {
        const i = Number(faq.dataset.faq);
        state.faqOpen = state.faqOpen === i ? -1 : i;
        $$("[data-faq]").forEach((b, j) => {
          const open = j === state.faqOpen;
          b.setAttribute("aria-expanded", String(open));
          $(`#faq-a-${j}`).hidden = !open;
        });
        return;
      }
      const pillar = e.target.closest("[data-pillar]");
      if (pillar) {
        const i = Number(pillar.dataset.pillar);
        state.pillarsOpen[i] = !state.pillarsOpen[i];
        renderPillars(content);
        const btn = $(`[data-pillar="${i}"]`);
        if (btn) btn.focus();
        return;
      }
      const tier = e.target.closest("[data-tier]");
      if (tier) $('#waitlist input[name="tier"]').value = tier.dataset.tier;
    });
    phone.addEventListener("change", () => renderPillars(content));
  }

  function initWaitlist(c) {
    const form = $("#waitlist");
    const msg = $("#form-msg");
    const btn = $("#waitlist-cta");
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      msg.textContent = "";
      const email = form.elements.email;
      if (!email.value.trim() || !email.checkValidity()) {
        msg.textContent = "Please enter a valid email address.";
        email.focus();
        return;
      }
      btn.disabled = true;
      try {
        const res = await fetch("/api/waitlist", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(Object.fromEntries(new FormData(form).entries())),
        });
        const body = await res.json().catch(() => ({}));
        if (res.ok && body.ok) {
          $("#waitlist-fields").hidden = true;
          $("#waitlist-done").hidden = false;
        } else {
          msg.textContent = body.error || c.waitlist.error;
        }
      } catch {
        msg.textContent = c.waitlist.error;
      } finally {
        btn.disabled = false;
      }
    });
  }

  /* ---------- Boot ---------- */

  async function boot() {
    try {
      const [content, programme] = await Promise.all([loadJSON("/content.json"), loadJSON("/programme.json")]);

      // Optional theme overrides (design tokens).
      try {
        applyTheme(await loadJSON("/theme.json"));
      } catch {
        /* no theme.json — use CSS defaults */
      }

      renderChrome(content);
      renderHero(content);
      renderMarquee(content);
      initScene(content); // before pillars, so specimen canvases have a scene
      renderAbout(content);
      renderStats(content);
      renderProgramme(programme);
      renderSpeakers(content);
      renderTickets(content);
      renderVenue(content);
      renderGetInvolved(content);
      renderFaq(content);
      renderWaitlist(content);
      renderFooter(content);

      initTheme();
      initMenu();
      initSectionBar();
      initPage(content, programme);
      initWaitlist(content);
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
