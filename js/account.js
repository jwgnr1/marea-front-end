(function (Marea) {
  "use strict";

  var data = Marea.adminData;
  var session = Marea.session;
  var ui = Marea.ui;

  var STATUS_CLASS = {
    AGUARDANDO_PAGAMENTO: "admin-status--aguardando",
    PAGO: "admin-status--pago",
    EM_SEPARACAO: "admin-status--separacao",
    ENVIADO: "admin-status--enviado",
    ENTREGUE: "admin-status--entregue",
    CANCELADO: "admin-status--cancelado"
  };

  var PAYMENT_LABELS = {
    pix: "Pix",
    cartao: "Cartão",
    card: "Cartão",
    boleto: "Boleto"
  };

  var els = {};
  var initialized = false;
  var activeTab = "dados";
  var editingAddress = null;
  var openOrderId = null;
  var orderFilter = "";

  function byId(id) {
    return document.getElementById(id);
  }

  function escapeHTML(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (char) {
      return {
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
      }[char];
    });
  }

  function money(value) {
    return ui.formatBRL(Number(value) || 0);
  }

  function formatCep(value) {
    var digits = String(value || "").replace(/\D/g, "");
    return digits.length === 8 ? digits.slice(0, 5) + "-" + digits.slice(5) : digits;
  }

  function formatDate(value, withTime) {
    var date = new Date(value);
    if (!isFinite(date.getTime())) return "—";

    try {
      return new Intl.DateTimeFormat("pt-BR", withTime
        ? { dateStyle: "short", timeStyle: "short" }
        : { dateStyle: "short" }
      ).format(date);
    } catch (erro) {
      return date.toLocaleDateString("pt-BR");
    }
  }

  function statusLabel(status) {
    return data.ORDER_STATUS_LABELS[status] || status;
  }

  function statusBadge(status) {
    return '<span class="admin-status ' + (STATUS_CLASS[status] || "") + '">' +
      escapeHTML(statusLabel(status)) + "</span>";
  }

  function flagBadge(on, onLabel, offLabel) {
    return '<span class="admin-pill ' + (on ? "admin-pill--on" : "admin-pill--off") + '">' +
      (on ? onLabel : offLabel) + "</span>";
  }

  function toast(message) {
    ui.showToast(message);
  }

  function scrollTo(element) {
    if (element && element.scrollIntoView) {
      element.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  function focus(element) {
    if (!element) return;

    try {
      element.focus({ preventScroll: true });
    } catch (erro) {
      element.focus();
    }
  }

  /* Erros ------------------------------------------------------------------ */

  function errorEntry(elementId, inputId) {
    return { element: byId(elementId), input: inputId ? byId(inputId) : null };
  }

  function clearErrors(map) {
    Object.keys(map).forEach(function (key) {
      var entry = map[key];
      if (entry.element) entry.element.textContent = "";
      if (entry.input) entry.input.setAttribute("aria-invalid", "false");
    });
  }

  function showError(map, field, message) {
    var entry = map[field];

    if (!entry) {
      toast(message);
      return;
    }

    if (entry.element) entry.element.textContent = message || "";
    if (entry.input) entry.input.setAttribute("aria-invalid", message ? "true" : "false");
  }

  /* Cache ------------------------------------------------------------------ */

  function cacheElements() {
    els.root = byId("conta-modules");
    if (!els.root) return;

    els.tabs = Array.prototype.slice.call(els.root.querySelectorAll("[data-account-tab]"));
    els.panels = Array.prototype.slice.call(els.root.querySelectorAll("[data-account-panel]"));

    els.name = byId("conta-nome");
    els.email = byId("conta-email");
    els.profile = byId("conta-perfil");

    els.profileForm = byId("conta-dados-form");
    els.profileName = byId("conta-dados-nome");
    els.profileEmail = byId("conta-dados-email");
    els.profilePhone = byId("conta-dados-telefone");
    els.profileCpf = byId("conta-dados-cpf");

    els.profileErrors = {
      nome: errorEntry("conta-dados-nome-erro", "conta-dados-nome"),
      email: errorEntry("conta-dados-email-erro", "conta-dados-email")
    };

    els.passwordForm = byId("conta-senha-form");
    els.passwordCurrent = byId("conta-senha-atual");
    els.passwordNew = byId("conta-senha-nova");
    els.passwordConfirm = byId("conta-senha-confirmar");

    els.passwordErrors = {
      senhaAtual: errorEntry("conta-senha-atual-erro", "conta-senha-atual"),
      novaSenha: errorEntry("conta-senha-nova-erro", "conta-senha-nova"),
      confirmarSenha: errorEntry("conta-senha-confirmar-erro", "conta-senha-confirmar")
    };

    els.addressCount = byId("conta-enderecos-resumo");
    els.addressList = byId("conta-enderecos-lista");
    els.addressEmpty = byId("conta-enderecos-vazio");
    els.addressNew = byId("conta-endereco-new");
    els.addressEditor = byId("conta-endereco-editor");
    els.addressTitle = byId("conta-endereco-titulo");
    els.addressForm = byId("conta-endereco-form");
    els.addressId = byId("conta-endereco-id");
    els.addressNickname = byId("conta-endereco-apelido");
    els.addressRecipient = byId("conta-endereco-destinatario");
    els.addressCep = byId("conta-endereco-cep");
    els.addressNumber = byId("conta-endereco-numero");
    els.addressStreet = byId("conta-endereco-logradouro");
    els.addressComplement = byId("conta-endereco-complemento");
    els.addressDistrict = byId("conta-endereco-bairro");
    els.addressCity = byId("conta-endereco-cidade");
    els.addressState = byId("conta-endereco-uf");
    els.addressPrincipal = byId("conta-endereco-principal");
    els.addressCancel = byId("conta-endereco-cancelar");

    els.addressErrors = {
      destinatario: errorEntry("conta-endereco-destinatario-erro", "conta-endereco-destinatario"),
      cep: errorEntry("conta-endereco-cep-erro", "conta-endereco-cep"),
      numero: errorEntry("conta-endereco-numero-erro", "conta-endereco-numero"),
      logradouro: errorEntry("conta-endereco-logradouro-erro", "conta-endereco-logradouro"),
      bairro: errorEntry("conta-endereco-bairro-erro", "conta-endereco-bairro"),
      cidade: errorEntry("conta-endereco-cidade-erro", "conta-endereco-cidade"),
      uf: errorEntry("conta-endereco-uf-erro", "conta-endereco-uf")
    };

    els.orderFilter = byId("conta-pedidos-status");
    els.orderCount = byId("conta-pedidos-resumo");
    els.orderList = byId("conta-pedidos-lista");
    els.orderEmpty = byId("conta-pedidos-vazio");
    els.orderDetail = byId("conta-pedido-detalhe");
    els.orderTitle = byId("conta-pedido-titulo");
    els.orderContent = byId("conta-pedido-conteudo");
    els.orderClose = byId("conta-pedido-fechar");
  }

  /* Abas ------------------------------------------------------------------- */

  function setTab(name) {
    activeTab = name;

    els.tabs.forEach(function (tab) {
      var selected = tab.getAttribute("data-account-tab") === name;
      tab.setAttribute("aria-selected", String(selected));
      tab.classList.toggle("is-active", selected);
    });

    els.panels.forEach(function (panel) {
      panel.hidden = panel.getAttribute("data-account-panel") !== name;
    });
  }

  /* Dados pessoais --------------------------------------------------------- */

  function renderProfile() {
    var user = session.getUser();
    if (!user) return;

    if (els.name) {
      els.name.textContent = "Olá, " + String(user.nome || "").split(/\s+/)[0] + "!";
    }
    if (els.email) els.email.textContent = user.email || "—";
    if (els.profile) {
      els.profile.textContent = data.PROFILE_LABELS[user.tipoPerfil] || user.tipoPerfil;
    }

    els.profileName.value = user.nome || "";
    els.profileEmail.value = user.email || "";
    els.profilePhone.value = user.telefone || "";
    els.profileCpf.value = user.cpf || "";
  }

  function onProfileSubmit(event) {
    event.preventDefault();
    clearErrors(els.profileErrors);

    var user = session.getUser();
    if (!user) return;

    try {
      data.updateUser(user.id, {
        nome: els.profileName.value,
        email: els.profileEmail.value,
        telefone: els.profilePhone.value
      });

      renderProfile();
      toast("Dados atualizados.");
    } catch (erro) {
      showError(els.profileErrors, erro.field, erro.message || "Não foi possível salvar os dados.");
    }
  }

  function onPasswordSubmit(event) {
    event.preventDefault();
    clearErrors(els.passwordErrors);

    var user = session.getUser();
    if (!user) return;

    try {
      session.changePassword(
        user.id,
        els.passwordCurrent.value,
        els.passwordNew.value,
        els.passwordConfirm.value
      );

      els.passwordForm.reset();
      toast("Senha alterada.");
    } catch (erro) {
      showError(els.passwordErrors, erro.field, erro.message || "Não foi possível alterar a senha.");
    }
  }

  /* Endereços -------------------------------------------------------------- */

  function addressCard(address) {
    var title = address.apelido || address.destinatario || "Endereço";
    var line2 = address.logradouro + ", " + address.numero +
      (address.complemento ? " — " + address.complemento : "");
    var line3 = address.bairro + " · " + address.cidade + "/" + address.uf;

    return '<article class="account-address' + (address.principal ? " account-address--principal" : "") + '">' +
      '<div class="account-address__head">' +
        "<strong>" + escapeHTML(title) + "</strong>" +
        '<div class="admin-table__badges">' +
          (address.principal ? flagBadge(true, "Principal", "") : "") +
          flagBadge(address.ativo, "Ativo", "Inativo") +
        "</div>" +
      "</div>" +
      '<p class="account-address__recipient">' + escapeHTML(address.destinatario) + "</p>" +
      "<p>" + escapeHTML(line2) + "<br>" + escapeHTML(line3) +
        "<br><span class=\"muted\">CEP " + escapeHTML(formatCep(address.cep)) + "</span></p>" +
      '<div class="admin-table__actions">' +
        '<button type="button" class="button button--ghost button--small" data-address-action="edit" data-address-id="' + address.id + '">Editar</button>' +
        (address.ativo && !address.principal
          ? '<button type="button" class="button button--ghost button--small" data-address-action="principal" data-address-id="' + address.id + '">Tornar principal</button>'
          : "") +
        '<button type="button" class="button button--ghost button--small" data-address-action="toggle" data-address-id="' + address.id + '">' +
          (address.ativo ? "Desativar" : "Ativar") +
        "</button>" +
        '<button type="button" class="button button--ghost button--small admin-danger" data-address-action="delete" data-address-id="' + address.id + '">Excluir</button>' +
      "</div>" +
    "</article>";
  }

  function renderAddresses() {
    if (!els.addressList || !els.addressCount) return;

    var user = session.getUser();
    var addresses = user ? data.getAddresses(user.id) : [];

    els.addressCount.textContent = addresses.length + " endereços";
    els.addressEmpty.hidden = addresses.length > 0;
    els.addressList.innerHTML = addresses.map(addressCard).join("");
  }

  function openAddress(id) {
    var user = session.getUser();
    var address = id != null && user ? data.getAddress(user.id, id) : null;

    editingAddress = address ? address.id : null;
    els.addressForm.reset();
    clearErrors(els.addressErrors);

    els.addressId.value = address ? address.id : "";
    els.addressTitle.textContent = address ? "Editar endereço" : "Novo endereço";
    els.addressNickname.value = address ? address.apelido : "";
    els.addressRecipient.value = address ? address.destinatario : (user ? user.nome : "");
    els.addressCep.value = address ? formatCep(address.cep) : "";
    els.addressNumber.value = address ? address.numero : "";
    els.addressStreet.value = address ? address.logradouro : "";
    els.addressComplement.value = address ? address.complemento : "";
    els.addressDistrict.value = address ? address.bairro : "";
    els.addressCity.value = address ? address.cidade : "";
    els.addressState.value = address ? address.uf : "";
    els.addressPrincipal.checked = address ? address.principal : false;

    els.addressEditor.hidden = false;
    focus(els.addressRecipient);
    scrollTo(els.addressEditor);
  }

  function closeAddress() {
    if (!els.addressEditor) return;

    editingAddress = null;
    els.addressEditor.hidden = true;
    els.addressForm.reset();
    clearErrors(els.addressErrors);
  }

  function onAddressSubmit(event) {
    event.preventDefault();
    clearErrors(els.addressErrors);

    var user = session.getUser();
    if (!user) return;

    try {
      data.saveAddress(user.id, {
        id: els.addressId.value ? Number(els.addressId.value) : null,
        apelido: els.addressNickname.value,
        destinatario: els.addressRecipient.value,
        cep: els.addressCep.value,
        numero: els.addressNumber.value,
        logradouro: els.addressStreet.value,
        complemento: els.addressComplement.value,
        bairro: els.addressDistrict.value,
        cidade: els.addressCity.value,
        uf: els.addressState.value,
        principal: els.addressPrincipal.checked
      });

      var wasEditing = Boolean(editingAddress);
      closeAddress();
      renderAddresses();
      toast(wasEditing ? "Endereço atualizado." : "Endereço criado.");
    } catch (erro) {
      showError(els.addressErrors, erro.field, erro.message || "Não foi possível salvar o endereço.");
    }
  }

  function onAddressListClick(event) {
    var button = event.target.closest("[data-address-action]");
    if (!button) return;

    var user = session.getUser();
    if (!user) return;

    var id = Number(button.getAttribute("data-address-id"));
    var action = button.getAttribute("data-address-action");

    if (action === "edit") {
      openAddress(id);
      return;
    }

    try {
      if (action === "principal") {
        data.setPrincipalAddress(user.id, id);
        toast("Endereço definido como principal.");
      }

      if (action === "toggle") {
        var address = data.getAddress(user.id, id);
        if (!address) return;

        data.setAddressActive(user.id, id, !address.ativo);
        toast(address.ativo ? "Endereço desativado." : "Endereço ativado.");
      }

      if (action === "delete") {
        var target = data.getAddress(user.id, id);
        if (!target) return;

        if (!window.confirm('Excluir o endereço "' + (target.apelido || target.destinatario) + '"?')) {
          return;
        }

        var result = data.deleteAddress(user.id, id);

        if (!result.ok) {
          toast(result.reason);
          return;
        }

        if (editingAddress === id) closeAddress();
        toast("Endereço excluído.");
      }
    } catch (erro) {
      toast(erro.message || "Não foi possível alterar o endereço.");
    }
  }

  /* Pedidos ---------------------------------------------------------------- */

  function fillOrderFilter() {
    if (!els.orderFilter) return;

    els.orderFilter.innerHTML = '<option value="">Todos os status</option>' +
      data.ORDER_STATUS.map(function (status) {
        return '<option value="' + status + '">' + escapeHTML(statusLabel(status)) + "</option>";
      }).join("");

    els.orderFilter.value = orderFilter;
  }

  function orderRow(order) {
    return "<tr>" +
      "<td><strong>" + escapeHTML(order.numero) + "</strong></td>" +
      "<td>" + formatDate(order.criadoEm) + "</td>" +
      "<td>" + money(order.total) + "</td>" +
      '<td><div class="admin-status-cell">' + statusBadge(order.status) + "</div></td>" +
      '<td><div class="admin-table__actions">' +
        '<button type="button" class="button button--ghost button--small" data-account-order="view" data-order-id="' + order.id + '">Detalhes</button>' +
      "</div></td>" +
    "</tr>";
  }

  function renderOrders() {
    if (!els.orderList || !session.getUser()) return;

    fillOrderFilter();

    var user = session.getUser();
    var all = data.getOrdersByUser(user.id);
    var list = all.filter(function (order) {
      return !orderFilter || order.status === orderFilter;
    });

    els.orderCount.textContent = list.length + " de " + all.length + " pedidos";
    els.orderEmpty.hidden = list.length > 0;
    els.orderList.innerHTML = list.map(orderRow).join("");
  }

  function renderOrderDetail() {
    if (!els.orderDetail) return;

    var user = session.getUser();
    var order = openOrderId != null && user
      ? data.getOrderForUser(user.id, openOrderId)
      : null;

    if (!order) {
      openOrderId = null;
      els.orderDetail.hidden = true;
      return;
    }

    var delivery = order.enderecoEntrega || {};
    var items = order.itens.map(function (item) {
      return '<div class="admin-order__item">' +
        "<span>" + item.quantidade + "× " + escapeHTML(item.nome) +
        (item.tamanho ? " (" + escapeHTML(item.tamanho) + ")" : "") +
        (item.sku ? ' <span class="muted">' + escapeHTML(item.sku) + "</span>" : "") + "</span>" +
        "<strong>" + money(item.preco * item.quantidade) + "</strong>" +
      "</div>";
    }).join("");

    var address = delivery.logradouro
      ? escapeHTML(delivery.logradouro) + ", " + escapeHTML(delivery.numero) +
        (delivery.complemento ? " — " + escapeHTML(delivery.complemento) : "") +
        "<br>" + escapeHTML(delivery.bairro) + " · " + escapeHTML(delivery.cidade) + "/" + escapeHTML(delivery.uf) +
        "<br><span class=\"muted\">CEP " + escapeHTML(formatCep(delivery.cep)) + "</span>"
      : "—";

    els.orderTitle.textContent = "Pedido " + order.numero;

    els.orderContent.innerHTML =
      '<div class="admin-order__grid">' +
        "<div><h3>Entrega</h3><p>" + escapeHTML(delivery.destinatario || order.clienteNome) +
          "<br>" + address + "</p></div>" +
        "<div><h3>Pagamento</h3><p>" +
          escapeHTML(PAYMENT_LABELS[order.pagamento] || order.pagamento || "—") +
          '<br><span class="muted">Criado em ' + formatDate(order.criadoEm, true) + "</span></p></div>" +
        "<div><h3>Status</h3><p>" + statusBadge(order.status) + "</p></div>" +
        "<div><h3>Rastreio</h3><p>" +
          (order.codigoRastreio ? escapeHTML(order.codigoRastreio) : "Ainda não informado") +
        "</p></div>" +
      "</div>" +
      "<h3>Itens</h3>" +
      '<div class="admin-order__items">' + items + "</div>" +
      '<div class="admin-order__totals">' +
        '<div class="summary-row"><span>Subtotal</span><span>' + money(order.subtotal) + "</span></div>" +
        '<div class="summary-row"><span>Frete</span><span>' + (order.frete ? money(order.frete) : "Grátis") + "</span></div>" +
        '<div class="summary-row"><span>Desconto' +
          (order.cupomCodigo ? ' <span class="muted">(' + escapeHTML(order.cupomCodigo) + ")</span>" : "") +
          "</span><span>" + (order.desconto ? "− " + money(order.desconto) : "—") + "</span></div>" +
        '<div class="summary-row summary-row--total"><span>Total</span><span>' + money(order.total) + "</span></div>" +
      "</div>";

    els.orderDetail.hidden = false;
  }

  function openOrder(id) {
    openOrderId = Number(id);
    renderOrderDetail();
    scrollTo(els.orderDetail);
  }

  function closeOrder() {
    openOrderId = null;
    if (els.orderDetail) els.orderDetail.hidden = true;
  }

  /* Eventos ---------------------------------------------------------------- */

  function bind() {
    els.tabs.forEach(function (tab) {
      tab.addEventListener("click", function () {
        setTab(tab.getAttribute("data-account-tab"));
      });
    });

    els.profileForm.addEventListener("submit", onProfileSubmit);
    els.passwordForm.addEventListener("submit", onPasswordSubmit);

    els.addressNew.addEventListener("click", function () {
      openAddress(null);
    });
    els.addressForm.addEventListener("submit", onAddressSubmit);
    els.addressCancel.addEventListener("click", closeAddress);
    els.addressList.addEventListener("click", onAddressListClick);

    els.orderFilter.addEventListener("change", function () {
      orderFilter = els.orderFilter.value;
      renderOrders();
    });

    els.orderList.addEventListener("click", function (event) {
      var button = event.target.closest("[data-account-order]");
      if (button) openOrder(button.getAttribute("data-order-id"));
    });

    els.orderClose.addEventListener("click", closeOrder);

    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && openOrderId != null) closeOrder();
    });
  }

  function renderAll() {
    if (!initialized) return;

    renderAddresses();
    renderOrders();
    renderOrderDetail();
  }

  function init() {
    if (initialized || !session.isAuthenticated()) return;
    if (!byId("conta-modules")) return;

    cacheElements();
    if (!els.root) return;

    initialized = true;
    renderProfile();
    bind();
    setTab(activeTab);
    renderAll();

    if (data && data.subscribe) {
      data.subscribe(function (type) {
        renderAll();

        if (type === "storage" || type === "users") {
          renderProfile();
        }
      });
    }
  }

  window.addEventListener("marea:session", function () {
    if (session.isAuthenticated()) {
      init();
      if (initialized) {
        renderProfile();
        renderAddresses();
        renderOrders();
        renderOrderDetail();
      }
    } else {
      initialized = false;
      openOrderId = null;
      editingAddress = null;
    }
  });

  init();
})(window.Marea);
