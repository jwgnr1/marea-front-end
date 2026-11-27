(function (Marea) {
  "use strict";

  const { COUPONS, store, ui } = Marea;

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
      const { valid, code } = store.applyCoupon(input.value);
      const discount = Math.round((COUPONS[code] || 0) * 100);
      const exampleCode = Object.keys(COUPONS)[0];

      ui.showToast(
        valid
          ? `Cupom aplicado: ${discount}% de desconto`
          : `Cupom inválido. Tente ${exampleCode}`
      );
    });
  }

  Marea.cart = { init };
})(window.Marea);
