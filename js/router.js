(function (Marea) {
  "use strict";

  var ROUTES = ["catalogo", "produto", "carrinho", "checkout", "login", "conta", "admin"];
  var SECTIONS = ROUTES.concat(["acesso-negado"]);
  var ROUTE_GUARDS = {
    conta: "auth",
    admin: "admin"
  };

  var intendedRoute = null;
  var currentParam = "";

  function parse() {
    var hash = String(window.location.hash || "").replace(/^#\/?/, "");

    if (!hash) return { route: "catalogo", param: "" };

    var parts = hash.split("/");
    var route = parts[0];

    if (route === "produto") {
      return {
        route: "produto",
        param: parts.length > 1 ? decodeURIComponent(parts.slice(1).join("/")) : ""
      };
    }

    return {
      route: ROUTES.indexOf(route) >= 0 ? route : null,
      param: ""
    };
  }

  function currentRoute() {
    return parse().route;
  }

  function currentParamValue() {
    return parse().param;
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
    var parsed = parse();
    var route = parsed.route;

    if (!route) return;

    if (!authorize(route)) return;

    currentParam = parsed.param;
    showSection(route);

    if (route === "checkout" && Marea.checkout) {
      Marea.checkout.syncView();
    }

    if (route === "produto" && Marea.catalog) {
      if (Marea.catalog.openFromRoute) {
        Marea.catalog.openFromRoute(currentParam);
      } else if (Marea.catalog.renderProduct) {
        Marea.catalog.renderProduct();
      }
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
    currentRoute: currentRoute,
    currentParam: currentParamValue
  };
})(window.Marea);
