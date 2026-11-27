(function (Marea) {
  "use strict";

  const { store, ui } = Marea;
  let completed = false;

  function setError(input, message) {
    const field = input.closest(".field");
    const error = field && field.querySelector(`[data-error-for="${input.name}"]`);

    if (error) error.textContent = message;
    input.setAttribute("aria-invalid", message ? "true" : "false");

    return !message;
  }

  function validate(form) {
    let valid = true;

    form.querySelectorAll("input[required]").forEach((input) => {
      const hasValue = input.value.trim().length > 0;

      if (!setError(input, hasValue ? "" : "Preencha este campo.")) {
        valid = false;
      }
    });

    return valid;
  }

  function showConfirmation() {
    completed = true;

    const content = document.querySelector("#checkout-content");
    const confirmation = document.querySelector("#order-confirmation");
    const title = document.querySelector("#order-confirmation-title");

    content.hidden = true;
    confirmation.hidden = false;

    if (title) title.focus();
  }

  function syncView() {
    // Se o usuário adicionou novos itens depois de concluir um pedido, volta
    // para o formulário em vez de mostrar a confirmação antiga.
    if (store.state.cart.length > 0) {
      completed = false;
    }

    const content = document.querySelector("#checkout-content");
    const confirmation = document.querySelector("#order-confirmation");

    content.hidden = completed;
    confirmation.hidden = !completed;
  }

  function init() {
    const form = document.querySelector("#checkout-form");
    const continueLink = document.querySelector("#continue-shopping");

    form.addEventListener("submit", (event) => {
      event.preventDefault();

      if (!store.state.cart.length) {
        ui.showToast("Seu carrinho está vazio");
        return;
      }

      if (!validate(form)) return;

      showConfirmation();
      store.clearCart();
      form.reset();

      const couponInput = document.querySelector("#coupon");
      if (couponInput) couponInput.value = "";
    });

    form.addEventListener("input", (event) => {
      if (
        event.target.matches("input[required]") &&
        event.target.getAttribute("aria-invalid") === "true"
      ) {
        setError(event.target, "");
      }
    });

    continueLink.addEventListener("click", () => {
      completed = false;
      syncView();
    });
  }

  Marea.checkout = { init, syncView };
})(window.Marea);
