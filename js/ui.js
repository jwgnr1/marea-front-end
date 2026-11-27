(function (Marea) {
  "use strict";

  const { PRODUCT, CATALOG } = Marea;
  const { store } = Marea;

  const select = (selector, scope = document) => scope.querySelector(selector);

  const formatBRL = (value) => `R$ ${value.toFixed(2).replace(".", ",")}`;

  const icon = (name) =>
    `<svg class="icon" aria-hidden="true"><use href="#icon-${name}"></use></svg>`;

  let toastTimer;

  function showToast(message) {
    const toast = select("#toast");
    if (!toast) return;

    toast.textContent = message;
    toast.classList.add("is-visible");

    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      toast.classList.remove("is-visible");
    }, 1800);
  }

  function renderCatalog() {
    const grid = select("#product-grid");
    if (!grid) return;

    grid.innerHTML = CATALOG.map((product, index) => {
      const isFavorite = store.state.favorites.has(index);

      return `
        <article class="product-card">
          <div class="product-card__media">
            <a class="product-card__link" href="#produto" aria-label="Ver ${product.name}">
              <img src="${product.image}" alt="${product.name}" loading="lazy" width="300" height="450">
            </a>
            <div class="product-card__tools">
              <button
                type="button"
                class="icon-button${isFavorite ? " is-active" : ""}"
                data-favorite="${index}"
                aria-label="Favoritar ${product.name}"
                aria-pressed="${isFavorite}"
              >
                ${icon("heart")}
              </button>
              <button
                type="button"
                class="icon-button"
                data-add-to-cart="${index}"
                aria-label="Adicionar ${product.name} ao carrinho"
              >
                ${icon("cart")}
              </button>
            </div>
          </div>
          <h2 class="product-card__title">${product.name}</h2>
          <p class="product-card__price">${formatBRL(product.price)}</p>
        </article>
      `;
    }).join("");
  }

  function renderProduct() {
    const image = select("#product-image");
    if (!image) return;

    select("#product-category").textContent = PRODUCT.category;
    select("#product-name").textContent = PRODUCT.name;
    select("#product-price").textContent = formatBRL(PRODUCT.price);
    select("#product-installments").textContent =
      `ou ${PRODUCT.installments}x de ${formatBRL(PRODUCT.price / PRODUCT.installments)} sem juros`;
    select("#product-description").textContent = PRODUCT.description;

    image.src = PRODUCT.image;
    image.alt = PRODUCT.name;

    select("#product-sizes").innerHTML = PRODUCT.sizes
      .map(
        (size) => `
          <label class="size-option">
            <input type="radio" name="size" value="${size}"${size === store.state.selectedSize ? " checked" : ""}>
            <span>${size}</span>
          </label>
        `
      )
      .join("");
  }

  function renderCart() {
    const { cart } = store.state;
    const totals = store.getTotals();
    const cartCount = select("#cart-count");
    const cartButton = select(".cart-button");

    if (cartCount) {
      cartCount.textContent = totals.itemCount;
    }

    if (cartButton) {
      cartButton.setAttribute(
        "aria-label",
        `Carrinho, ${totals.itemCount} ${totals.itemCount === 1 ? "item" : "itens"}`
      );
    }

    const cartItems = select("#cart-items");
    if (cartItems) {
      cartItems.innerHTML = cart.length
        ? cart
            .map(
              (item, index) => `
                <div class="cart-line">
                  <img class="cart-line__image" src="${PRODUCT.image}" alt="${PRODUCT.name}" width="64" height="96">
                  <div class="cart-line__info">
                    <strong>${PRODUCT.name}</strong>
                    <span class="muted">Tamanho ${item.size}</span>
                    <button type="button" class="link-button" data-remove="${index}">Remover</button>
                  </div>
                  <div class="quantity" aria-label="Quantidade">
                    <button type="button" data-decrease="${index}" aria-label="Diminuir quantidade de ${PRODUCT.name}">−</button>
                    <span>${item.quantity}</span>
                    <button type="button" data-increase="${index}" aria-label="Aumentar quantidade de ${PRODUCT.name}">+</button>
                  </div>
                  <strong class="cart-line__price">${formatBRL(PRODUCT.price * item.quantity)}</strong>
                </div>
              `
            )
            .join("")
        : '<p>Seu carrinho está vazio. <a href="#catalogo">Ver produtos</a></p>';
    }

    setText("#cart-subtotal", formatBRL(totals.subtotal));
    setText(
      "#cart-shipping",
      totals.shipping ? formatBRL(totals.shipping) : "Grátis"
    );
    setText("#cart-total", formatBRL(totals.total));
    setText("#checkout-total", formatBRL(totals.total));

    const checkoutSummary = select("#checkout-summary");
    if (checkoutSummary) {
      checkoutSummary.innerHTML = cart.length
        ? cart
            .map(
              (item) => `
                <div class="summary-row">
                  <span>${item.quantity}× ${PRODUCT.name} (${item.size})</span>
                  <span>${formatBRL(PRODUCT.price * item.quantity)}</span>
                </div>
              `
            )
            .join("")
        : '<p class="muted">Nenhum item.</p>';
    }
  }

  function setText(selector, text) {
    const element = select(selector);
    if (element) element.textContent = text;
  }

  Marea.ui = {
    formatBRL,
    showToast,
    renderCatalog,
    renderProduct,
    renderCart
  };
})(window.Marea);
