// Shared by every page: the day/night switch and the opening replay.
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

  window.BCBrand = {
    // The sign-up thank-you: play the landing page's opening again.
    replayOpening() {
      const steps = document.querySelectorAll(".opening__step");
      steps.forEach((el) => (el.style.animation = "none"));
      if (steps.length) steps[0].getBoundingClientRect(); // apply "none" before restoring
      steps.forEach((el) => (el.style.animation = ""));
    },
  };

  initTheme();
})();
