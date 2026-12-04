(function (Marea) {
  "use strict";

  var api = Marea.api;
  var listeners = new Set();
  var products = [];
  var categories = [];
  var loaded = false;
  var loading = null;
  var error = null;

  function notify(type) {
    listeners.forEach(function (listener) {
      try {
        listener(type || "catalog");
      } catch (erro) {
        /* Um listener com problema não deve impedir os demais. */
      }
    });
  }

  function load(force) {
    if (loading) return loading;
    if (loaded && !force) return Promise.resolve({ products: products, categories: categories });

    error = null;

    loading = Promise.all([
      api.fetchAll("/produtos", { sort: "nome,asc" }),
      api.fetchAll("/categorias", { sort: "nome,asc" })
    ]).then(function (result) {
      products = result[0].filter(function (product) {
        return product && product.ativo && product.publicado;
      });
      categories = result[1].filter(function (category) {
        return category && category.ativo;
      });
      loaded = true;
      notify("catalog");
      return { products: products, categories: categories };
    }).catch(function (erro) {
      error = erro;
      notify("error");
      throw erro;
    }).finally(function () {
      loading = null;
    });

    return loading;
  }

  function getProducts() {
    return products.slice();
  }

  function getCategories() {
    return categories.slice();
  }

  function getProduct(id) {
    return products.filter(function (product) {
      return Number(product.id) === Number(id);
    })[0] || null;
  }

  function getProductBySlug(slug) {
    return products.filter(function (product) {
      return String(product.slug) === String(slug);
    })[0] || null;
  }

  function categoryName(categoryId) {
    var category = categories.filter(function (entry) {
      return Number(entry.id) === Number(categoryId);
    })[0];

    return category ? category.nome : "";
  }

  function subscribe(listener) {
    listeners.add(listener);
    return function () {
      listeners.delete(listener);
    };
  }

  Marea.catalogData = {
    load: load,
    getProducts: getProducts,
    getCategories: getCategories,
    getProduct: getProduct,
    getProductBySlug: getProductBySlug,
    categoryName: categoryName,
    isLoading: function () { return Boolean(loading); },
    getError: function () { return error; },
    isLoaded: function () { return loaded; },
    subscribe: subscribe
  };
})(window.Marea);
