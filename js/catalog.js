(function (Marea) {
  "use strict";

  const { PRODUCT, store, ui } = Marea;

  function init() {
    const grid = document.querySelector("#product-grid");
    const sizes = document.querySelector("#product-sizes");
    const addToCartButton = document.querySelector("#add-to-cart");

    grid.addEventListener("click", (event) => {
      if (!(event.target instanceof Element)) return;

      const favoriteButton = event.target.closest("[data-favorite]");
      if (favoriteButton) {
        const index = Number(favoriteButton.dataset.favorite);
        const isFavorite = store.toggleFavorite(index);

        favoriteButton.classList.toggle("is-active", isFavorite);
        favoriteButton.setAttribute("aria-pressed", String(isFavorite));
        return;
      }

      const addButton = event.target.closest("[data-add-to-cart]");
      if (addButton) {
        store.addToCart(PRODUCT.defaultSize);
        ui.showToast("Adicionado ao carrinho");
      }
    });

    sizes.addEventListener("change", (event) => {
      if (event.target.name === "size") {
        store.setSelectedSize(event.target.value);
      }
    });

    addToCartButton.addEventListener("click", () => {
      store.addToCart(store.state.selectedSize);
      ui.showToast("Adicionado ao carrinho");
    });
  }

  Marea.catalog = { init };
})(window.Marea);
