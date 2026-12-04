(function (Marea) {
  "use strict";

  var store = Marea.store;
  var ui = Marea.ui;
  var session = Marea.session;
  var data = Marea.adminData;

  var completed = false;
  var bound = false;
  var loadingAddresses = null;
  var loadedFor = null;

  function byId(id) {
    return document.getElementById(id);
  }

  function fieldValue(form, name) {
    var field = form.elements.namedItem(name);
    return field ? String(field.value || "").trim() : "";
  }

  function onlyDigits(value) {
    return String(value || "").replace(/\D/g, "");
  }

  function formatCep(value) {
    var digits = onlyDigits(value).slice(0, 8);
    return digits.length === 8 ? digits.slice(0, 5) + "-" + digits.slice(5) : digits;
  }

  function setError(input, message) {
    var field = input.closest(".field");
    var error = field && field.querySelector('[data-error-for="' + input.name + '"]');

    if (error) error.textContent = message;
    input.setAttribute("aria-invalid", message ? "true" : "false");

    return !message;
  }

  function setFormError(message) {
    var element = byId("checkout-form-error");
    if (element) element.textContent = message || "";
  }

  function clearErrors(form) {
    form.querySelectorAll("[data-error-for]").forEach(function (element) {
      element.textContent = "";
    });

    form.querySelectorAll("[aria-invalid]").forEach(function (input) {
      input.setAttribute("aria-invalid", "false");
    });

    setFormError("");
  }

  function isNewAddress() {
    var select = byId("checkout-address");
    return !select || !select.value;
  }

  function addressFieldsVisible() {
    return isNewAddress();
  }

  function selectedAddress(user) {
    var select = byId("checkout-address");
    if (!select || !select.value || !user) return null;

    var address = data.getAddress(user.id, Number(select.value));
    return address && address.ativo ? address : null;
  }

  function resetAddressFields() {
    var form = byId("checkout-form");
    if (!form) return;

    var user = session.getUser();

    ["postalCode", "number", "address", "complement", "district", "city", "state"].forEach(
      function (name) {
        var field = form.elements.namedItem(name);
        if (field) field.value = "";
      }
    );

    var name = form.elements.namedItem("name");
    if (name) name.value = user ? user.nome : "";

    var principal = form.elements.namedItem("principal");
    if (principal) principal.checked = false;
  }

  function fillAddressFields(address) {
    var form = byId("checkout-form");
    if (!form || !address) return;

    var values = {
      name: address.destinatario,
      postalCode: formatCep(address.cep),
      number: address.numero,
      address: address.logradouro,
      complement: address.complemento,
      district: address.bairro,
      city: address.cidade,
      state: address.uf
    };

    Object.keys(values).forEach(function (name) {
      var field = form.elements.namedItem(name);
      if (field) field.value = values[name] || "";
    });

    var principal = form.elements.namedItem("principal");
    if (principal) principal.checked = false;
  }

  function toggleAddressFields() {
    var wrapper = byId("checkout-address-fields");
    if (!wrapper) return;

    wrapper.hidden = !addressFieldsVisible();

    var form = byId("checkout-form");
    var principal = form && form.elements.namedItem("principal");
    if (principal) principal.disabled = !addressFieldsVisible();
  }

  function populateAddressSelect(addresses, current) {
    var select = byId("checkout-address");
    if (!select) return null;

    select.innerHTML = '<option value="">Novo endereço</option>' +
      addresses.map(function (address) {
        var label = (address.apelido || address.destinatario || "Endereço") +
          " — " + address.logradouro + ", " + address.numero +
          (address.principal ? " (principal)" : "");

        return '<option value="' + address.id + '">' + ui.escapeHTML(label) + "</option>";
      }).join("");

    var exists = addresses.some(function (address) {
      return String(address.id) === String(current);
    });

    if (exists) {
      select.value = current;
    } else {
      var principal = addresses.filter(function (address) {
        return address.principal;
      })[0] || addresses[0];

      select.value = principal ? String(principal.id) : "";
    }

    return select.value;
  }

  function refreshAddresses() {
    var select = byId("checkout-address");
    if (!select) return Promise.resolve();

    var user = session.isAuthenticated() ? session.getUser() : null;
    var note = byId("checkout-login-note");
    if (note) note.hidden = Boolean(user);

    if (!user) {
      loadedFor = null;
      populateAddressSelect([], "");
      resetAddressFields();
      toggleAddressFields();
      return Promise.resolve();
    }

    if (loadedFor === user.id && !loadingAddresses) {
      var current = select.value;
      select.value = populateAddressSelect(data.getAddresses(user.id).filter(function (address) {
        return address.ativo;
      }), current);

      var address = select.value ? data.getAddress(user.id, Number(select.value)) : null;
      if (address) fillAddressFields(address);
      else resetAddressFields();

      toggleAddressFields();
      return Promise.resolve();
    }

    if (loadingAddresses) return loadingAddresses;

    var currentValue = select.value;

    loadingAddresses = data.loadAddresses(user.id).then(function (addresses) {
      loadedFor = user.id;
      var active = addresses.filter(function (address) {
        return address.ativo;
      });

      select.value = populateAddressSelect(active, currentValue);

      var address = select.value ? data.getAddress(user.id, Number(select.value)) : null;
      if (address) fillAddressFields(address);
      else resetAddressFields();

      toggleAddressFields();
    }).catch(function (erro) {
      setFormError(erro.message || "Não foi possível carregar seus endereços.");
    }).finally(function () {
      loadingAddresses = null;
    });

    return loadingAddresses;
  }

  function onAddressChange() {
    var select = byId("checkout-address");
    var user = session.getUser();
    var address = user && select.value
      ? data.getAddress(user.id, Number(select.value))
      : null;

    if (address) fillAddressFields(address);
    else resetAddressFields();

    toggleAddressFields();
    setFormError("");
  }

  function validateAddressFields(form) {
    if (!addressFieldsVisible()) return true;

    var valid = true;

    form.querySelectorAll("input[required]").forEach(function (input) {
      if (input.closest("[hidden]")) return;

      var hasValue = input.value.trim().length > 0;

      if (!setError(input, hasValue ? "" : "Preencha este campo.")) {
        valid = false;
      }
    });

    var cep = form.elements.namedItem("postalCode");
    if (cep && onlyDigits(cep.value).length !== 8) {
      setError(cep, "O CEP deve conter exatamente 8 números.");
      valid = false;
    }

    var state = form.elements.namedItem("state");
    if (state && !/^[A-Za-z]{2}$/.test(state.value.trim())) {
      setError(state, "Informe uma UF com 2 letras.");
      valid = false;
    }

    return valid;
  }

  function buildItems() {
    return store.state.cart.map(function (item) {
      if (item.variacaoId == null) {
        throw new Error("Um item do carrinho não tem variação válida. Remova e adicione novamente.");
      }

      return {
        variacaoId: Number(item.variacaoId),
        quantidade: item.quantity
      };
    });
  }

  function ensureAddress(form, user) {
    var saved = selectedAddress(user);
    if (saved) return Promise.resolve(saved);

    if (!validateAddressFields(form)) return Promise.resolve(null);

    var principal = form.elements.namedItem("principal");

    return data.saveAddress(user.id, {
      destinatario: fieldValue(form, "name"),
      cep: onlyDigits(fieldValue(form, "postalCode")),
      logradouro: fieldValue(form, "address"),
      numero: fieldValue(form, "number"),
      complemento: fieldValue(form, "complement"),
      bairro: fieldValue(form, "district"),
      cidade: fieldValue(form, "city"),
      uf: fieldValue(form, "state"),
      principal: Boolean(principal && principal.checked)
    }).then(function (address) {
      loadedFor = user.id;
      populateAddressSelect(
        data.getAddresses(user.id).filter(function (entry) {
          return entry.ativo;
        }),
        address.id
      );
      toggleAddressFields();
      return address;
    });
  }

  function minimumMessage(totals) {
    var minimumItems = data.PEDIDO_MINIMO_ITENS;
    var minimumValue = data.PEDIDO_MINIMO_VALOR;

    if (totals.itemCount >= minimumItems || totals.subtotal >= minimumValue) return "";

    return "O pedido mínimo é de " + minimumItems + " peças ou " +
      ui.formatBRL(minimumValue) + " em produtos. Adicione mais itens para continuar.";
  }

  function whatsappLink(order) {
    var phone = (Marea.config && Marea.config.whatsappPhone) || "";
    if (!phone) return "";

    var items = store.state.cart.map(function (item) {
      return "• " + item.quantity + "x " + item.produtoNome +
        (item.tamanho ? " (" + item.tamanho + ")" : "");
    });

    var text = "Olá! Acabei de fazer o pedido #" + order.id + " na Maréa.\n" +
      items.join("\n") + "\nTotal: " + ui.formatBRL(order.total) +
      "\nGostaria de combinar o pagamento.";

    return "https://wa.me/" + phone + "?text=" + encodeURIComponent(text);
  }

  function showConfirmation(order) {
    completed = true;

    var content = byId("checkout-content");
    var confirmation = byId("order-confirmation");
    var title = byId("order-confirmation-title");
    var code = byId("order-confirmation-code");
    var whatsapp = byId("order-confirmation-whatsapp");

    if (content) content.hidden = true;
    if (confirmation) confirmation.hidden = false;

    if (code) {
      code.textContent = "Pedido #" + order.id + " registrado. Total: " +
        ui.formatBRL(order.total) + ". Acompanhe o status em Minha conta.";
    }

    if (whatsapp) {
      var link = whatsappLink(order);
      whatsapp.innerHTML = link
        ? '<a class="button" href="' + link + '" target="_blank" rel="noopener noreferrer">' +
            "Combinar pagamento pelo WhatsApp</a>"
        : "";
    }

    if (title) title.focus();
  }

  function syncView() {
    if (store.state.cart.length > 0) completed = false;

    var content = byId("checkout-content");
    var confirmation = byId("order-confirmation");

    if (content) content.hidden = completed;
    if (confirmation) confirmation.hidden = !completed;

    if (!completed) return refreshAddresses();
    return Promise.resolve();
  }

  function createOrder(form, user, skipCoupon) {
    var totals = store.getTotals();

    return ensureAddress(form, user).then(function (address) {
      if (!address) return null;

      return data.createOrder({
        usuarioId: user.id,
        enderecoId: address.id,
        itens: buildItems(),
        frete: totals.shipping,
        cupomCodigo: skipCoupon ? "" : (totals.couponValid ? totals.coupon : "")
      });
    });
  }

  function onSubmit(event) {
    event.preventDefault();

    var form = event.currentTarget;
    var submit = form.querySelector('button[type="submit"]');
    var originalLabel = submit ? submit.textContent : "";

    if (!session.isAuthenticated()) {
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

    var minimum = minimumMessage(store.getTotals());
    if (minimum) {
      setFormError(minimum);
      ui.showToast(minimum);
      return;
    }

    if (!validateAddressFields(form)) {
      setFormError("Revise os dados de entrega.");
      return;
    }

    var user = session.getUser();

    if (submit) {
      submit.disabled = true;
      submit.textContent = "Enviando…";
    }

    createOrder(form, user, false).then(function (order) {
      if (!order) return null;
      showConfirmation(order);
      store.clearCart();
      form.reset();
      resetAddressFields();
      return refreshAddresses();
    }).catch(function (erro) {
      var message = erro.message || "Não foi possível finalizar o pedido.";
      var coupon = store.getTotals().coupon;
      var couponRejected = Boolean(coupon) && (
        /cupom/i.test(message) ||
        erro.field === "cupomCodigo" ||
        Boolean(erro.fields && erro.fields.cupomCodigo)
      );

      if (couponRejected) {
        var remove = window.confirm(
          "O cupom " + coupon + " foi recusado pela API (" + message + ").\n\n" +
          "Deseja remover o cupom e tentar novamente?"
        );

        if (remove) {
          store.clearCoupon();
          var couponInput = byId("coupon");
          if (couponInput) couponInput.value = "";

          return createOrder(form, user, true).then(function (order) {
            if (!order) return;
            showConfirmation(order);
            store.clearCart();
            form.reset();
            resetAddressFields();
            return refreshAddresses();
          });
        }
      }

      throw erro;
    }).catch(function (erro) {
      var message = erro.message || "Não foi possível finalizar o pedido.";
      setFormError(message);
      ui.showToast(message);
    }).finally(function () {
      if (submit) {
        submit.disabled = false;
        submit.textContent = originalLabel;
      }
    });
  }

  function init() {
    var form = byId("checkout-form");
    var continueLink = byId("continue-shopping");
    var addressSelect = byId("checkout-address");

    if (!form || bound) return;

    bound = true;

    form.addEventListener("submit", onSubmit);

    form.addEventListener("input", function (event) {
      if (
        event.target.matches("input") &&
        event.target.getAttribute("aria-invalid") === "true"
      ) {
        setError(event.target, "");
        setFormError("");
      }
    });

    var cep = form.elements.namedItem("postalCode");
    if (cep) {
      cep.addEventListener("blur", function () {
        cep.value = formatCep(cep.value);
      });
    }

    if (addressSelect) addressSelect.addEventListener("change", onAddressChange);

    if (continueLink) {
      continueLink.addEventListener("click", function () {
        completed = false;
        syncView();
      });
    }

    window.addEventListener("marea:session", function () {
      loadedFor = null;
      resetAddressFields();
      refreshAddresses();
    });

    resetAddressFields();
    refreshAddresses();
  }

  Marea.checkout = { init: init, syncView: syncView };
})(window.Marea);
