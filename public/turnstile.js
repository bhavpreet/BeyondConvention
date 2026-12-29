// Cloudflare Turnstile (bot check) for the sign-up and delete forms.
// The site key is public. On localhost, Cloudflare's always-pass test key is
// used, so local development works without registering localhost.
// The Worker checks the token (src/list.js, TURNSTILE_SECRET_KEY).

(function () {
  "use strict";

  const SITE_KEY = "0x4AAAAAAG3SYsLOzjsP8zmD";
  const TEST_KEY = "1x00000000000000000000AA";
  const local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  const sitekey = local ? TEST_KEY : SITE_KEY;

  const waiting = [];
  window.onTurnstileLoad = () => waiting.splice(0).forEach((fn) => fn());
  const ready = (fn) => (window.turnstile ? fn() : waiting.push(fn));

  // mount(element, action) -> { token(), reset() }
  window.BCTurnstile = {
    mount(el, action) {
      let id = null;
      const night = () => document.documentElement.dataset.theme === "night";
      const render = () => {
        if (id !== null) window.turnstile.remove(id);
        // "flexible" needs at least 300px; narrow phones get the compact widget.
        const size = el.clientWidth >= 300 ? "flexible" : "compact";
        id = window.turnstile.render(el, { sitekey, action, size, theme: night() ? "dark" : "light" });
      };
      ready(() => {
        render();
        // The widget can't change colour once drawn, so redraw it with the day/night switch.
        new MutationObserver(() => { if (el.offsetParent) render(); }).observe(document.documentElement, { attributeFilter: ["data-theme"] });
      });
      return {
        token: () => (id !== null && window.turnstile ? window.turnstile.getResponse(id) || "" : ""),
        reset: () => { if (id !== null && window.turnstile) window.turnstile.reset(id); },
      };
    },
  };
})();
