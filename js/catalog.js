(function (Marea) {
  "use strict";

  var store = Marea.store;
  var ui = Marea.ui;
  var catalogData = Marea.catalogData;

  var state = {
    query: "",
    categoryId: "",
    sort: "nome-asc",
    favoritesOnly: false,
    slug: "",
    color: "",
    size: ""
  };

  var els = {};
  var initialized = false;

  function byId(id) {
    return document.getElementById(id);
  }

  function normalize(value) {
    return String(value == null ? "" : value)
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .trim();
  }

  function publicProducts() {
    return catalogData ? catalogData.getProducts() : [];
  }

  function activeCategories() {
    return catalogData ? catalogData.getCategories() : [];
  }

  function productById(id) {
    return catalogData ? catalogData.getProduct(id) : null;
  }

  function activeVariations(product) {
    return ((product && product.variacoes) || []).filter(function (variation) {
      return variation.ativo;
    });
  }

  function firstAvailable(product) {
    var available = activeVariations(product).filter(function (variation) {
      return Number(variation.estoque) > 0;
    });

    return available.filter(function (variation) {
      return String(variation.tamanho) === String(store.state.selectedSize);
    })[0] || available[0] || null;
  }

  function variationFor(product, color, size) {
    return activeVariations(product).filter(function (variation) {
      return String(variation.cor || "") === String(color || "") &&
        String(variation.tamanho) === String(size);
    })[0] || null;
  }

  function matches(product) {
    if (state.categoryId && Number(product.categoriaId) !== Number(state.categoryId)) {
      return false;
    }

    if (state.favoritesOnly && !store.isFavorite(product.id)) {
      return false;
    }

    var query = normalize(state.query);
    if (!query) return true;

    var haystack = normalize([
      product.nome,
      product.slug,
      product.categoriaNome,
      product.descricao,
      activeVariations(product).map(function (variation) {
        return [variation.cor, variation.tamanho, variation.sku].join(" ");
      }).join(" ")
    ].join(" "));

    return haystack.indexOf(query) >= 0;
  }

  function sortProducts(list) {
    var sorted = list.slice();

    sorted.sort(function (a, b) {
      if (state.sort === "preco-asc") {
        return (Number(a.preco) || 0) - (Number(b.preco) || 0) || a.id - b.id;
      }

      if (state.sort === "preco-desc") {
        return (Number(b.preco) || 0) - (Number(a.preco) || 0) || a.id - b.id;
      }

      if (state.sort === "recentes") {
        var timeA = new Date(a.criadoEm || 0).getTime() || 0;
        var timeB = new Date(b.criadoEm || 0).getTime() || 0;
        return timeB - timeA || b.id - a.id;
      }

      return String(a.nome || "").localeCompare(String(b.nome || ""), "pt-BR") ||
        a.id - b.id;
    });

    return sorted;
  }

  function visibleProducts(all) {
    var source = Array.isArray(all) ? all : publicProducts();
    return sortProducts(source.filter(matches));
  }

  function fillCategorySelect() {
    if (!els.category) return;

    var categories = activeCategories();
    var current = state.categoryId;

    els.category.innerHTML = '<option value="">Todas as categorias</option>' +
      categories.map(function (category) {
        return '<option value="' + category.id + '">' +
          ui.escapeHTML(category.nome) + "</option>";
      }).join("");

    var exists = categories.some(function (category) {
      return Number(category.id) === Number(current);
    });

    if (!exists) state.categoryId = "";
    els.category.value = state.categoryId ? String(state.categoryId) : "";
  }

  function updateNav() {
    document.querySelectorAll(".categories a").forEach(function (link) {
      link.removeAttribute("aria-current");

      if (!state.categoryId) return;

      var category = activeCategories().filter(function (entry) {
        return normalize(entry.nome) === normalize(link.textContent);
      })[0];

      if (category && Number(category.id) === Number(state.categoryId)) {
        link.setAttribute("aria-current", "page");
      }
    });
  }

  function render() {
    if (!initialized) return;

    fillCategorySelect();

    var all = publicProducts();
    var list = visibleProducts(all);

    ui.renderCatalog(list);

    if (els.count) {
      if (!catalogData.isLoaded()) {
        els.count.textContent = "Carregando…";
      } else {
        els.count.textContent = list.length === all.length
          ? all.length + " " + (all.length === 1 ? "produto" : "produtos")
          : list.length + " de " + all.length + " produtos";
      }
    }

    updateNav();
  }

  function setQuery(value) {
    state.query = String(value || "");
    render();
  }

  function setCategory(id) {
    state.categoryId = id ? Number(id) : "";
    render();
  }

  function setSort(value) {
    state.sort = String(value || "nome-asc");
    render();
  }

  function setFavoritesOnly(value) {
    state.favoritesOnly = Boolean(value);
    render();
  }

  function syncSelection(product) {
    if (!product) return null;

    var variations = activeVariations(product);
    var colors = variations.map(function (variation) {
      return variation.cor || "";
    }).filter(function (color, index, list) {
      return list.indexOf(color) === index;
    });

    if (colors.indexOf(state.color) < 0) {
      var stockedColor = colors.filter(function (color) {
        return variations.some(function (variation) {
          return String(variation.cor || "") === String(color) &&
            Number(variation.estoque) > 0;
        });
      })[0];

      state.color = stockedColor || colors[0] || "";
    }

    var sizes = variations
      .filter(function (variation) {
        return String(variation.cor || "") === String(state.color);
      })
      .map(function (variation) {
        return variation.tamanho;
      })
      .filter(function (size, index, list) {
        return list.indexOf(size) === index;
      });

    if (sizes.indexOf(state.size) < 0) {
      var stockedSize = sizes.filter(function (size) {
        var variation = variationFor(product, state.color, size);
        return variation && Number(variation.estoque) > 0;
      })[0];

      state.size = stockedSize || sizes[0] || "";
    }

    store.setSelectedSize(state.size);
    return variationFor(product, state.color, state.size);
  }

  function selectedProduct() {
    if (!catalogData || !catalogData.isLoaded()) return null;

    if (state.slug) {
      return catalogData.getProductBySlug(state.slug) ||
        (/^\d+$/.test(state.slug) ? productById(Number(state.slug)) : null);
    }

    return publicProducts()[0] || null;
  }

  function renderProduct() {
    if (!initialized) return;

    var product = selectedProduct();

    if (!product) {
      ui.renderProduct(null, { color: "", size: "" });
      return;
    }

    var variation = syncSelection(product);
    ui.renderProduct(product, {
      color: state.color,
      size: state.size,
      variation: variation
    });
  }

  function openProduct(ref, navigate) {
    var value = ref == null ? "" : String(ref);
    var product = /^\d+$/.test(value)
      ? productById(Number(value))
      : (catalogData ? catalogData.getProductBySlug(value) : null);

    state.slug = product ? String(product.slug || product.id) : value;
    state.color = "";
    state.size = "";

    if (product) {
      var variation = firstAvailable(product);
      store.setSelectedSize(variation ? variation.tamanho : "");
    }

    if (navigate !== false) {
      if (Marea.router) {
        Marea.router.navigate("produto/" + encodeURIComponent(state.slug));
      } else {
        window.location.hash = "#produto/" + encodeURIComponent(state.slug);
      }
    }

    renderProduct();
  }

  function openFromRoute(param) {
    state.slug = param ? decodeURIComponent(param) : "";
    state.color = "";
    state.size = "";
    renderProduct();
  }

  function bindCatalog() {
    if (!els.grid) return;

    els.grid.addEventListener("click", function (event) {
      if (!(event.target instanceof Element)) return;

      var favorite = event.target.closest("[data-favorite]");
      if (favorite) {
        store.toggleFavorite(favorite.getAttribute("data-favorite"));
        return;
      }

      var add = event.target.closest("[data-add-to-cart]");
      if (add) {
        if (add.disabled) return;

        var product = productById(add.getAttribute("data-add-to-cart"));
        var variation = firstAvailable(product);

        if (!variation) {
          ui.showToast("Produto esgotado");
          return;
        }

        var added = store.addToCart({ variacaoId: variation.id });
        ui.showToast(added ? "Adicionado ao carrinho" : "Estoque máximo disponível");
        return;
      }

      var link = event.target.closest("[data-product-link]");
      if (link) {
        event.preventDefault();
        openProduct(link.getAttribute("data-product-link"));
      }
    });
  }

  function bindProduct() {
    if (els.colors) {
      els.colors.addEventListener("change", function (event) {
        if (event.target.name !== "color") return;

        state.color = event.target.value;
        state.size = "";
        renderProduct();
      });
    }

    if (els.sizes) {
      els.sizes.addEventListener("change", function (event) {
        if (event.target.name !== "size") return;

        state.size = event.target.value;
        store.setSelectedSize(state.size);
        renderProduct();
      });
    }

    if (els.add) {
      els.add.addEventListener("click", function () {
        var product = selectedProduct();
        var variation = product ? variationFor(product, state.color, state.size) : null;

        if (!variation) {
          ui.showToast("Produto esgotado");
          return;
        }

        var added = store.addToCart({ variacaoId: variation.id });
        ui.showToast(added ? "Adicionado ao carrinho" : "Estoque máximo disponível");
      });
    }
  }

  function bindFilters() {
    if (els.category) {
      els.category.addEventListener("change", function () {
        setCategory(els.category.value);
      });
    }

    if (els.sort) {
      els.sort.value = state.sort;
      els.sort.addEventListener("change", function () {
        setSort(els.sort.value);
      });
    }

    if (els.favorites) {
      els.favorites.addEventListener("change", function () {
        setFavoritesOnly(els.favorites.checked);
      });
    }

    document.querySelectorAll(".categories a").forEach(function (link) {
      link.addEventListener("click", function () {
        var category = activeCategories().filter(function (entry) {
          return normalize(entry.nome) === normalize(link.textContent);
        })[0];

        setCategory(category ? category.id : "");
      });
    });
  }

  function init() {
    if (initialized) return;

    els.grid = byId("product-grid");
    if (!els.grid) return;

    els.category = byId("catalog-category");
    els.sort = byId("catalog-sort");
    els.favorites = byId("catalog-favorites");
    els.count = byId("catalog-count");
    els.colors = byId("product-colors");
    els.sizes = byId("product-sizes");
    els.add = byId("add-to-cart");

    initialized = true;

    bindCatalog();
    bindProduct();
    bindFilters();

    store.subscribe(function (type) {
      if (type === "favorites") render();
    });

    if (catalogData && typeof catalogData.subscribe === "function") {
      catalogData.subscribe(function () {
        render();

        if (Marea.router && Marea.router.currentRoute() === "produto") {
          renderProduct();
        }
      });
    }

    if (catalogData) {
      catalogData.load().catch(function (erro) {
        if (erro && erro.message) ui.showToast(erro.message);
        render();
      });
    }

    render();
  }

  Marea.catalog = {
    init: init,
    render: render,
    renderProduct: renderProduct,
    openProduct: openProduct,
    openFromRoute: openFromRoute,
    setQuery: setQuery,
    setCategory: setCategory,
    setSort: setSort,
    setFavoritesOnly: setFavoritesOnly,
    getVisibleProducts: visibleProducts
  };
})(window.Marea);
