(function (Marea) {
  "use strict";

  const ROUTES = ["catalogo", "produto", "carrinho", "checkout", "login"];

  function currentRoute() {
    const route = window.location.hash.replace("#", "");

    // Hash vazio abre o catálogo; âncoras que não são telas (por exemplo
    // "#main", usada pelo skip link) não devem trocar a tela atual.
    if (!route) return "catalogo";
    return ROUTES.includes(route) ? route : null;
  }

  function render() {
    const route = currentRoute();
    if (!route) return;

    ROUTES.forEach((name) => {
      document.getElementById(name).hidden = name !== route;
    });

    if (route === "checkout") {
      Marea.checkout.syncView();
    }

    document.body.dataset.route = route;
    window.scrollTo(0, 0);
  }

  function init() {
    window.addEventListener("hashchange", render);
    render();
  }

  Marea.router = { init, render };
})(window.Marea);
