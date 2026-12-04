(function (Marea) {
  "use strict";

  var SHIPPING = Marea.SHIPPING || { freeFrom: 199, fee: 15 };
  var storage = Marea.storage;
  var listeners = new Set();

  var CART_KEY = "marea.cart";
  var FAVORITES_KEY = "marea.favorites";

  var state = {
    cart: [],
    favorites: new Set(),
    coupon: "",
    discount: 0,
    selectedSize: ""
  };

  function catalog() {
    return Marea.catalogData || null;
  }

  function products() {
    var data = catalog();
    return data && typeof data.getProducts === "function" ? data.getProducts() : [];
  }

  function findProduct(id) {
    return products().filter(function (product) {
      return Number(product.id) === Number(id);
    })[0] || null;
  }

  function findProductBySlug(slug) {
    return products().filter(function (product) {
      return String(product.slug) === String(slug);
    })[0] || null;
  }

  function activeVariations(product) {
    return ((product && product.variacoes) || []).filter(function (variation) {
      return variation.ativo;
    });
  }

  function findVariation(variacaoId) {
    var list = products();

    for (var index = 0; index < list.length; index += 1) {
      var variation = activeVariations(list[index]).filter(function (entry) {
        return Number(entry.id) === Number(variacaoId);
      })[0];

      if (variation) return { product: list[index], variation: variation };
    }

    return null;
  }

  function defaultVariation(product) {
    var variations = activeVariations(product);

    return variations.filter(function (variation) {
      return Number(variation.estoque) > 0;
    })[0] || variations[0] || null;
  }

  function snapshot(found) {
    var product = found.product;
    var variation = found.variation;

    return {
      variacaoId: Number(variation.id),
      produtoId: Number(product.id),
      produtoNome: product.nome,
      nome: product.nome,
      slug: product.slug,
      tamanho: variation.tamanho,
      size: variation.tamanho,
      cor: variation.cor || "",
      sku: variation.sku || "",
      preco: Number(product.preco) || 0,
      imagem: product.imagemUrl || "img/produto.jpg",
      quantity: 1
    };
  }

  function resolveItem(input) {
    if (input == null || input === "") return null;

    if (typeof input === "number") return findVariation(input);

    if (typeof input === "string") {
      return findProductBySlug(input) || findVariation(input);
    }

    if (input.variacaoId != null) return findVariation(input.variacaoId);

    if (input.produtoId != null) {
      var product = findProduct(input.produtoId);
      var variation = defaultVariation(product);
      return variation ? { product: product, variation: variation } : null;
    }

    return null;
  }

  /* Persistência ------------------------------------------------------------ */

  function persistCart() {
    storage.setJSON(CART_KEY, state.cart.map(function (item) {
      return {
        variacaoId: item.variacaoId,
        produtoId: item.produtoId,
        nome: item.nome,
        slug: item.slug,
        tamanho: item.tamanho,
        cor: item.cor,
        sku: item.sku,
        preco: item.preco,
        imagem: item.imagem,
        quantity: item.quantity
      };
    }));
  }

  function loadCart() {
    var raw = storage.getJSON(CART_KEY, null);
    if (!Array.isArray(raw) || !raw.length) return [];

    var byVariation = {};

    raw.forEach(function (entry) {
      if (!entry) return;

      var key = entry.variacaoId != null ? String(entry.variacaoId) : "";
      if (!key) return;

      var quantity = Math.max(1, Math.floor(Number(entry.quantity) || 1));
      var current = byVariation[key];

      if (current) {
        current.quantity = Math.min(99, current.quantity + quantity);
        return;
      }

      byVariation[key] = {
        variacaoId: Number(entry.variacaoId),
        produtoId: entry.produtoId != null ? Number(entry.produtoId) : null,
        produtoNome: entry.nome || entry.produtoNome || "",
        nome: entry.nome || entry.produtoNome || "",
        slug: entry.slug || "",
        tamanho: entry.tamanho || entry.size || "",
        size: entry.tamanho || entry.size || "",
        cor: entry.cor || "",
        sku: entry.sku || "",
        preco: Number(entry.preco) || 0,
        imagem: entry.imagem || entry.imagemUrl || "img/produto.jpg",
        quantity: quantity
      };
    });

    return Object.keys(byVariation).map(function (key) {
      return byVariation[key];
    });
  }

  function loadFavorites() {
    var raw = storage.getJSON(FAVORITES_KEY, []);
    if (!Array.isArray(raw)) return new Set();

    return new Set(raw.map(function (id) {
      return String(id);
    }));
  }

  state.cart = loadCart();
  state.favorites = loadFavorites();

  /* Estado ------------------------------------------------------------------ */

  function subscribe(listener) {
    listeners.add(listener);
    return function () {
      listeners.delete(listener);
    };
  }

  function notify(type) {
    listeners.forEach(function (listener) {
      try {
        listener(type);
      } catch (erro) {
        /* Um listener com erro não impede os demais. */
      }
    });
  }

  function itemPrice(item) {
    var price = Number(item && item.preco);
    return Number.isFinite(price) && price >= 0 ? price : 0;
  }

  function getSubtotal() {
    return state.cart.reduce(function (total, item) {
      return total + itemPrice(item) * item.quantity;
    }, 0);
  }

  function roundMoney(value) {
    return Math.round((Number(value) || 0) * 100) / 100;
  }

  function getShipping(subtotal) {
    var value = subtotal == null ? getSubtotal() : subtotal;
    return value === 0 || value >= SHIPPING.freeFrom ? 0 : SHIPPING.fee;
  }

  function getTotals() {
    var subtotal = roundMoney(getSubtotal());
    var shipping = getShipping(subtotal);
    var itemCount = state.cart.reduce(function (count, item) {
      return count + item.quantity;
    }, 0);

    return {
      subtotal: subtotal,
      shipping: shipping,
      itemCount: itemCount,
      discount: 0,
      coupon: state.coupon,
      couponValid: Boolean(state.coupon),
      couponMessage: state.coupon
        ? "O cupom será validado pela API ao finalizar o pedido."
        : "",
      total: roundMoney(subtotal + shipping)
    };
  }

  function maxQuantity(item) {
    if (!item || item.variacaoId == null) return Infinity;

    var found = findVariation(item.variacaoId);
    return found ? Math.max(0, Math.floor(Number(found.variation.estoque) || 0)) : 0;
  }

  function addToCart(input, quantity) {
    var amount = Math.max(1, Math.floor(Number(quantity) || 1));
    var found = resolveItem(input);

    if (!found) return false;

    var max = Math.max(0, Math.floor(Number(found.variation.estoque) || 0));
    if (max < 1) return false;

    var existing = state.cart.filter(function (item) {
      return Number(item.variacaoId) === Number(found.variation.id);
    })[0] || null;

    var next = (existing ? existing.quantity : 0) + amount;
    if (next > max) return false;

    if (existing) {
      var updated = snapshot(found);
      updated.quantity = next;
      state.cart[state.cart.indexOf(existing)] = updated;
    } else {
      var item = snapshot(found);
      item.quantity = amount;
      state.cart.push(item);
    }

    persistCart();
    notify("cart");
    return true;
  }

  function changeQuantity(index, delta) {
    var item = state.cart[index];
    if (!item) return false;

    var next = item.quantity + delta;

    if (delta > 0 && next > maxQuantity(item)) {
      return false;
    }

    item.quantity = next;

    if (item.quantity < 1) {
      state.cart.splice(index, 1);
    }

    persistCart();
    notify("cart");
    return true;
  }

  function removeFromCart(index) {
    if (index < 0 || index >= state.cart.length) return;

    state.cart.splice(index, 1);
    persistCart();
    notify("cart");
  }

  function clearCart() {
    state.cart = [];
    state.coupon = "";
    state.discount = 0;
    persistCart();
    notify("cart");
  }

  function clearCoupon() {
    state.coupon = "";
    state.discount = 0;
    notify("coupon");
  }

  function reconcile() {
    if (!products().length) return;

    var changed = false;
    var next = [];

    state.cart.forEach(function (item) {
      var found = findVariation(item.variacaoId);

      if (!found) {
        changed = true;
        return;
      }

      var max = Math.max(0, Math.floor(Number(found.variation.estoque) || 0));
      if (max < 1) {
        changed = true;
        return;
      }

      var updated = snapshot(found);
      var quantity = Math.min(item.quantity, max);

      if (quantity !== item.quantity ||
          updated.preco !== item.preco ||
          updated.imagem !== item.imagem ||
          updated.nome !== item.nome) {
        changed = true;
      }

      updated.quantity = quantity;
      next.push(updated);
    });

    state.cart = next;

    if (changed) {
      persistCart();
      notify("cart");
    }
  }

  function refreshCart() {
    reconcile();
  }

  function applyCoupon(code) {
    var normalized = String(code || "").trim().toUpperCase();

    if (!normalized) {
      clearCoupon();
      return { valid: false, code: "", discount: 0, message: "Informe um código de cupom." };
    }

    if (!/^[A-Z0-9_-]{3,40}$/.test(normalized)) {
      return {
        valid: false,
        code: normalized,
        discount: 0,
        message: "Use de 3 a 40 letras, números, hífen ou sublinhado."
      };
    }

    state.coupon = normalized;
    state.discount = 0;
    notify("coupon");

    return {
      valid: true,
      code: normalized,
      discount: 0,
      message: "O cupom será validado pela API ao finalizar o pedido."
    };
  }

  function isFavorite(key) {
    return state.favorites.has(String(key));
  }

  function toggleFavorite(key) {
    var normalized = String(key);

    if (state.favorites.has(normalized)) {
      state.favorites.delete(normalized);
    } else {
      state.favorites.add(normalized);
    }

    storage.setJSON(FAVORITES_KEY, Array.from(state.favorites));
    notify("favorites");
    return state.favorites.has(normalized);
  }

  function setSelectedSize(size) {
    var text = String(size || "").trim();
    if (text) state.selectedSize = text;
  }

  /* Sincronização ----------------------------------------------------------- */

  if (catalog() && typeof catalog().subscribe === "function") {
    catalog().subscribe(function () {
      reconcile();
    });
  }

  if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
    window.addEventListener("storage", function (event) {
      if (event.key === CART_KEY) {
        state.cart = loadCart();
        reconcile();
        notify("cart");
      }

      if (event.key === FAVORITES_KEY) {
        state.favorites = loadFavorites();
        notify("favorites");
      }
    });
  }

  Marea.store = {
    CART_KEY: CART_KEY,
    FAVORITES_KEY: FAVORITES_KEY,
    state: state,
    subscribe: subscribe,
    getTotals: getTotals,
    addToCart: addToCart,
    changeQuantity: changeQuantity,
    removeFromCart: removeFromCart,
    clearCart: clearCart,
    clearCoupon: clearCoupon,
    refreshCart: refreshCart,
    applyCoupon: applyCoupon,
    isFavorite: isFavorite,
    toggleFavorite: toggleFavorite,
    setSelectedSize: setSelectedSize
  };
})(window.Marea);
