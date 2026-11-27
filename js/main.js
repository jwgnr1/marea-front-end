(function (Marea) {
  "use strict";

  const { store, ui, search, catalog, cart, checkout, auth, router } = Marea;

  store.subscribe((type) => {
    if (type === "cart" || type === "coupon") {
      ui.renderCart();
    }
  });

  search.init();
  catalog.init();
  cart.init();
  checkout.init();
  auth.init();

  ui.renderCatalog();
  ui.renderProduct();
  ui.renderCart();

  router.init();
})(window.Marea);
