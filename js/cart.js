(function (Marea) {
  "use strict";

  const { store, ui } = Marea;

  function init() {
    const items = document.querySelector("#cart-items");
    const couponForm = document.querySelector("#coupon-form");

    items.addEventListener("click", (event) => {
      if (!(event.target instanceof Element)) return;

      const decreaseButton = event.target.closest("[data-decrease]");
      if (decreaseButton) {
        store.changeQuantity(Number(decreaseButton.dataset.decrease), -1);
        return;
      }

      const increaseButton = event.target.closest("[data-increase]");
      if (increaseButton) {
        store.changeQuantity(Number(increaseButton.dataset.increase), 1);
        return;
      }

      const removeButton = event.target.closest("[data-remove]");
      if (removeButton) {
        store.removeFromCart(Number(removeButton.dataset.remove));
      }
    });

    couponForm.addEventListener("submit", (event) => {
      event.preventDefault();

      const input = document.querySelector("#coupon");
      const result = store.applyCoupon(input.value);
      const note = document.querySelector("#coupon-note");

      if (note) {
        note.textContent = result.valid
          ? "Cupom " + result.code + " registrado. O desconto será calculado pela API ao finalizar o pedido."
          : (result.message || "Cupom inválido.");
      }

      if (result.valid) input.value = result.code;

      ui.showToast(
        result.valid
          ? "Cupom " + result.code + " será validado ao finalizar o pedido."
          : (result.message || "Cupom inválido.")
      );
    });
  }

  Marea.cart = { init };
})(window.Marea);
