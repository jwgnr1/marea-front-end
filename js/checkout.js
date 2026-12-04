(function (Marea) {
  "use strict";

  const { store, ui } = Marea;
  let completed = false;
  let bound = false;

  function byId(id) {
    return document.getElementById(id);
  }

  function fieldValue(form, name) {
    const field = form.elements.namedItem(name);
    return field ? String(field.value || "").trim() : "";
  }

  function onlyDigits(value) {
    return String(value || "").replace(/\D/g, "");
  }

  function formatCep(value) {
    const digits = onlyDigits(value).slice(0, 8);
    return digits.length === 8 ? `${digits.slice(0, 5)}-${digits.slice(5)}` : digits;
  }

  function setError(input, message) {
    const field = input.closest(".field");
    const error = field && field.querySelector(`[data-error-for="${input.name}"]`);

    if (error) error.textContent = message;
    input.setAttribute("aria-invalid", message ? "true" : "false");

    return !message;
  }

  function setFormError(message) {
    const element = byId("checkout-form-error");
    if (element) element.textContent = message || "";
  }

  function clearErrors(form) {
    form.querySelectorAll("[data-error-for]").forEach((element) => {
      element.textContent = "";
    });

    form.querySelectorAll("[aria-invalid]").forEach((input) => {
      input.setAttribute("aria-invalid", "false");
    });

    setFormError("");
  }

  function isNewAddress() {
    const select = byId("checkout-address");
    return !select || !select.value;
  }

  function addressFieldsVisible() {
    return isNewAddress();
  }

  function selectedAddress(user) {
    const select = byId("checkout-address");
    if (!select || !select.value || !user) return null;

    const address = Marea.adminData.getAddress(user.id, Number(select.value));
    return address && address.ativo ? address : null;
  }

  function resetAddressFields() {
    const form = byId("checkout-form");
    if (!form) return;

    const user = Marea.session.getUser();

    ["postalCode", "number", "address", "complement", "district", "city", "state"].forEach(
      (name) => {
        const field = form.elements.namedItem(name);
        if (field) field.value = "";
      }
    );

    const name = form.elements.namedItem("name");
    if (name) name.value = user ? user.nome : "";

    const principal = form.elements.namedItem("principal");
    if (principal) principal.checked = false;
  }

  function fillAddressFields(address) {
    const form = byId("checkout-form");
    if (!form || !address) return;

    const values = {
      name: address.destinatario,
      postalCode: formatCep(address.cep),
      number: address.numero,
      address: address.logradouro,
      complement: address.complemento,
      district: address.bairro,
      city: address.cidade,
      state: address.uf
    };

    Object.keys(values).forEach((name) => {
      const field = form.elements.namedItem(name);
      if (field) field.value = values[name] || "";
    });

    const principal = form.elements.namedItem("principal");
    if (principal) principal.checked = false;
  }

  function toggleAddressFields() {
    const wrapper = byId("checkout-address-fields");
    if (!wrapper) return;

    wrapper.hidden = !addressFieldsVisible();

    const principal = byId("checkout-form") &&
      byId("checkout-form").elements.namedItem("principal");
    if (principal) principal.disabled = !addressFieldsVisible();
  }

  function refreshAddresses() {
    const select = byId("checkout-address");
    const note = byId("checkout-login-note");
    if (!select) return;

    const user = Marea.session.isAuthenticated() ? Marea.session.getUser() : null;
    const current = select.value;
    const addresses = user ? Marea.adminData.getAddresses(user.id).filter((address) => address.ativo) : [];

    select.innerHTML = '<option value="">Novo endereço</option>' +
      addresses.map((address) => {
        const label = (address.apelido || address.logradouro) +
          " — " + address.logradouro + ", " + address.numero +
          (address.principal ? " (principal)" : "");

        return `<option value="${address.id}">${label.replace(/[&<>"']/g, (char) => ({
          "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
        })[char])}</option>`;
      }).join("");

    const exists = addresses.some((address) => String(address.id) === String(current));

    if (exists) {
      select.value = current;
    } else {
      const principal = addresses.filter((address) => address.principal)[0] || addresses[0];
      select.value = principal ? String(principal.id) : "";
    }

    if (note) note.hidden = Boolean(user);

    const address = user && select.value
      ? Marea.adminData.getAddress(user.id, Number(select.value))
      : null;

    if (address) fillAddressFields(address);
    toggleAddressFields();
  }

  function onAddressChange() {
    const select = byId("checkout-address");
    const user = Marea.session.getUser();
    const address = user && select.value
      ? Marea.adminData.getAddress(user.id, Number(select.value))
      : null;

    if (address) {
      fillAddressFields(address);
    } else {
      resetAddressFields();
    }

    toggleAddressFields();
    setFormError("");
  }

  function validateAddressFields(form) {
    if (!addressFieldsVisible()) return true;

    let valid = true;

    form.querySelectorAll("input[required]").forEach((input) => {
      if (input.closest("[hidden]")) return;

      const hasValue = input.value.trim().length > 0;

      if (!setError(input, hasValue ? "" : "Preencha este campo.")) {
        valid = false;
      }
    });

    const cep = form.elements.namedItem("postalCode");
    if (cep && onlyDigits(cep.value).length !== 8) {
      setError(cep, "O CEP deve conter exatamente 8 números.");
      valid = false;
    }

    const state = form.elements.namedItem("state");
    if (state && !/^[A-Za-z]{2}$/.test(state.value.trim())) {
      setError(state, "Informe uma UF com 2 letras.");
      valid = false;
    }

    return valid;
  }

  function resolveStorefrontProduct() {
    const products = Marea.adminData.getProducts();
    return products.filter((product) => product.slug === "blusa-lara")[0] ||
      products.filter((product) => Number(product.id) === 1)[0] ||
      null;
  }

  function buildItems() {
    const product = resolveStorefrontProduct();

    return store.state.cart.map((item) => {
      if (item.variacaoId != null) {
        return {
          variacaoId: item.variacaoId,
          quantidade: item.quantity
        };
      }

      if (!product) {
        throw new Error("O produto da loja não está disponível no catálogo local.");
      }

      const size = item.tamanho || item.size;
      const variation = product.variacoes.filter((entry) => {
        return entry.ativo && entry.tamanho === size;
      })[0] || product.variacoes.filter((entry) => entry.tamanho === size)[0];

      if (!variation) {
        throw new Error(`Não há variação disponível para o tamanho ${size}.`);
      }

      return {
        variacaoId: variation.id,
        quantidade: item.quantity
      };
    });
  }

  function ensureAddress(form, user) {
    const saved = selectedAddress(user);
    if (saved) return saved;

    if (!validateAddressFields(form)) return null;

    return Marea.adminData.saveAddress(user.id, {
      destinatario: fieldValue(form, "name"),
      cep: onlyDigits(fieldValue(form, "postalCode")),
      logradouro: fieldValue(form, "address"),
      numero: fieldValue(form, "number"),
      complemento: fieldValue(form, "complement"),
      bairro: fieldValue(form, "district"),
      cidade: fieldValue(form, "city"),
      uf: fieldValue(form, "state"),
      principal: Boolean(form.elements.namedItem("principal").checked)
    });
  }

  function registerOrder(form, user) {
    const address = ensureAddress(form, user);
    if (!address) return null;

    const totals = store.getTotals();
    const payment = form.querySelector('input[name="payment"]:checked');

    return Marea.adminData.createOrder({
      usuarioId: user.id,
      enderecoId: address.id,
      itens: buildItems(),
      frete: totals.shipping,
      cupomCodigo: totals.couponValid ? totals.coupon : "",
      pagamento: payment ? payment.value : ""
    });
  }

  function showConfirmation(order) {
    completed = true;

    const content = byId("checkout-content");
    const confirmation = byId("order-confirmation");
    const title = byId("order-confirmation-title");
    const code = byId("order-confirmation-code");

    content.hidden = true;
    confirmation.hidden = false;

    if (code) {
      code.textContent = order
        ? `Pedido ${order.numero} registrado. Acompanhe o status em Minha conta.`
        : "";
    }

    if (title) title.focus();
  }

  function syncView() {
    if (store.state.cart.length > 0) {
      completed = false;
    }

    const content = byId("checkout-content");
    const confirmation = byId("order-confirmation");

    content.hidden = completed;
    confirmation.hidden = !completed;

    if (!completed) refreshAddresses();
  }

  function onSubmit(event) {
    event.preventDefault();

    const form = event.currentTarget;

    if (!Marea.session.isAuthenticated()) {
      setFormError("Entre na sua conta para finalizar o pedido.");
      ui.showToast("Entre na sua conta para finalizar o pedido.");
      Marea.router.navigate("login");
      return;
    }

    if (!store.state.cart.length) {
      ui.showToast("Seu carrinho está vazio");
      return;
    }

    clearErrors(form);

    if (!validateAddressFields(form)) {
      setFormError("Revise os dados de entrega.");
      return;
    }

    const user = Marea.session.getUser();

    if (addressFieldsVisible() && !selectedAddress(user) && !validateAddressFields(form)) {
      return;
    }

    try {
      const order = registerOrder(form, user);

      if (!order) return;

      showConfirmation(order);
      store.clearCart();
      form.reset();
      resetAddressFields();
      refreshAddresses();

      const couponInput = byId("coupon");
      if (couponInput) couponInput.value = "";
    } catch (erro) {
      setFormError(erro.message || "Não foi possível finalizar o pedido.");
      ui.showToast(erro.message || "Não foi possível finalizar o pedido.");
    }
  }

  function init() {
    const form = byId("checkout-form");
    const continueLink = byId("continue-shopping");
    const addressSelect = byId("checkout-address");

    if (!form || bound) return;

    bound = true;

    form.addEventListener("submit", onSubmit);

    form.addEventListener("input", (event) => {
      if (
        event.target.matches("input") &&
        event.target.getAttribute("aria-invalid") === "true"
      ) {
        setError(event.target, "");
        setFormError("");
      }
    });

    if (addressSelect) addressSelect.addEventListener("change", onAddressChange);

    if (continueLink) {
      continueLink.addEventListener("click", () => {
        completed = false;
        syncView();
      });
    }

    window.addEventListener("marea:session", () => {
      resetAddressFields();
      refreshAddresses();
    });

    if (Marea.adminData && Marea.adminData.subscribe) {
      Marea.adminData.subscribe((type) => {
        if (type === "addresses" || type === "storage") refreshAddresses();
      });
    }

    resetAddressFields();
    refreshAddresses();
  }

  Marea.checkout = { init, syncView };
})(window.Marea);
