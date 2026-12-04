(function (Marea) {
  "use strict";

  var data = Marea.adminData;
  var session = Marea.session;
  var ui = Marea.ui;

  var STATUS_CLASS = {
    AGUARDANDO_PAGAMENTO: "admin-status--aguardando",
    PAGO: "admin-status--pago",
    EM_SEPARACAO: "admin-status--separacao",
    ENVIADO: "admin-status--enviado",
    ENTREGUE: "admin-status--entregue",
    CANCELADO: "admin-status--cancelado"
  };

  var PAYMENT_LABELS = {
    pix: "Pix",
    cartao: "Cartão",
    boleto: "Boleto"
  };

  var els = {};
  var initialized = false;
  var activeTab = "produtos";
  var productFilters = { search: "", category: "", status: "" };
  var orderFilter = "";
  var userSearch = "";
  var editing = { product: null, category: null, order: null, user: null };

  function byId(id) {
    return document.getElementById(id);
  }

  function escapeHTML(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (char) {
      return {
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
      }[char];
    });
  }

  function money(value) {
    return ui.formatBRL(Number(value) || 0);
  }

  function formatDate(value, withTime) {
    var date = new Date(value);
    if (!isFinite(date.getTime())) return "—";

    try {
      return new Intl.DateTimeFormat("pt-BR", withTime
        ? { dateStyle: "short", timeStyle: "short" }
        : { dateStyle: "short" }
      ).format(date);
    } catch (erro) {
      return date.toLocaleDateString("pt-BR");
    }
  }

  function statusLabel(status) {
    return data.ORDER_STATUS_LABELS[status] || status;
  }

  function statusBadge(status) {
    return '<span class="admin-status ' + (STATUS_CLASS[status] || "") + '">' +
      escapeHTML(statusLabel(status)) + "</span>";
  }

  function flagBadge(on, onLabel, offLabel) {
    return '<span class="admin-pill ' + (on ? "admin-pill--on" : "admin-pill--off") + '">' +
      (on ? onLabel : offLabel) + "</span>";
  }

  function toast(message) {
    ui.showToast(message);
  }

  function scrollTo(element) {
    if (element && element.scrollIntoView) {
      element.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  function focus(element) {
    if (!element) return;

    try {
      element.focus({ preventScroll: true });
    } catch (erro) {
      element.focus();
    }
  }

  /* Erros de formulário ----------------------------------------------------- */

  function errorEntry(elementId, inputId) {
    return { element: byId(elementId), input: inputId ? byId(inputId) : null };
  }

  function clearErrors(map) {
    Object.keys(map).forEach(function (key) {
      var entry = map[key];
      if (entry.element) entry.element.textContent = "";
      if (entry.input) entry.input.setAttribute("aria-invalid", "false");
    });
  }

  function showError(map, field, message) {
    var entry = map[field];

    if (!entry) {
      toast(message);
      return;
    }

    if (entry.element) entry.element.textContent = message || "";
    if (entry.input) {
      entry.input.setAttribute("aria-invalid", message ? "true" : "false");
    }
  }

  /* Cache ------------------------------------------------------------------ */

  function cacheElements() {
    els.root = byId("admin-modules");
    if (!els.root) return;

    els.summary = byId("admin-data-summary");
    els.tabs = Array.prototype.slice.call(els.root.querySelectorAll("[data-admin-tab]"));
    els.panels = Array.prototype.slice.call(els.root.querySelectorAll("[data-admin-panel]"));

    els.productSearch = byId("admin-produtos-busca");
    els.productCategoryFilter = byId("admin-produtos-categoria");
    els.productStatusFilter = byId("admin-produtos-status");
    els.productNew = byId("admin-produto-new");
    els.productSummary = byId("admin-produtos-resumo");
    els.productList = byId("admin-produtos-lista");
    els.productEmpty = byId("admin-produtos-vazio");

    els.productEditor = byId("admin-produto-editor");
    els.productTitle = byId("admin-produto-titulo");
    els.productForm = byId("admin-produto-form");
    els.productId = byId("admin-produto-id");
    els.productName = byId("admin-produto-nome");
    els.productSlug = byId("admin-produto-slug");
    els.productCategory = byId("admin-produto-categoria");
    els.productPrice = byId("admin-produto-preco");
    els.productStock = byId("admin-produto-estoque");
    els.productImage = byId("admin-produto-imagem");
    els.productDescription = byId("admin-produto-descricao");
    els.productMeasures = byId("admin-produto-medidas");
    els.variationsList = byId("admin-variacoes-lista");
    els.variationAdd = byId("admin-variacao-add");
    els.productActive = byId("admin-produto-ativo");
    els.productPublished = byId("admin-produto-publicado");
    els.productCancel = byId("admin-produto-cancelar");

    els.productErrors = {
      nome: errorEntry("admin-produto-nome-erro", "admin-produto-nome"),
      slug: errorEntry("admin-produto-slug-erro", "admin-produto-slug"),
      categoria: errorEntry("admin-produto-categoria-erro", "admin-produto-categoria"),
      preco: errorEntry("admin-produto-preco-erro", "admin-produto-preco"),
      estoque: errorEntry("admin-produto-estoque-erro", "admin-produto-estoque"),
      imagem: errorEntry("admin-produto-imagem-erro", "admin-produto-imagem"),
      variacoes: errorEntry("admin-produto-variacoes-erro", null)
    };

    els.categoryNew = byId("admin-categoria-new");
    els.categorySummary = byId("admin-categorias-resumo");
    els.categoryList = byId("admin-categorias-lista");
    els.categoryEmpty = byId("admin-categorias-vazio");
    els.categoryEditor = byId("admin-categoria-editor");
    els.categoryTitle = byId("admin-categoria-titulo");
    els.categoryForm = byId("admin-categoria-form");
    els.categoryId = byId("admin-categoria-id");
    els.categoryName = byId("admin-categoria-nome");
    els.categorySlug = byId("admin-categoria-slug");
    els.categoryDescription = byId("admin-categoria-descricao");
    els.categoryActive = byId("admin-categoria-ativo");
    els.categoryCancel = byId("admin-categoria-cancelar");

    els.categoryErrors = {
      nome: errorEntry("admin-categoria-nome-erro", "admin-categoria-nome"),
      slug: errorEntry("admin-categoria-slug-erro", "admin-categoria-slug")
    };

    els.orderStatusFilter = byId("admin-pedidos-status");
    els.orderSummary = byId("admin-pedidos-resumo");
    els.orderList = byId("admin-pedidos-lista");
    els.orderEmpty = byId("admin-pedidos-vazio");
    els.orderDetail = byId("admin-pedido-detalhe");
    els.orderTitle = byId("admin-pedido-titulo");
    els.orderContent = byId("admin-pedido-conteudo");
    els.orderClose = byId("admin-pedido-fechar");

    els.userSearch = byId("admin-usuarios-busca");
    els.userSummary = byId("admin-usuarios-resumo");
    els.userList = byId("admin-usuarios-lista");
    els.userEmpty = byId("admin-usuarios-vazio");
    els.userEditor = byId("admin-usuario-editor");
    els.userTitle = byId("admin-usuario-titulo");
    els.userForm = byId("admin-usuario-form");
    els.userId = byId("admin-usuario-id");
    els.userName = byId("admin-usuario-nome");
    els.userEmail = byId("admin-usuario-email");
    els.userProfile = byId("admin-usuario-perfil");
    els.userActive = byId("admin-usuario-ativo");
    els.userNotice = byId("admin-usuario-aviso");
    els.userCancel = byId("admin-usuario-cancelar");

    els.userErrors = {
      nome: errorEntry("admin-usuario-nome-erro", "admin-usuario-nome"),
      email: errorEntry("admin-usuario-email-erro", "admin-usuario-email"),
      perfil: errorEntry("admin-usuario-perfil-erro", "admin-usuario-perfil")
    };
  }

  /* Abas ------------------------------------------------------------------- */

  function setTab(name) {
    activeTab = name;

    els.tabs.forEach(function (tab) {
      var selected = tab.getAttribute("data-admin-tab") === name;
      tab.setAttribute("aria-selected", String(selected));
      tab.classList.toggle("is-active", selected);
    });

    els.panels.forEach(function (panel) {
      panel.hidden = panel.getAttribute("data-admin-panel") !== name;
    });
  }

  /* Resumo ----------------------------------------------------------------- */

  function renderSummary() {
    if (!els.summary) return;

    var summary = data.getSummary();

    function stat(value, label, note) {
      return '<span class="admin-stat">' +
        "<strong>" + value + "</strong>" +
        "<span>" + label + "</span>" +
        "<small>" + note + "</small>" +
        "</span>";
    }

    els.summary.innerHTML =
      stat(summary.produtos, "produtos", summary.publicados + " publicados") +
      stat(summary.categorias, "categorias", summary.categoriasAtivas + " ativas") +
      stat(summary.pedidos, "pedidos", summary.aguardando + " aguardando") +
      stat(summary.usuarios, "usuários", summary.usuariosAtivos + " ativos");
  }

  /* Produtos --------------------------------------------------------------- */

  function fillProductCategoryFilter() {
    if (!els.productCategoryFilter) return;

    var categories = data.getCategories();
    var current = productFilters.category;
    var exists = categories.some(function (category) {
      return String(category.id) === String(current);
    });

    els.productCategoryFilter.innerHTML =
      '<option value="">Todas as categorias</option>' +
      categories.map(function (category) {
        return '<option value="' + category.id + '">' + escapeHTML(category.nome) + "</option>";
      }).join("");

    if (current && exists) els.productCategoryFilter.value = current;
  }

  function productRow(product) {
    var status = flagBadge(product.publicado, "Publicado", "Rascunho") + " " +
      flagBadge(product.ativo, "Ativo", "Inativo");

    return "<tr>" +
      "<td>" +
        "<strong>" + escapeHTML(product.nome) + "</strong>" +
        '<span class="admin-table__sub">' + escapeHTML(product.slug) + "</span>" +
      "</td>" +
      "<td>" + escapeHTML(product.categoriaNome) + "</td>" +
      "<td>" + money(product.preco) + "</td>" +
      "<td>" + product.estoque +
        '<span class="admin-table__sub">' +
        (product.variacoes.length ? product.variacoes.length + " variações" : "sem variações") +
        "</span></td>" +
      '<td><div class="admin-table__badges">' + status + "</div></td>" +
      '<td><div class="admin-table__actions">' +
        '<button type="button" class="button button--ghost button--small" data-product-action="edit" data-product-id="' + product.id + '">Editar</button>' +
        '<button type="button" class="button button--ghost button--small" data-product-action="toggle-publicado" data-product-id="' + product.id + '">' +
          (product.publicado ? "Despublicar" : "Publicar") +
        "</button>" +
        '<button type="button" class="button button--ghost button--small" data-product-action="toggle-ativo" data-product-id="' + product.id + '">' +
          (product.ativo ? "Desativar" : "Ativar") +
        "</button>" +
        '<button type="button" class="button button--ghost button--small admin-danger" data-product-action="delete" data-product-id="' + product.id + '">Excluir</button>' +
      "</div></td>" +
    "</tr>";
  }

  function renderProducts() {
    if (!els.productList) return;

    fillProductCategoryFilter();

    var search = productFilters.search.toLowerCase();
    var category = productFilters.category;
    var status = productFilters.status;

    var all = data.getProducts();
    var list = all.filter(function (product) {
      if (search) {
        var haystack = (product.nome + " " + product.slug + " " + product.variacoes.map(function (variation) {
          return variation.sku;
        }).join(" ")).toLowerCase();

        if (haystack.indexOf(search) < 0) return false;
      }

      if (category && String(product.categoriaId) !== String(category)) return false;
      if (status === "publicado" && !product.publicado) return false;
      if (status === "rascunho" && product.publicado) return false;
      if (status === "inativo" && product.ativo) return false;

      return true;
    });

    els.productSummary.textContent = list.length + " de " + all.length + " produtos";
    els.productEmpty.hidden = list.length > 0;
    els.productList.innerHTML = list.map(productRow).join("");
  }

  function fillProductCategorySelect(selectedId) {
    if (!els.productCategory) return;

    var categories = data.getCategories();

    els.productCategory.innerHTML = categories.length
      ? categories.map(function (category) {
          return '<option value="' + category.id + '">' +
            escapeHTML(category.nome) + (category.ativo ? "" : " (inativa)") +
            "</option>";
        }).join("")
      : '<option value="">Cadastre uma categoria primeiro</option>';

    if (selectedId) {
      els.productCategory.value = String(selectedId);
    } else if (categories.length) {
      var firstActive = categories.filter(function (category) {
        return category.ativo;
      })[0] || categories[0];

      els.productCategory.value = String(firstActive.id);
    }
  }

  function variationRow(variation) {
    var item = variation || {};
    var id = item.id ? ' data-variation-id="' + item.id + '"' : "";

    return '<div class="variation-row" data-variation-row' + id + ">" +
      '<label class="field"><span>Cor</span><input data-variation-field="cor" maxlength="40" value="' +
        escapeHTML(item.cor || "") + '"></label>' +
      '<label class="field"><span>Tamanho</span><input data-variation-field="tamanho" maxlength="20" value="' +
        escapeHTML(item.tamanho || "") + '"></label>' +
      '<label class="field"><span>SKU</span><input data-variation-field="sku" maxlength="60" spellcheck="false" value="' +
        escapeHTML(item.sku || "") + '"></label>' +
      '<label class="field"><span>Estoque</span><input data-variation-field="estoque" type="number" min="0" step="1" value="' +
        Math.max(0, Math.floor(Number(item.estoque) || 0)) + '"></label>' +
      '<label class="check variation-row__active"><input type="checkbox" data-variation-field="ativo"' +
        (item.ativo === false ? "" : " checked") + "><span>Ativo</span></label>" +
      '<button type="button" class="button button--ghost button--small" data-variation-remove>Remover</button>' +
    "</div>";
  }

  function variationStockTotal() {
    return Array.prototype.reduce.call(
      els.variationsList.querySelectorAll('[data-variation-field="estoque"]'),
      function (total, input) {
        return total + Math.max(0, Math.floor(Number(input.value) || 0));
      },
      0
    );
  }

  function syncStockField() {
    var hasVariations = Boolean(els.variationsList.querySelector("[data-variation-row]"));

    if (hasVariations) {
      els.productStock.value = variationStockTotal();
    }

    els.productStock.disabled = hasVariations;
  }

  function renderVariations(variations) {
    if (!els.variationsList) return;

    if (!variations || !variations.length) {
      els.variationsList.innerHTML =
        '<p class="muted admin-variacoes__vazio">Nenhuma variação cadastrada. O estoque usa o campo acima.</p>';
      syncStockField();
      return;
    }

    els.variationsList.innerHTML = variations.map(variationRow).join("");
    syncStockField();
  }

  function collectVariations() {
    return Array.prototype.map.call(
      els.variationsList.querySelectorAll("[data-variation-row]"),
      function (row) {
        function value(field) {
          var input = row.querySelector('[data-variation-field="' + field + '"]');
          return input ? input.value : "";
        }

        var active = row.querySelector('[data-variation-field="ativo"]');
        var id = row.getAttribute("data-variation-id");

        return {
          id: id ? Number(id) : null,
          cor: value("cor").trim(),
          tamanho: value("tamanho").trim(),
          sku: value("sku").trim(),
          estoque: Math.max(0, Math.floor(Number(value("estoque")) || 0)),
          ativo: active ? active.checked : true
        };
      }
    );
  }

  function openProduct(id) {
    var product = id != null ? data.getProduct(id) : null;

    editing.product = product ? product.id : null;
    els.productForm.reset();
    clearErrors(els.productErrors);

    els.productId.value = product ? product.id : "";
    els.productTitle.textContent = product ? "Editar produto" : "Novo produto";
    els.productName.value = product ? product.nome : "";
    els.productSlug.value = product ? product.slug : "";
    els.productPrice.value = product ? product.preco : "";
    els.productStock.value = product ? product.estoque : 0;
    els.productImage.value = product ? product.imagemUrl : "img/produto.jpg";
    els.productDescription.value = product ? product.descricao : "";
    els.productMeasures.value = product ? product.guiaMedidas : "";
    els.productActive.checked = product ? product.ativo : true;
    els.productPublished.checked = product ? product.publicado : true;

    fillProductCategorySelect(product ? product.categoriaId : null);
    renderVariations(product ? product.variacoes : []);

    els.productEditor.hidden = false;
    focus(els.productName);
    scrollTo(els.productEditor);
  }

  function closeProduct() {
    if (!els.productEditor) return;

    editing.product = null;
    els.productEditor.hidden = true;
    els.productForm.reset();
    clearErrors(els.productErrors);
  }

  function onProductSubmit(event) {
    event.preventDefault();
    clearErrors(els.productErrors);

    try {
      data.saveProduct({
        id: els.productId.value ? Number(els.productId.value) : null,
        nome: els.productName.value,
        slug: els.productSlug.value,
        categoriaId: Number(els.productCategory.value),
        preco: els.productPrice.value,
        estoque: els.productStock.value,
        imagemUrl: els.productImage.value,
        descricao: els.productDescription.value,
        guiaMedidas: els.productMeasures.value,
        ativo: els.productActive.checked,
        publicado: els.productPublished.checked,
        variacoes: collectVariations()
      });

      var wasEditing = Boolean(editing.product);
      closeProduct();
      renderAll();
      toast(wasEditing ? "Produto atualizado." : "Produto criado.");
    } catch (erro) {
      showError(els.productErrors, erro.field, erro.message || "Não foi possível salvar o produto.");
    }
  }

  function onProductListClick(event) {
    var button = event.target.closest("[data-product-action]");
    if (!button) return;

    var id = Number(button.getAttribute("data-product-id"));
    var action = button.getAttribute("data-product-action");
    var product = data.getProduct(id);

    if (!product) return;

    if (action === "edit") {
      openProduct(id);
      return;
    }

    if (action === "toggle-publicado") {
      data.setProductFlag(id, "publicado", !product.publicado);
      toast(product.publicado ? "Produto despublicado." : "Produto publicado.");
      return;
    }

    if (action === "toggle-ativo") {
      data.setProductFlag(id, "ativo", !product.ativo);
      toast(product.ativo ? "Produto desativado." : "Produto ativado.");
      return;
    }

    if (action === "delete") {
      if (!window.confirm('Excluir o produto "' + product.nome + '"? Esta ação não pode ser desfeita.')) {
        return;
      }

      if (editing.product === id) closeProduct();
      data.deleteProduct(id);
      toast("Produto excluído.");
    }
  }

  /* Categorias ------------------------------------------------------------- */

  function categoryRow(category, productCount) {
    return "<tr>" +
      "<td>" +
        "<strong>" + escapeHTML(category.nome) + "</strong>" +
        '<span class="admin-table__sub">' + escapeHTML(category.slug) + "</span>" +
      "</td>" +
      "<td>" + productCount + "</td>" +
      '<td><div class="admin-table__badges">' +
        flagBadge(category.ativo, "Ativa", "Inativa") +
      "</div></td>" +
      '<td><div class="admin-table__actions">' +
        '<button type="button" class="button button--ghost button--small" data-category-action="edit" data-category-id="' + category.id + '">Editar</button>' +
        '<button type="button" class="button button--ghost button--small" data-category-action="toggle" data-category-id="' + category.id + '">' +
          (category.ativo ? "Desativar" : "Ativar") +
        "</button>" +
        '<button type="button" class="button button--ghost button--small admin-danger" data-category-action="delete" data-category-id="' + category.id + '">Excluir</button>' +
      "</div></td>" +
    "</tr>";
  }

  function renderCategories() {
    if (!els.categoryList) return;

    var categories = data.getCategories();
    var products = data.getProducts();
    var counts = {};

    products.forEach(function (product) {
      counts[product.categoriaId] = (counts[product.categoriaId] || 0) + 1;
    });

    els.categorySummary.textContent = categories.length + " categorias";
    els.categoryEmpty.hidden = categories.length > 0;
    els.categoryList.innerHTML = categories.map(function (category) {
      return categoryRow(category, counts[category.id] || 0);
    }).join("");
  }

  function openCategory(id) {
    var category = id != null ? data.getCategory(id) : null;

    editing.category = category ? category.id : null;
    els.categoryForm.reset();
    clearErrors(els.categoryErrors);

    els.categoryId.value = category ? category.id : "";
    els.categoryTitle.textContent = category ? "Editar categoria" : "Nova categoria";
    els.categoryName.value = category ? category.nome : "";
    els.categorySlug.value = category ? category.slug : "";
    els.categoryDescription.value = category ? category.descricao : "";
    els.categoryActive.checked = category ? category.ativo : true;

    els.categoryEditor.hidden = false;
    focus(els.categoryName);
    scrollTo(els.categoryEditor);
  }

  function closeCategory() {
    if (!els.categoryEditor) return;

    editing.category = null;
    els.categoryEditor.hidden = true;
    els.categoryForm.reset();
    clearErrors(els.categoryErrors);
  }

  function onCategorySubmit(event) {
    event.preventDefault();
    clearErrors(els.categoryErrors);

    try {
      data.saveCategory({
        id: els.categoryId.value ? Number(els.categoryId.value) : null,
        nome: els.categoryName.value,
        slug: els.categorySlug.value,
        descricao: els.categoryDescription.value,
        ativo: els.categoryActive.checked
      });

      var wasEditing = Boolean(editing.category);
      closeCategory();
      renderAll();
      toast(wasEditing ? "Categoria atualizada." : "Categoria criada.");
    } catch (erro) {
      showError(els.categoryErrors, erro.field, erro.message || "Não foi possível salvar a categoria.");
    }
  }

  function onCategoryListClick(event) {
    var button = event.target.closest("[data-category-action]");
    if (!button) return;

    var id = Number(button.getAttribute("data-category-id"));
    var action = button.getAttribute("data-category-action");
    var category = data.getCategory(id);

    if (!category) return;

    if (action === "edit") {
      openCategory(id);
      return;
    }

    if (action === "toggle") {
      data.saveCategory({
        id: category.id,
        nome: category.nome,
        slug: category.slug,
        descricao: category.descricao,
        ativo: !category.ativo
      });
      toast(category.ativo ? "Categoria desativada." : "Categoria ativada.");
      return;
    }

    if (action === "delete") {
      if (!window.confirm('Excluir a categoria "' + category.nome + '"?')) return;

      var result = data.deleteCategory(id);

      if (!result.ok) {
        toast(result.reason);
        return;
      }

      if (editing.category === id) closeCategory();
      toast("Categoria excluída.");
    }
  }

  /* Pedidos ---------------------------------------------------------------- */

  function fillOrderStatusFilter() {
    if (!els.orderStatusFilter) return;

    var current = orderFilter;
    els.orderStatusFilter.innerHTML =
      '<option value="">Todos os status</option>' +
      data.ORDER_STATUS.map(function (status) {
        return '<option value="' + status + '">' + escapeHTML(statusLabel(status)) + "</option>";
      }).join("");

    els.orderStatusFilter.value = current;
  }

  function statusOptions(selected) {
    var statuses = [selected].concat(data.getNextStatuses(selected));

    return statuses.map(function (status) {
      return '<option value="' + status + '"' +
        (status === selected ? " selected disabled" : "") + ">" +
        escapeHTML(statusLabel(status)) + "</option>";
    }).join("");
  }

  function statusSelectDisabled(selected) {
    return data.getNextStatuses(selected).length ? "" : " disabled";
  }

  function orderRow(order) {
    return "<tr>" +
      "<td><strong>" + escapeHTML(order.numero) + "</strong></td>" +
      "<td>" +
        escapeHTML(order.clienteNome) +
        (order.clienteEmail ? '<span class="admin-table__sub">' + escapeHTML(order.clienteEmail) + "</span>" : "") +
      "</td>" +
      "<td>" + formatDate(order.criadoEm) + "</td>" +
      "<td>" + money(order.total) + "</td>" +
      '<td><div class="admin-status-cell">' +
        statusBadge(order.status) +
        '<select class="admin-status-select" data-order-status="' + order.id + '" aria-label="Status do pedido ' + escapeHTML(order.numero) + '"' + statusSelectDisabled(order.status) + ">" +
          statusOptions(order.status) +
        "</select>" +
      "</div></td>" +
      '<td><div class="admin-table__actions">' +
        '<button type="button" class="button button--ghost button--small" data-order-action="view" data-order-id="' + order.id + '">Detalhes</button>' +
      "</div></td>" +
    "</tr>";
  }

  function renderOrders() {
    if (!els.orderList) return;

    fillOrderStatusFilter();

    var all = data.getOrders();
    var list = all.filter(function (order) {
      return !orderFilter || order.status === orderFilter;
    });

    els.orderSummary.textContent = list.length + " de " + all.length + " pedidos";
    els.orderEmpty.hidden = list.length > 0;
    els.orderList.innerHTML = list.map(orderRow).join("");
  }

  function renderOrderDetail() {
    if (!els.orderDetail) return;

    if (editing.order == null) {
      els.orderDetail.hidden = true;
      return;
    }

    var order = data.getOrder(editing.order);

    if (!order) {
      editing.order = null;
      els.orderDetail.hidden = true;
      return;
    }

    els.orderTitle.textContent = "Pedido " + order.numero;

    var items = order.itens.map(function (item) {
      return '<div class="admin-order__item">' +
        "<span>" + item.quantidade + "× " + escapeHTML(item.nome) +
        (item.tamanho ? " (" + escapeHTML(item.tamanho) + ")" : "") + "</span>" +
        "<strong>" + money(item.preco * item.quantidade) + "</strong>" +
      "</div>";
    }).join("");

    var address = order.endereco.endereco || "—";
    if (order.endereco.numero) {
      address += " · Nº " + order.endereco.numero;
    }

    els.orderContent.innerHTML =
      '<div class="admin-order__grid">' +
        "<div><h3>Cliente</h3>" +
          "<p><strong>" + escapeHTML(order.clienteNome) + "</strong>" +
          (order.clienteEmail ? '<br><span class="muted">' + escapeHTML(order.clienteEmail) + "</span>" : "") +
          "</p></div>" +
        "<div><h3>Entrega</h3><p>" + escapeHTML(address) +
          (order.endereco.cep ? '<br><span class="muted">CEP ' + escapeHTML(order.endereco.cep) + "</span>" : "") +
          "</p></div>" +
        "<div><h3>Pagamento</h3><p>" +
          escapeHTML(PAYMENT_LABELS[order.pagamento] || order.pagamento || "—") +
          '<br><span class="muted">Criado em ' + formatDate(order.criadoEm, true) + "</span></p></div>" +
        "<div><h3>Status</h3>" +
          '<select id="admin-pedido-status" class="admin-status-select" aria-label="Status do pedido"' + statusSelectDisabled(order.status) + ">" +
            statusOptions(order.status) +
          "</select></div>" +
      "</div>" +
      "<h3>Itens</h3>" +
      '<div class="admin-order__items">' + items + "</div>" +
      '<div class="admin-order__totals">' +
        '<div class="summary-row"><span>Subtotal</span><span>' + money(order.subtotal) + "</span></div>" +
        '<div class="summary-row"><span>Frete</span><span>' + (order.frete ? money(order.frete) : "Grátis") + "</span></div>" +
        '<div class="summary-row"><span>Desconto</span><span>' + (order.desconto ? "− " + money(order.desconto) : "—") + "</span></div>" +
        '<div class="summary-row summary-row--total"><span>Total</span><span>' + money(order.total) + "</span></div>" +
      "</div>";

    els.orderDetail.hidden = false;
  }

  function openOrder(id) {
    editing.order = Number(id);
    renderOrderDetail();
    scrollTo(els.orderDetail);
  }

  function closeOrder() {
    editing.order = null;
    if (els.orderDetail) els.orderDetail.hidden = true;
  }

  function updateOrderStatus(id, status) {
    try {
      data.updateOrderStatus(id, status);
      toast("Status do pedido atualizado.");
    } catch (erro) {
      toast(erro.message || "Não foi possível atualizar o status.");
      renderOrders();
      renderOrderDetail();
    }
  }

  /* Usuários --------------------------------------------------------------- */

  function userRow(user) {
    var self = Number(user.id) === Number(session.getUserId());

    return "<tr>" +
      "<td>" +
        "<strong>" + escapeHTML(user.nome) + (self ? " (você)" : "") + "</strong>" +
      "</td>" +
      "<td>" + escapeHTML(user.email) + "</td>" +
      "<td>" + escapeHTML(data.PROFILE_LABELS[user.tipoPerfil] || user.tipoPerfil) + "</td>" +
      '<td><div class="admin-table__badges">' +
        flagBadge(user.ativo, "Ativo", "Inativo") +
      "</div></td>" +
      "<td>" + formatDate(user.criadoEm) + "</td>" +
      '<td><div class="admin-table__actions">' +
        '<button type="button" class="button button--ghost button--small" data-user-action="edit" data-user-id="' + user.id + '">Editar</button>' +
        '<button type="button" class="button button--ghost button--small' + (self ? "" : " admin-danger") + '" data-user-action="toggle" data-user-id="' + user.id + '"' +
          (self ? ' disabled title="Você não pode desativar a própria conta"' : "") + ">" +
          (user.ativo ? "Desativar" : "Ativar") +
        "</button>" +
      "</div></td>" +
    "</tr>";
  }

  function renderUsers() {
    if (!els.userList) return;

    var search = userSearch.toLowerCase();
    var all = data.listUsers();
    var list = all.filter(function (user) {
      if (!search) return true;
      return (user.nome + " " + user.email).toLowerCase().indexOf(search) >= 0;
    });

    els.userSummary.textContent = list.length + " de " + all.length + " usuários";
    els.userEmpty.hidden = list.length > 0;
    els.userList.innerHTML = list.map(userRow).join("");
  }

  function openUser(id) {
    var user = data.listUsers().filter(function (item) {
      return Number(item.id) === Number(id);
    })[0];

    if (!user) return;

    var self = Number(user.id) === Number(session.getUserId());

    editing.user = user.id;
    els.userForm.reset();
    clearErrors(els.userErrors);

    els.userId.value = user.id;
    els.userTitle.textContent = self ? "Editar minha conta" : "Editar usuário";
    els.userName.value = user.nome;
    els.userEmail.value = user.email;
    els.userProfile.value = user.tipoPerfil;
    els.userActive.value = user.ativo ? "true" : "false";
    els.userProfile.disabled = self;
    els.userActive.disabled = self;
    els.userNotice.hidden = !self;

    els.userEditor.hidden = false;
    focus(els.userName);
    scrollTo(els.userEditor);
  }

  function closeUser() {
    if (!els.userEditor) return;

    editing.user = null;
    els.userEditor.hidden = true;
    els.userForm.reset();
    els.userProfile.disabled = false;
    els.userActive.disabled = false;
    els.userNotice.hidden = true;
    clearErrors(els.userErrors);
  }

  function onUserSubmit(event) {
    event.preventDefault();
    clearErrors(els.userErrors);

    var id = Number(els.userId.value);

    try {
      data.updateUser(id, {
        nome: els.userName.value,
        email: els.userEmail.value,
        tipoPerfil: els.userProfile.value,
        ativo: els.userActive.value === "true"
      });

      closeUser();
      renderAll();
      toast("Usuário atualizado.");
    } catch (erro) {
      showError(els.userErrors, erro.field, erro.message || "Não foi possível salvar o usuário.");
    }
  }

  function onUserListClick(event) {
    var button = event.target.closest("[data-user-action]");
    if (!button || button.disabled) return;

    var id = Number(button.getAttribute("data-user-id"));
    var action = button.getAttribute("data-user-action");
    var user = data.listUsers().filter(function (item) {
      return Number(item.id) === id;
    })[0];

    if (!user) return;

    if (action === "edit") {
      openUser(id);
      return;
    }

    if (action === "toggle") {
      if (Number(user.id) === Number(session.getUserId())) {
        toast("Você não pode desativar a própria conta.");
        return;
      }

      try {
        data.updateUser(user.id, { ativo: !user.ativo });
        toast(user.ativo ? "Usuário desativado." : "Usuário ativado.");
      } catch (erro) {
        toast(erro.message || "Não foi possível alterar o usuário.");
      }
    }
  }

  /* Eventos ---------------------------------------------------------------- */

  function bind() {
    els.tabs.forEach(function (tab) {
      tab.addEventListener("click", function () {
        setTab(tab.getAttribute("data-admin-tab"));
      });
    });

    els.productNew.addEventListener("click", function () {
      openProduct(null);
    });

    els.productForm.addEventListener("submit", onProductSubmit);
    els.productCancel.addEventListener("click", closeProduct);
    els.productList.addEventListener("click", onProductListClick);

    els.productSearch.addEventListener("input", function () {
      productFilters.search = els.productSearch.value.trim();
      renderProducts();
    });

    els.productCategoryFilter.addEventListener("change", function () {
      productFilters.category = els.productCategoryFilter.value;
      renderProducts();
    });

    els.productStatusFilter.addEventListener("change", function () {
      productFilters.status = els.productStatusFilter.value;
      renderProducts();
    });

    els.variationAdd.addEventListener("click", function () {
      if (els.variationsList.querySelector(".admin-variacoes__vazio")) {
        els.variationsList.innerHTML = "";
      }

      els.variationsList.insertAdjacentHTML("beforeend", variationRow(null));
      syncStockField();
    });

    els.variationsList.addEventListener("input", function (event) {
      if (event.target.closest('[data-variation-field="estoque"]')) {
        syncStockField();
      }
    });

    els.variationsList.addEventListener("click", function (event) {
      var remove = event.target.closest("[data-variation-remove]");
      if (!remove) return;

      var row = remove.closest("[data-variation-row]");
      if (row) row.remove();

      if (!els.variationsList.querySelector("[data-variation-row]")) {
        els.variationsList.innerHTML =
          '<p class="muted admin-variacoes__vazio">Nenhuma variação cadastrada. O estoque usa o campo acima.</p>';
      }

      syncStockField();
    });

    els.categoryNew.addEventListener("click", function () {
      openCategory(null);
    });

    els.categoryForm.addEventListener("submit", onCategorySubmit);
    els.categoryCancel.addEventListener("click", closeCategory);
    els.categoryList.addEventListener("click", onCategoryListClick);

    els.orderStatusFilter.addEventListener("change", function () {
      orderFilter = els.orderStatusFilter.value;
      renderOrders();
    });

    els.orderList.addEventListener("click", function (event) {
      var button = event.target.closest("[data-order-action]");
      if (!button) return;

      if (button.getAttribute("data-order-action") === "view") {
        openOrder(button.getAttribute("data-order-id"));
      }
    });

    els.orderList.addEventListener("change", function (event) {
      var select = event.target.closest("[data-order-status]");
      if (!select) return;

      updateOrderStatus(select.getAttribute("data-order-status"), select.value);
    });

    els.orderClose.addEventListener("click", closeOrder);

    els.orderContent.addEventListener("change", function (event) {
      if (event.target.id === "admin-pedido-status") {
        updateOrderStatus(editing.order, event.target.value);
      }
    });

    els.userSearch.addEventListener("input", function () {
      userSearch = els.userSearch.value.trim();
      renderUsers();
    });

    els.userList.addEventListener("click", onUserListClick);
    els.userForm.addEventListener("submit", onUserSubmit);
    els.userCancel.addEventListener("click", closeUser);

    document.addEventListener("keydown", function (event) {
      // Escape fecha apenas a leitura de pedido; editores preservam o que foi digitado.
      if (event.key === "Escape" && editing.order != null) closeOrder();
    });
  }

  /* Inicialização ---------------------------------------------------------- */

  function renderAll() {
    if (!initialized) return;

    renderSummary();
    renderProducts();
    renderCategories();
    renderOrders();
    renderUsers();
    renderOrderDetail();
  }

  function init() {
    if (initialized) return;
    if (!session || !session.isAdmin()) return;
    if (!byId("admin-modules")) return;

    cacheElements();
    if (!els.root) return;

    initialized = true;
    bind();

    if (data && typeof data.subscribe === "function") {
      data.subscribe(function () {
        if (initialized) renderAll();
      });
    }

    renderAll();
  }

  window.addEventListener("marea:session", function () {
    if (session.isAdmin()) {
      init();
      if (initialized) renderAll();
    }
  });

  init();
})(window.Marea);
