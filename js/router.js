(function (Marea) {
  "use strict";

  var ROUTES = ["catalogo", "produto", "carrinho", "checkout", "login", "conta", "admin"];
  var SECTIONS = ROUTES.concat(["acesso-negado"]);
  var ROUTE_GUARDS = {
    conta: "auth",
    admin: "admin"
  };

  var intendedRoute = null;

  function currentRoute() {
    var route = window.location.hash.replace("#", "");

    // Hash vazio abre o catálogo; âncoras que não são telas (por exemplo
    // "#main", usada pelo skip link) não devem trocar a tela atual.
    if (!route) return "catalogo";
    return ROUTES.includes(route) ? route : null;
  }

  function notify(message) {
    if (Marea.ui && Marea.ui.showToast) {
      Marea.ui.showToast(message);
    }
  }

  function showSection(name) {
    SECTIONS.forEach(function (section) {
      var element = document.getElementById(section);
      if (element) element.hidden = section !== name;
    });
  }

  function redirectToLogin(route) {
    intendedRoute = route;
    notify("Entre na sua conta para continuar.");
    window.location.hash = "#login";
  }

  function showAccessDenied() {
    showSection("acesso-negado");
    document.body.dataset.route = "acesso-negado";
    window.scrollTo(0, 0);
  }

  function authorize(route) {
    var guard = ROUTE_GUARDS[route];
    if (!guard) return true;

    var session = Marea.session;

    if (!session || !session.isAuthenticated()) {
      redirectToLogin(route);
      return false;
    }

    if (guard === "admin" && !session.isAdmin()) {
      showAccessDenied();
      return false;
    }

    return true;
  }

  function consumeIntended() {
    var route = intendedRoute;
    intendedRoute = null;
    return route;
  }

  function clearIntended() {
    intendedRoute = null;
  }

  function render() {
    var route = currentRoute();
    if (!route) return;

    if (!authorize(route)) return;

    showSection(route);

    if (route === "checkout" && Marea.checkout) {
      Marea.checkout.syncView();
    }

    if (route === "produto" && Marea.catalog && Marea.catalog.renderProduct) {
      Marea.catalog.renderProduct();
    }

    document.body.dataset.route = route;
    window.scrollTo(0, 0);
  }

  function navigate(route, options) {
    var target = String(route || "catalogo").replace(/^#/, "").replace(/^\//, "");
    var hash = "#" + target;

    if (window.location.hash === hash) {
      render();
      return;
    }

    if (options && options.replace && window.history && window.history.replaceState) {
      window.history.replaceState(null, "", hash);
      render();
      return;
    }

    window.location.hash = hash;
  }

  function init() {
    window.addEventListener("hashchange", render);
    render();
  }

  Marea.router = {
    init: init,
    render: render,
    navigate: navigate,
    consumeIntended: consumeIntended,
    clearIntended: clearIntended,
    currentRoute: currentRoute
  };
})(window.Marea);
