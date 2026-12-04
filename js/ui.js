(function (Marea) {
  "use strict";

  var store = Marea.store;

  var select = function (selector, scope) {
    return (scope || document).querySelector(selector);
  };

  var escapeHTML = function (value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (char) {
      return {
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
      }[char];
    });
  };

  var formatBRL = function (value) {
    var number = Number(value);
    var safe = Number.isFinite(number) ? number : 0;
    return "R$ " + safe.toFixed(2).replace(".", ",");
  };

  var icon = function (name) {
    return '<svg class="icon" aria-hidden="true"><use href="#icon-' + name + '"></use></svg>';
  };

  var toastTimer;

  function showToast(message) {
    var toast = select("#toast");
    if (!toast) return;

    toast.textContent = message;
    toast.classList.add("is-visible");

    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () {
      toast.classList.remove("is-visible");
    }, 2200);
  }

  function productImage(product) {
    return (product && (product.imagemUrl || product.imagem)) || "img/produto.jpg";
  }

  function categoryLabel(product) {
    return (product && product.categoriaNome) || "";
  }

  function hasStock(product) {
    return ((product && product.variacoes) || []).some(function (variation) {
      return variation.ativo && Number(variation.estoque) > 0;
    });
  }

  function renderCatalog(list) {
    var grid = select("#product-grid");
    if (!grid) return;

    var items = Array.isArray(list)
      ? list
      : (Marea.catalogData ? Marea.catalogData.getProducts() : []);

    if (!items.length) {
      var loading = Marea.catalogData && Marea.catalogData.isLoading();
      var error = Marea.catalogData && Marea.catalogData.getError();

      grid.innerHTML = '<p class="panel catalog-empty">' +
        (loading
          ? "Carregando produtos…"
          : (error
              ? "Não foi possível carregar o catálogo. Verifique a conexão com a API."
              : "Nenhum produto encontrado. Ajuste a busca ou os filtros.")) +
        "</p>";
      return;
    }

    grid.innerHTML = items.map(function (product) {
      var id = product.id;
      var name = escapeHTML(product.nome || "Produto");
      var available = hasStock(product);
      var favorite = store.isFavorite(id);
      var image = productImage(product);
      var href = "#produto/" + encodeURIComponent(product.slug || id);

      return '<article class="product-card">' +
        '<div class="product-card__media">' +
          '<a class="product-card__link" href="' + href + '" data-product-link="' +
            escapeHTML(product.slug || id) + '" aria-label="Ver ' + name + '">' +
            '<img src="' + escapeHTML(image) + '" alt="' + name + '" loading="lazy" width="300" height="450" onerror="this.onerror=null;this.src=\'img/produto.jpg\'">' +
          "</a>" +
          (available ? "" : '<span class="product-card__badge">Esgotado</span>') +
          '<div class="product-card__tools">' +
            '<button type="button" class="icon-button' + (favorite ? " is-active" : "") +
              '" data-favorite="' + id + '" aria-label="Favoritar ' + name +
              '" aria-pressed="' + favorite + '">' + icon("heart") + "</button>" +
            '<button type="button" class="icon-button" data-add-to-cart="' + id +
              '" aria-label="Adicionar ' + name + ' ao carrinho"' +
              (available ? "" : " disabled") + ">" + icon("cart") + "</button>" +
          "</div>" +
        "</div>" +
        '<h2 class="product-card__title">' + name + "</h2>" +
        '<p class="product-card__category">' + escapeHTML(categoryLabel(product)) + "</p>" +
        '<p class="product-card__price">' + formatBRL(product.preco) + "</p>" +
      "</article>";
    }).join("");
  }

  function uniqueValues(values) {
    return values.filter(function (value, index) {
      return value && values.indexOf(value) === index;
    });
  }

  function activeVariations(product) {
    return ((product && product.variacoes) || []).filter(function (variation) {
      return variation.ativo;
    });
  }

  function variationFor(product, color, size) {
    return activeVariations(product).filter(function (variation) {
      return String(variation.cor || "") === String(color || "") &&
        String(variation.tamanho) === String(size);
    })[0] || null;
  }

  function pickSize(product, color, preferred) {
    var sizes = uniqueValues(
      activeVariations(product)
        .filter(function (variation) {
          return String(variation.cor || "") === String(color || "");
        })
        .map(function (variation) {
          return variation.tamanho;
        })
    );

    if (sizes.indexOf(preferred) >= 0) {
      var preferredVariation = variationFor(product, color, preferred);
      if (preferredVariation && Number(preferredVariation.estoque) > 0) return preferred;
    }

    return sizes.filter(function (size) {
      var variation = variationFor(product, color, size);
      return variation && Number(variation.estoque) > 0;
    })[0] || sizes[0] || "";
  }

  function renderProduct(product, selection) {
    var image = select("#product-image");
    if (!image) return;

    var item = product;

    if (!item) {
      select("#product-category").textContent = "";
      select("#product-name").textContent = "Produto indisponível";
      select("#product-price").textContent = "";
      select("#product-description").textContent =
        "Não foi possível carregar este produto. Tente novamente.";
      select("#product-sizes").innerHTML = "";
      select("#product-colors").innerHTML = "";
      select("#product-colors-wrap").hidden = true;
      select("#product-stock").textContent = "";
      select("#add-to-cart").disabled = true;
      select("#add-to-cart").textContent = "Indisponível";
      image.src = "img/produto.jpg";
      return;
    }

    var variations = activeVariations(item);
    var colors = uniqueValues(variations.map(function (variation) {
      return variation.cor;
    }));

    var color = selection && selection.color;
    if (colors.indexOf(color) < 0) color = colors[0] || "";

    var size = pickSize(item, color, selection && selection.size);
    var variation = variationFor(item, color, size);

    select("#product-category").textContent = categoryLabel(item);
    select("#product-name").textContent = item.nome || "Produto";
    select("#product-price").textContent = formatBRL(item.preco);

    var installments = select("#product-installments");
    if (installments) installments.textContent = "";
    select("#product-description").textContent = item.descricao || "";

    image.onerror = function () {
      image.onerror = null;
      image.src = "img/produto.jpg";
    };
    image.src = productImage(item);
    image.alt = item.nome || "Produto";

    var colorWrap = select("#product-colors-wrap");
    var colorGroup = select("#product-colors");
    if (colorWrap && colorGroup) {
      var multiple = colors.length > 1;
      colorWrap.hidden = !multiple;
      colorGroup.hidden = !multiple;

      colorGroup.innerHTML = multiple
        ? colors.map(function (entry) {
            return '<label class="size-option color-option">' +
              '<input type="radio" name="color" value="' + escapeHTML(entry) + '"' +
                (entry === color ? " checked" : "") + ">" +
              "<span>" + escapeHTML(entry) + "</span></label>";
          }).join("")
        : "";
    }

    var sizes = uniqueValues(
      variations
        .filter(function (entry) {
          return String(entry.cor || "") === String(color || "");
        })
        .map(function (entry) {
          return entry.tamanho;
        })
    );

    select("#product-sizes").innerHTML = sizes.map(function (entry) {
      var option = variationFor(item, color, entry);
      var soldOut = !option || Number(option.estoque) <= 0;

      return '<label class="size-option' + (soldOut ? " is-disabled" : "") + '">' +
        '<input type="radio" name="size" value="' + escapeHTML(entry) + '"' +
          (entry === size ? " checked" : "") + (soldOut ? " disabled" : "") + ">" +
        "<span>" + escapeHTML(entry) + "</span></label>";
    }).join("");

    var stock = select("#product-stock");
    if (stock) {
      stock.textContent = variation
        ? (Number(variation.estoque) > 0 ? variation.estoque + " em estoque" : "Esgotado")
        : "Produto indisponível";
    }

    var addButton = select("#add-to-cart");
    if (addButton) {
      var available = Boolean(variation && Number(variation.estoque) > 0);
      addButton.disabled = !available;
      addButton.textContent = available ? "Adicionar ao carrinho" : "Esgotado";
    }

    var guideWrap = select("#product-guide-wrap");
    var guide = select("#product-guide");
    if (guideWrap && guide) {
      var text = String(item.guiaMedidas || "").trim();
      guideWrap.hidden = !text;
      guide.textContent = text;
    }
  }

  function itemName(item) {
    return item.produtoNome || item.nome || "Produto";
  }

  function itemSize(item) {
    return item.tamanho || item.size || "";
  }

  function itemDetails(item) {
    var parts = [];
    if (item.cor) parts.push(item.cor);
    if (itemSize(item)) parts.push("Tamanho " + itemSize(item));
    return parts.join(" · ");
  }

  function itemPrice(item) {
    var price = Number(item.preco);
    return Number.isFinite(price) && price >= 0 ? price : 0;
  }

  function itemImage(item) {
    if (item.produtoId != null && Marea.catalogData) {
      var product = Marea.catalogData.getProduct(item.produtoId);
      if (product) return productImage(product);
    }

    return item.imagem || "img/produto.jpg";
  }

  function renderCart() {
    var cart = store.state.cart;
    var totals = store.getTotals();
    var cartCount = select("#cart-count");
    var cartButton = select(".cart-button");

    if (cartCount) cartCount.textContent = totals.itemCount;

    if (cartButton) {
      cartButton.setAttribute(
        "aria-label",
        "Carrinho, " + totals.itemCount + " " + (totals.itemCount === 1 ? "item" : "itens")
      );
    }

    var cartItems = select("#cart-items");
    if (cartItems) {
      cartItems.innerHTML = cart.length
        ? cart.map(function (item, index) {
            return '<div class="cart-line">' +
              '<img class="cart-line__image" src="' + escapeHTML(itemImage(item)) +
                '" alt="' + escapeHTML(itemName(item)) + '" width="64" height="96" onerror="this.onerror=null;this.src=\'img/produto.jpg\'">' +
              '<div class="cart-line__info">' +
                "<strong>" + escapeHTML(itemName(item)) + "</strong>" +
                '<span class="muted">' + escapeHTML(itemDetails(item)) + "</span>" +
                '<button type="button" class="link-button" data-remove="' + index + '">Remover</button>' +
              "</div>" +
              '<div class="quantity" aria-label="Quantidade">' +
                '<button type="button" data-decrease="' + index + '" aria-label="Diminuir quantidade de ' +
                  escapeHTML(itemName(item)) + '">−</button>' +
                "<span>" + item.quantity + "</span>" +
                '<button type="button" data-increase="' + index + '" aria-label="Aumentar quantidade de ' +
                  escapeHTML(itemName(item)) + '">+</button>' +
              "</div>" +
              '<strong class="cart-line__price">' + formatBRL(itemPrice(item) * item.quantity) + "</strong>" +
            "</div>";
          }).join("")
        : '<p>Seu carrinho está vazio. <a href="#catalogo">Ver produtos</a></p>';
    }

    setText("#cart-subtotal", formatBRL(totals.subtotal));
    setText("#cart-shipping", totals.shipping ? formatBRL(totals.shipping) : "Grátis");

    var discountRow = select("#cart-discount-row");
    if (discountRow) discountRow.hidden = true;

    setText("#cart-coupon-label", totals.coupon ? "(" + totals.coupon + ")" : "");
    setText("#cart-discount", "");

    var checkoutDiscountRow = select("#checkout-discount-row");
    if (checkoutDiscountRow) checkoutDiscountRow.hidden = true;

    setText("#checkout-coupon-label", totals.coupon ? "(" + totals.coupon + ")" : "");
    setText("#checkout-discount", "");

    setText("#cart-total", formatBRL(totals.total));
    setText("#checkout-total", formatBRL(totals.total));

    var checkoutSummary = select("#checkout-summary");
    if (checkoutSummary) {
      checkoutSummary.innerHTML = cart.length
        ? cart.map(function (item) {
            return '<div class="summary-row">' +
              "<span>" + item.quantity + "× " + escapeHTML(itemName(item)) +
                " (" + escapeHTML(itemSize(item) || "Único") + ")</span>" +
              "<span>" + formatBRL(itemPrice(item) * item.quantity) + "</span>" +
            "</div>";
          }).join("")
        : '<p class="muted">Nenhum item.</p>';
    }
  }

  function setText(selector, text) {
    var element = select(selector);
    if (element) element.textContent = text;
  }

  Marea.ui = {
    escapeHTML: escapeHTML,
    formatBRL: formatBRL,
    showToast: showToast,
    renderCatalog: renderCatalog,
    renderProduct: renderProduct,
    renderCart: renderCart
  };
})(window.Marea);
