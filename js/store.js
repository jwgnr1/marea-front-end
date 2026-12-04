(function (Marea) {
  "use strict";

  const { PRODUCT, SHIPPING, storage } = Marea;
  const listeners = new Set();

  const CART_KEY = "marea.cart";
  const FAVORITES_KEY = "marea.favorites";

  const state = {
    cart: [],
    favorites: new Set(),
    coupon: "",
    discount: 0,
    selectedSize: PRODUCT.defaultSize
  };

  /* Catálogo público -------------------------------------------------------- */

  function publicProducts() {
    if (Marea.adminData && typeof Marea.adminData.getPublicProducts === "function") {
      return Marea.adminData.getPublicProducts();
    }

    var categories = Marea.CATEGORIES || [];

    return (Marea.PRODUCTS || []).filter(function (product) {
      if (!product.ativo || !product.publicado) return false;

      var category = categories.filter(function (entry) {
        return Number(entry.id) === Number(product.categoriaId);
      })[0];

      return !category || category.ativo;
    });
  }

  function findPublicProduct(productId) {
    return publicProducts().filter(function (product) {
      return Number(product.id) === Number(productId);
    })[0] || null;
  }

  function findVariation(variacaoId) {
    var products = publicProducts();

    for (var index = 0; index < products.length; index += 1) {
      var product = products[index];
      var variation = (product.variacoes || []).filter(function (entry) {
        return Number(entry.id) === Number(variacaoId) && entry.ativo;
      })[0];

      if (variation) return { product: product, variation: variation };
    }

    return null;
  }

  function fromVariation(variacaoId) {
    var found = findVariation(variacaoId);
    if (!found) return null;

    return found;
  }

  function defaultVariation(product) {
    if (!product) return null;

    var variations = (product.variacoes || []).filter(function (variation) {
      return variation.ativo;
    });

    return variations.filter(function (variation) {
      return Number(variation.estoque) > 0;
    })[0] || variations[0] || null;
  }

  function fromProduct(productId) {
    var product = findPublicProduct(productId);
    var variation = defaultVariation(product);

    return variation ? { product: product, variation: variation } : null;
  }

  function fromSize(size) {
    var products = publicProducts();
    var product = products.filter(function (entry) {
      return entry.slug === "blusa-lara" || Number(entry.id) === 1;
    })[0] || products[0];

    if (!product) return null;

    var variations = (product.variacoes || []).filter(function (variation) {
      return variation.ativo && String(variation.tamanho) === String(size);
    });

    var variation = variations.filter(function (entry) {
      return Number(entry.estoque) > 0;
    })[0] || variations[0];

    return variation ? { product: product, variation: variation } : null;
  }

  function resolveItem(input) {
    if (input == null || input === "") return fromSize(state.selectedSize);

    if (typeof input === "string") return fromSize(input);
    if (typeof input === "number") return fromVariation(input);

    if (input.variacaoId != null) return fromVariation(input.variacaoId);
    if (input.produtoId != null) return fromProduct(input.produtoId);
    if (input.productId != null) return fromProduct(input.productId);
    if (input.tamanho || input.size) return fromSize(input.tamanho || input.size);

    return fromSize(state.selectedSize);
  }

  function imageFor(product, cor) {
    var map = product.imagensPorCor || {};

    if (cor && map[cor]) return map[cor];

    return product.imagemUrl || product.imagem || PRODUCT.image;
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
      imagem: imageFor(product, variation.cor),
      quantity: 1
    };
  }

  /* Persistência ------------------------------------------------------------ */

  function persistCart() {
    storage.setJSON(
      CART_KEY,
      state.cart.map(function (item) {
        return { variacaoId: item.variacaoId, quantity: item.quantity };
      })
    );
  }

  function loadCart() {
    var raw = storage.getJSON(CART_KEY, null);
    if (!Array.isArray(raw) || !raw.length) return [];

    var byVariation = {};

    raw.forEach(function (entry) {
      if (!entry) return;

      var found = entry.variacaoId != null
        ? fromVariation(entry.variacaoId)
        : fromSize(entry.tamanho || entry.size);

      if (!found) return;

      var variation = found.variation;
      var max = Math.max(0, Math.floor(Number(variation.estoque) || 0));
      if (max < 1) return;

      var quantity = Math.max(1, Math.floor(Number(entry.quantity) || 1));
      quantity = Math.min(quantity, max);

      var key = String(variation.id);
      var current = byVariation[key];

      if (current) {
        current.quantity = Math.min(max, current.quantity + quantity);
      } else {
        var item = snapshot(found);
        item.quantity = quantity;
        byVariation[key] = item;
      }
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
    return () => listeners.delete(listener);
  }

  function notify(type) {
    listeners.forEach((listener) => listener(type));
  }

  function itemPrice(item) {
    var price = Number(item && item.preco);
    return Number.isFinite(price) && price >= 0 ? price : PRODUCT.price;
  }

  function getSubtotal() {
    return state.cart.reduce(
      (total, item) => total + itemPrice(item) * item.quantity,
      0
    );
  }

  function getShipping(subtotal = getSubtotal()) {
    return subtotal === 0 || subtotal >= SHIPPING.freeFrom ? 0 : SHIPPING.fee;
  }

  function roundMoney(value) {
    return Math.round((Number(value) || 0) * 100) / 100;
  }

  function couponPreview(codigo, subtotal) {
    if (!codigo || !Marea.adminData ||
        typeof Marea.adminData.previewCoupon !== "function") {
      return { valid: false, codigo: "", desconto: 0, message: "" };
    }

    return Marea.adminData.previewCoupon(codigo, subtotal);
  }

  function getTotals() {
    const subtotal = roundMoney(getSubtotal());
    const shipping = getShipping(subtotal);
    const itemCount = state.cart.reduce(
      (count, item) => count + item.quantity,
      0
    );
    const coupon = couponPreview(state.coupon, subtotal);
    const discount = coupon.valid ? roundMoney(coupon.desconto) : 0;

    state.discount = discount;

    return {
      subtotal,
      shipping,
      itemCount,
      discount,
      coupon: coupon.valid ? coupon.codigo : state.coupon,
      couponValid: coupon.valid,
      couponMessage: coupon.message || "",
      total: roundMoney(subtotal - discount + shipping)
    };
  }

  function maxQuantity(item) {
    if (!item || item.variacaoId == null) return Infinity;

    var found = fromVariation(item.variacaoId);
    return found ? Math.max(0, Math.floor(Number(found.variation.estoque) || 0)) : 0;
  }

  function addToCart(input, quantity) {
    var amount = Math.max(1, Math.floor(Number(quantity) || 1));
    var found = resolveItem(input);

    if (!found) return false;

    var variation = found.variation;
    var max = Math.max(0, Math.floor(Number(variation.estoque) || 0));
    if (max < 1) return false;

    var existing = state.cart.filter(function (item) {
      return Number(item.variacaoId) === Number(variation.id);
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
    const item = state.cart[index];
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

  function refreshCart() {
    var previous = JSON.stringify(state.cart.map(function (item) {
      return [item.variacaoId, item.quantity, item.preco];
    }));
    var next = loadCart();
    var current = JSON.stringify(next.map(function (item) {
      return [item.variacaoId, item.quantity, item.preco];
    }));

    state.cart = next;

    if (previous !== current) {
      persistCart();
      notify("cart");
    }
  }

  function applyCoupon(code) {
    const normalized = String(code || "").trim().toUpperCase();
    const preview = couponPreview(normalized, roundMoney(getSubtotal()));

    state.coupon = preview.valid ? preview.codigo : "";
    state.discount = preview.valid ? roundMoney(preview.desconto) : 0;
    notify("coupon");

    return {
      valid: preview.valid,
      code: preview.valid ? preview.codigo : normalized,
      discount: state.discount,
      message: preview.message || ""
    };
  }

  function isFavorite(key) {
    return state.favorites.has(String(key));
  }

  function toggleFavorite(key) {
    const normalized = String(key);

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

  if (Marea.adminData && typeof Marea.adminData.subscribe === "function") {
    Marea.adminData.subscribe(function (type) {
      if (type === "products" || type === "categories" || type === "storage") {
        refreshCart();
      }

      if (type === "coupons") {
        notify("coupon");
      }
    });
  }

  if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
    window.addEventListener("storage", function (event) {
      if (event.key === CART_KEY) {
        state.cart = loadCart();
        notify("cart");
      }

      if (event.key === FAVORITES_KEY) {
        state.favorites = loadFavorites();
        notify("favorites");
      }
    });
  }

  Marea.store = {
    CART_KEY,
    FAVORITES_KEY,
    state,
    subscribe,
    getTotals,
    addToCart,
    changeQuantity,
    removeFromCart,
    clearCart,
    refreshCart,
    applyCoupon,
    isFavorite,
    toggleFavorite,
    setSelectedSize
  };
})(window.Marea);
