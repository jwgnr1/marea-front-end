(function (Marea) {
  "use strict";

  const { PRODUCT, CATALOG } = Marea;
  const { store } = Marea;

  const select = (selector, scope = document) => scope.querySelector(selector);

  const escapeHTML = (value) =>
    String(value == null ? "" : value).replace(/[&<>"']/g, (char) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[char]);

  const formatBRL = (value) => {
    const number = Number(value);
    const safe = Number.isFinite(number) ? number : 0;
    return `R$ ${safe.toFixed(2).replace(".", ",")}`;
  };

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

  function colorImage(product, color) {
    if (!product || !color || !product.imagensPorCor) return "";

    var map = product.imagensPorCor;
    var value = map[String(color).trim()];

    return value !== undefined && value !== null ? String(value) : "";
  }

  function productImage(product, color) {
    var value = colorImage(product, color);

    if (!value) {
      value = product.imagemUrl !== undefined && product.imagemUrl !== null
        ? product.imagemUrl
        : (product.imagem || "");
    }

    if (!value && product.imagensPorCor) {
      value = Object.keys(product.imagensPorCor)
        .map((key) => product.imagensPorCor[key])
        .filter(Boolean)[0] || "";
    }

    if (Marea.productImages && typeof Marea.productImages.url === "function") {
      return Marea.productImages.url(value);
    }

    return value || PRODUCT.image;
  }

  function categoryLabel(product) {
    return product.categoriaNome || product.category || "";
  }

  function hasStock(product) {
    return (product.variacoes || []).some(
      (variation) => variation.ativo && Number(variation.estoque) > 0
    );
  }

  function renderCatalog(products) {
    const grid = select("#product-grid");
    if (!grid) return;

    const list = Array.isArray(products)
      ? products
      : (Marea.catalog && Marea.catalog.getVisibleProducts
        ? Marea.catalog.getVisibleProducts()
        : CATALOG);

    if (!list.length) {
      grid.innerHTML =
        '<p class="panel catalog-empty">Nenhum produto encontrado. Ajuste a busca ou os filtros.</p>';
      return;
    }

    grid.innerHTML = list.map((product) => {
      const id = product.id;
      const name = escapeHTML(product.nome || product.name || "Produto");
      const available = hasStock(product);
      const isFavorite = store.isFavorite(id);
      const image = productImage(product);

      return `
        <article class="product-card">
          <div class="product-card__media">
            <a class="product-card__link" href="#produto" data-product-link="${id}" aria-label="Ver ${name}">
              <img src="${escapeHTML(image)}" alt="${name}" loading="lazy" width="300" height="450">
            </a>
            ${available ? "" : '<span class="product-card__badge">Esgotado</span>'}
            <div class="product-card__tools">
              <button
                type="button"
                class="icon-button${isFavorite ? " is-active" : ""}"
                data-favorite="${id}"
                aria-label="Favoritar ${name}"
                aria-pressed="${isFavorite}"
              >
                ${icon("heart")}
              </button>
              <button
                type="button"
                class="icon-button"
                data-add-to-cart="${id}"
                aria-label="Adicionar ${name} ao carrinho"
                ${available ? "" : "disabled"}
              >
                ${icon("cart")}
              </button>
            </div>
          </div>
          <h2 class="product-card__title">${name}</h2>
          <p class="product-card__category">${escapeHTML(categoryLabel(product))}</p>
          <p class="product-card__price">${formatBRL(product.preco || product.price)}</p>
        </article>
      `;
    }).join("");
  }

  function uniqueValues(values) {
    return values.filter((value, index) => value && values.indexOf(value) === index);
  }

  function activeVariations(product) {
    return (product.variacoes || []).filter((variation) => variation.ativo);
  }

  function variationFor(product, color, size) {
    return activeVariations(product).filter((variation) => {
      return String(variation.cor || "") === String(color || "") &&
        String(variation.tamanho) === String(size);
    })[0] || null;
  }

  function fallbackProduct() {
    if (Marea.adminData && Marea.adminData.getPublicProducts) {
      const products = Marea.adminData.getPublicProducts();
      if (products.length) return products[0];
    }

    const variations = PRODUCT.sizes.map((size, index) => ({
      id: index + 1,
      cor: "Sálvia",
      tamanho: size,
      estoque: 1,
      ativo: true
    }));

    return {
      id: PRODUCT.id,
      nome: PRODUCT.name,
      categoriaNome: PRODUCT.category,
      preco: PRODUCT.price,
      descricao: PRODUCT.description,
      imagemUrl: PRODUCT.image,
      variacoes: variations
    };
  }

  function pickSize(product, color, preferred) {
    const sizes = uniqueValues(
      activeVariations(product)
        .filter((variation) => String(variation.cor || "") === String(color || ""))
        .map((variation) => variation.tamanho)
    );

    if (sizes.indexOf(preferred) >= 0) {
      const variation = variationFor(product, color, preferred);
      if (variation && Number(variation.estoque) > 0) return preferred;
    }

    return sizes.filter((size) => {
      const variation = variationFor(product, color, size);
      return variation && Number(variation.estoque) > 0;
    })[0] || sizes[0] || "";
  }

  function renderProduct(product, selection) {
    const image = select("#product-image");
    if (!image) return;

    const item = product || fallbackProduct();
    const variations = activeVariations(item);
    const colors = uniqueValues(variations.map((variation) => variation.cor));

    let color = selection && selection.color;
    if (colors.indexOf(color) < 0) color = colors[0] || "";

    let size = selection && selection.size;
    size = pickSize(item, color, size);
    const variation = variationFor(item, color, size);

    select("#product-category").textContent = categoryLabel(item);
    select("#product-name").textContent = item.nome || item.name || "Produto";
    select("#product-price").textContent = formatBRL(item.preco || item.price);

    const installments = Number(item.installments) || 2;
    select("#product-installments").textContent =
      `ou ${installments}x de ${formatBRL((Number(item.preco || item.price) || 0) / installments)} sem juros`;
    select("#product-description").textContent = item.descricao || "";

    image.src = productImage(item, color);
    image.alt = item.nome || item.name || "Produto";

    const colorWrap = select("#product-colors-wrap");
    const colorGroup = select("#product-colors");
    if (colorWrap && colorGroup) {
      const multiple = colors.length > 1;
      colorWrap.hidden = !multiple;
      colorGroup.hidden = !multiple;

      colorGroup.innerHTML = multiple
        ? colors.map((entry) => `
            <label class="size-option color-option">
              <input type="radio" name="color" value="${escapeHTML(entry)}"${entry === color ? " checked" : ""}>
              <span>${escapeHTML(entry)}</span>
            </label>
          `).join("")
        : "";
    }

    const sizes = uniqueValues(
      variations
        .filter((entry) => String(entry.cor || "") === String(color || ""))
        .map((entry) => entry.tamanho)
    );

    select("#product-sizes").innerHTML = sizes
      .map((entry) => {
        const option = variationFor(item, color, entry);
        const soldOut = !option || Number(option.estoque) <= 0;

        return `
          <label class="size-option${soldOut ? " is-disabled" : ""}">
            <input type="radio" name="size" value="${escapeHTML(entry)}"${entry === size ? " checked" : ""}${soldOut ? " disabled" : ""}>
            <span>${escapeHTML(entry)}</span>
          </label>
        `;
      })
      .join("");

    const stock = select("#product-stock");
    if (stock) {
      stock.textContent = variation
        ? (Number(variation.estoque) > 0 ? `${variation.estoque} em estoque` : "Esgotado")
        : "Produto indisponível";
    }

    const addButton = select("#add-to-cart");
    if (addButton) {
      const available = Boolean(variation && Number(variation.estoque) > 0);
      addButton.disabled = !available;
      addButton.textContent = available ? "Adicionar ao carrinho" : "Esgotado";
    }

    const guideWrap = select("#product-guide-wrap");
    const guide = select("#product-guide");
    if (guideWrap && guide) {
      const text = String(item.guiaMedidas || "").trim();
      guideWrap.hidden = !text;
      guide.textContent = text;
    }
  }

  function itemName(item) {
    return item.produtoNome || item.nome || PRODUCT.name;
  }

  function itemSize(item) {
    return item.tamanho || item.size || "";
  }

  function itemDetails(item) {
    const parts = [];
    if (item.cor) parts.push(item.cor);
    if (itemSize(item)) parts.push(`Tamanho ${itemSize(item)}`);
    return parts.join(" · ");
  }

  function itemPrice(item) {
    const price = Number(item.preco);
    return Number.isFinite(price) && price >= 0 ? price : PRODUCT.price;
  }

  function itemImage(item) {
    if (item.produtoId != null && Marea.adminData && typeof Marea.adminData.getProduct === "function") {
      const product = Marea.adminData.getProduct(item.produtoId);
      if (product) return productImage(product, item.cor);
    }

    return productImage({ imagemUrl: item.imagem });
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
                  <img class="cart-line__image" src="${escapeHTML(itemImage(item))}" alt="${escapeHTML(itemName(item))}" width="64" height="96">
                  <div class="cart-line__info">
                    <strong>${escapeHTML(itemName(item))}</strong>
                    <span class="muted">${escapeHTML(itemDetails(item))}</span>
                    <button type="button" class="link-button" data-remove="${index}">Remover</button>
                  </div>
                  <div class="quantity" aria-label="Quantidade">
                    <button type="button" data-decrease="${index}" aria-label="Diminuir quantidade de ${escapeHTML(itemName(item))}">−</button>
                    <span>${item.quantity}</span>
                    <button type="button" data-increase="${index}" aria-label="Aumentar quantidade de ${escapeHTML(itemName(item))}">+</button>
                  </div>
                  <strong class="cart-line__price">${formatBRL(itemPrice(item) * item.quantity)}</strong>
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
    const discountRow = select("#cart-discount-row");
    if (discountRow) {
      discountRow.hidden = !(totals.discount > 0);
    }

    setText("#cart-coupon-label", totals.coupon ? "(" + totals.coupon + ")" : "");
    setText("#cart-discount", totals.discount > 0 ? "-" + formatBRL(totals.discount) : "");

    const checkoutDiscountRow = select("#checkout-discount-row");
    if (checkoutDiscountRow) {
      checkoutDiscountRow.hidden = !(totals.discount > 0);
    }

    setText("#checkout-coupon-label", totals.coupon ? "(" + totals.coupon + ")" : "");
    setText("#checkout-discount", totals.discount > 0 ? "-" + formatBRL(totals.discount) : "");

    if (!totals.coupon) {
      const couponNote = select("#coupon-note");
      if (couponNote) couponNote.textContent = "";
    }

    setText("#cart-total", formatBRL(totals.total));
    setText("#checkout-total", formatBRL(totals.total));

    const checkoutSummary = select("#checkout-summary");
    if (checkoutSummary) {
      checkoutSummary.innerHTML = cart.length
        ? cart
            .map(
              (item) => `
                <div class="summary-row">
                  <span>${item.quantity}× ${escapeHTML(itemName(item))} (${escapeHTML(itemSize(item) || "Único")})</span>
                  <span>${formatBRL(itemPrice(item) * item.quantity)}</span>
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
    escapeHTML,
    formatBRL,
    showToast,
    renderCatalog,
    renderProduct,
    renderCart
  };
})(window.Marea);
