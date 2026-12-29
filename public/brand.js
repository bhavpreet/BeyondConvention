// Shared by every page: the day/night switch and the jaali pattern in the footer.
// Loaded before main.js / page.js, which use window.BCBrand.

(function () {
  "use strict";

  const root = document.documentElement;

  /* ---------- Day / night ---------- */

  function initTheme() {
    const sync = () => {
      const night = root.dataset.theme === "night";
      document.querySelectorAll("[data-theme-toggle]").forEach((b) => b.setAttribute("aria-label", night ? "Switch to day mode" : "Switch to night mode"));
      document.querySelectorAll("[data-theme-word]").forEach((w) => (w.textContent = night ? "Day" : "Night"));
      // Browser bar on phones: follow the page colour.
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.content = getComputedStyle(root).getPropertyValue(night ? "--midnight" : "--white").trim();
    };
    document.addEventListener("click", (e) => {
      if (!e.target.closest("[data-theme-toggle]")) return;
      root.dataset.theme = root.dataset.theme === "night" ? "light" : "night";
      try { localStorage.setItem("psycon-theme", root.dataset.theme); } catch {}
      sync();
    });
    sync();
  }

  /* ---------- Footer jaali: a lattice of closed eyes ----------
     Two rows of eyes. They open near the pointer, a few stay open, and all of
     them open after a sign-up. Colours come from styles.css (.jaali). */

  const REACH = 105; // px around the pointer in which eyes open
  let eyes = [];
  let allOpen = false;

  function drawJaali(box) {
    const W = box.clientWidth;
    const H = box.clientHeight;
    if (!W || !H) return;
    const s = H / 2; // tile size: exactly two rows, so no eye is cut at an edge
    const k = s * 0.4142;
    const cols = Math.ceil(W / s) + 1;
    const left = (W - (cols - 1) * s) / 2 - s / 2;
    const flat = (x, y) => `M${x} ${y}Q${x + s / 2} ${y - k} ${x + s} ${y}Q${x + s / 2} ${y + k} ${x} ${y}Z`;
    const tall = (x, y) => `M${x} ${y}Q${x + k} ${y + s / 2} ${x} ${y + s}Q${x - k} ${y + s / 2} ${x} ${y}Z`;
    let lids = "", dots = "", open = "";
    for (let j = 0; j <= 3; j++) {
      for (let i = 0; i <= cols; i++) {
        const x = left + i * s, y = (j - 0.5) * s, cx = x + s / 2, cy = y + s / 2, a = s * 0.055;
        lids += flat(x, y) + tall(x, y);
        dots += `M${cx} ${cy - a}L${cx + a} ${cy}L${cx} ${cy + a}L${cx - a} ${cy}Z`;
        const keep = (i * 7 + j * 5) % 13 === 3;
        open += `<g class="jaali__eye" data-x="${cx}" data-y="${y}"${keep ? " data-keep" : ""}><circle class="jaali__ring" cx="${cx}" cy="${y}" r="${s * 0.155}"/><circle class="jaali__pupil" cx="${cx}" cy="${y}" r="${s * 0.1}"/><circle class="jaali__glint" cx="${cx - s * 0.036}" cy="${y - s * 0.04}" r="${s * 0.033}"/></g>`;
      }
    }
    box.innerHTML = `<svg width="${W}" height="${H}" focusable="false"><path class="jaali__lids" d="${lids}"/><path class="jaali__dots" d="${dots}"/>${open}</svg>`;
    eyes = Array.from(box.querySelectorAll(".jaali__eye"), (el) => ({ el, x: +el.dataset.x, y: +el.dataset.y, keep: "keep" in el.dataset }));
    look(-999, -999);
  }

  function look(x, y) {
    for (const e of eyes) e.el.classList.toggle("is-open", allOpen || e.keep || Math.hypot(e.x - x, e.y - y) < REACH);
  }

  function initJaali() {
    const box = document.querySelector("[data-jaali]");
    if (!box) return;
    new ResizeObserver(() => drawJaali(box)).observe(box);
    box.addEventListener("pointermove", (e) => {
      const b = box.getBoundingClientRect();
      look(e.clientX - b.left, e.clientY - b.top);
    });
    box.addEventListener("pointerleave", () => look(-999, -999));
  }

  window.BCBrand = {
    // The sign-up thank-you: open every eye, from the middle outwards.
    openAllEyes() {
      allOpen = true;
      const mid = innerWidth / 2;
      const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
      for (const e of eyes) setTimeout(() => e.el.classList.add("is-open"), calm ? 0 : Math.abs(e.x - mid) * 1.1);
    },
  };

  initTheme();
  initJaali();
})();
