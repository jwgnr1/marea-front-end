(function (Marea) {
  "use strict";

  /**
   * Texto digitado no placeholder da busca.
   * Altere a lista e os tempos abaixo para personalizar a animação.
   */
  const PHRASES = ["Pesquise Algo", "Blusa Lara", "Acessórios", "Promoções"];
  const TYPE_SPEED = 90;
  const ERASE_SPEED = 45;
  const HOLD_TIME = 1400;
  const PAUSE_TIME = 350;

  const reducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)"
  );

  let input;
  let timer;
  let phraseIndex = 0;
  let charIndex = 0;
  let deleting = false;

  function schedule(delay) {
    window.clearTimeout(timer);
    timer = window.setTimeout(tick, delay);
  }

  function tick() {
    if (!input || document.hidden) return;

    const phrase = PHRASES[phraseIndex];

    if (deleting) {
      charIndex = Math.max(0, charIndex - 1);
      input.setAttribute("placeholder", phrase.slice(0, charIndex));

      if (charIndex === 0) {
        deleting = false;
        phraseIndex = (phraseIndex + 1) % PHRASES.length;
        schedule(PAUSE_TIME);
      } else {
        schedule(ERASE_SPEED);
      }

      return;
    }

    charIndex = Math.min(phrase.length, charIndex + 1);
    input.setAttribute("placeholder", phrase.slice(0, charIndex));

    if (charIndex === phrase.length) {
      deleting = true;
      schedule(HOLD_TIME);
    } else {
      schedule(TYPE_SPEED);
    }
  }

  function start() {
    input = document.querySelector("#search-input");
    if (!input) return;

    if (reducedMotion.matches) {
      input.placeholder = PHRASES[0];
      return;
    }

    input.placeholder = "";
    schedule(PAUSE_TIME);
  }

  function restart() {
    phraseIndex = 0;
    charIndex = 0;
    deleting = false;
    input.placeholder = "";
    schedule(PAUSE_TIME);
  }

  function init() {
    start();
    if (!input) return;

    input.addEventListener("input", () => {
      const value = input.value.trim();

      if (value) {
        window.clearTimeout(timer);
      } else if (!reducedMotion.matches) {
        schedule(PAUSE_TIME);
      }

      if (Marea.catalog && typeof Marea.catalog.setQuery === "function") {
        Marea.catalog.setQuery(value);

        if (value && Marea.router && Marea.router.currentRoute() !== "catalogo") {
          Marea.router.navigate("catalogo");
        }
      }
    });

    reducedMotion.addEventListener("change", (event) => {
      if (event.matches) {
        window.clearTimeout(timer);
        input.placeholder = PHRASES[0];
      } else {
        restart();
      }
    });

    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        window.clearTimeout(timer);
      } else if (!reducedMotion.matches) {
        schedule(PAUSE_TIME);
      }
    });
  }

  Marea.search = { init };
})(window.Marea);
