(function (Marea) {
  "use strict";

  const { store, ui, search, catalog, cart, checkout, auth, router, session } = Marea;

  store.subscribe((type) => {
    if (type === "cart" || type === "coupon") {
      ui.renderCart();
    }
  });

  function headerElements() {
    return {
      loginLink: document.querySelector("#login-link"),
      menu: document.querySelector("#account-menu"),
      toggle: document.querySelector("#account-toggle"),
      panel: document.querySelector("#account-panel"),
      label: document.querySelector("#account-label"),
      name: document.querySelector("#account-name"),
      email: document.querySelector("#account-email"),
      adminLink: document.querySelector("#admin-link")
    };
  }

  function closeAccountMenu() {
    const { toggle, panel } = headerElements();
    if (panel) panel.hidden = true;
    if (toggle) toggle.setAttribute("aria-expanded", "false");
  }

  function updateHeader() {
    const { loginLink, menu, label, name, email, adminLink } = headerElements();
    const user = session.getUser();
    const contaNome = document.querySelector("#conta-nome");
    const contaEmail = document.querySelector("#conta-email");
    const contaPerfil = document.querySelector("#conta-perfil");
    const adminNome = document.querySelector("#admin-nome");
    const whatsapp = document.querySelector("#header-whatsapp");

    if (whatsapp && Marea.config && Marea.config.whatsappPhone) {
      whatsapp.href = "https://wa.me/" + Marea.config.whatsappPhone;
    }

    // O link "Login" original continua no header para visitantes. O menu de
    // conta é um acréscimo exibido somente quando há sessão ativa.
    if (loginLink) loginLink.hidden = Boolean(user);
    if (menu) menu.hidden = !user;
    if (label) label.textContent = user ? session.displayName() : "Conta";
    if (name) name.textContent = user ? user.nome : "Minha conta";
    if (email) email.textContent = user ? user.email : "";
    if (adminLink) adminLink.hidden = !session.isAdmin();

    if (contaNome) contaNome.textContent = user ? `Olá, ${session.displayName()}!` : "Olá!";
    if (contaEmail) contaEmail.textContent = user ? user.email : "—";
    if (contaPerfil) {
      contaPerfil.textContent = user
        ? (user.tipoPerfil === "ADMIN" ? "Administradora" : "Cliente")
        : "—";
    }
    if (adminNome) adminNome.textContent = user ? user.nome : "administradora";

    if (!user) closeAccountMenu();
  }

  function bindHeader() {
    const { menu, toggle, panel } = headerElements();
    if (!toggle || !panel) return;

    toggle.addEventListener("click", () => {
      if (!session.isAuthenticated()) {
        router.navigate("login");
        return;
      }

      const willOpen = panel.hidden;
      panel.hidden = !willOpen;
      toggle.setAttribute("aria-expanded", String(willOpen));
    });

    panel.querySelectorAll("a").forEach((link) => {
      link.addEventListener("click", closeAccountMenu);
    });

    document.addEventListener("click", (event) => {
      if (menu && !menu.contains(event.target)) closeAccountMenu();
    });

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") closeAccountMenu();
    });

    document.querySelectorAll("[data-logout]").forEach((button) => {
      button.addEventListener("click", () => {
        session.logout();
        closeAccountMenu();
        ui.showToast("Você saiu da conta.");
        router.navigate("catalogo");
      });
    });
  }

  function syncAdminTheme() {
    if (Marea.theme && typeof Marea.theme.initAdmin === "function") {
      Marea.theme.initAdmin();
    }
  }

  window.addEventListener("marea:session", (event) => {
    updateHeader();
    syncAdminTheme();

    if (event.detail && event.detail.type === "expired") {
      ui.showToast("Sua sessão expirou. Entre novamente.");
      router.navigate("login");
    }
  });

  search.init();
  catalog.init();
  cart.init();
  checkout.init();
  auth.init();

  updateHeader();
  bindHeader();
  syncAdminTheme();

  ui.renderCatalog();
  ui.renderProduct();
  ui.renderCart();

  router.init();

  // Revalida o token salvo em segundo plano. Se ele tiver expirado, o
  // listener de sessão cuida do redirecionamento.
  if (session && typeof session.bootstrap === "function") {
    session.bootstrap().then(function (user) {
      if (user) updateHeader();
    }).catch(function () {
      /* A sessão local já foi limpa pelo próprio session.bootstrap. */
    });
  }
})(window.Marea);
