(function (Marea) {
  "use strict";

  const { PRODUCT, SHIPPING, COUPONS } = Marea;
  const listeners = new Set();

  const state = {
    cart: [],
    favorites: new Set(),
    coupon: "",
    discount: 0,
    selectedSize: PRODUCT.defaultSize
  };

  function subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  function notify(type) {
    listeners.forEach((listener) => listener(type));
  }

  function getSubtotal() {
    return state.cart.reduce(
      (total, item) => total + PRODUCT.price * item.quantity,
      0
    );
  }

  function getShipping(subtotal = getSubtotal()) {
    return subtotal === 0 || subtotal >= SHIPPING.freeFrom ? 0 : SHIPPING.fee;
  }

  function getTotals() {
    const subtotal = getSubtotal();
    const shipping = getShipping(subtotal);
    const itemCount = state.cart.reduce(
      (count, item) => count + item.quantity,
      0
    );

    return {
      subtotal,
      shipping,
      itemCount,
      total: subtotal * (1 - state.discount) + shipping
    };
  }

  function addToCart(size = PRODUCT.defaultSize) {
    const item = state.cart.find((entry) => entry.size === size);

    if (item) {
      item.quantity += 1;
    } else {
      state.cart.push({ size, quantity: 1 });
    }

    notify("cart");
  }

  function changeQuantity(index, delta) {
    const item = state.cart[index];
    if (!item) return;

    item.quantity += delta;

    if (item.quantity < 1) {
      state.cart.splice(index, 1);
    }

    notify("cart");
  }

  function removeFromCart(index) {
    if (index < 0 || index >= state.cart.length) return;

    state.cart.splice(index, 1);
    notify("cart");
  }

  function clearCart() {
    state.cart = [];
    state.coupon = "";
    state.discount = 0;
    notify("cart");
  }

  function applyCoupon(code) {
    const normalized = code.trim().toUpperCase();
    const discount = COUPONS[normalized] || 0;

    state.coupon = discount ? normalized : "";
    state.discount = discount;
    notify("coupon");

    return { valid: discount > 0, code: normalized };
  }

  function toggleFavorite(key) {
    if (state.favorites.has(key)) {
      state.favorites.delete(key);
    } else {
      state.favorites.add(key);
    }

    notify("favorites");
    return state.favorites.has(key);
  }

  function setSelectedSize(size) {
    if (PRODUCT.sizes.includes(size)) {
      state.selectedSize = size;
    }
  }

  Marea.store = {
    state,
    subscribe,
    getTotals,
    addToCart,
    changeQuantity,
    removeFromCart,
    clearCart,
    applyCoupon,
    toggleFavorite,
    setSelectedSize
  };
})(window.Marea);
