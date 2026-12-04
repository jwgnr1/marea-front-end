(function (Marea) {
  "use strict";

  /*
   * Adaptador de dados da API.
   *
   * Mantém um cache em memória para que as telas possam renderizar de forma
   * síncrona, enquanto cargas e mutações falam com a API de verdade. Os nomes
   * dos métodos seguem o contrato usado pelas telas administrativas e pela
   * área do cliente.
   */

  var api = Marea.api;
  var listeners = new Set();

  var PEDIDO_MINIMO_ITENS = 6;
  var PEDIDO_MINIMO_VALOR = 300;
  var PEDIDO_EXPIRACAO_HORAS = 24;

  var ORDER_STATUS = [
    "AGUARDANDO_PAGAMENTO",
    "PAGO",
    "EM_SEPARACAO",
    "ENVIADO",
    "ENTREGUE",
    "CANCELADO"
  ];

  var STATUS_VENDA = ["PAGO", "EM_SEPARACAO", "ENVIADO", "ENTREGUE"];

  var ORDER_STATUS_LABELS = {
    AGUARDANDO_PAGAMENTO: "Aguardando pagamento",
    PAGO: "Pago",
    EM_SEPARACAO: "Em separação",
    ENVIADO: "Enviado",
    ENTREGUE: "Entregue",
    CANCELADO: "Cancelado"
  };

  var ORDER_TRANSITIONS = {
    AGUARDANDO_PAGAMENTO: ["PAGO", "CANCELADO"],
    PAGO: ["EM_SEPARACAO", "CANCELADO"],
    EM_SEPARACAO: ["ENVIADO", "CANCELADO"],
    ENVIADO: ["ENTREGUE"],
    ENTREGUE: [],
    CANCELADO: []
  };

  var PROFILE_LABELS = {
    ADMIN: "Administrador",
    CLIENTE: "Cliente"
  };

  var cache = {
    categories: [],
    products: [],
    orders: [],
    users: [],
    coupons: [],
    addressesByUser: {},
    ordersByUser: {}
  };

  var loading = {
    all: null,
    categories: null,
    products: null,
    orders: null,
    users: null,
    coupons: null
  };

  function clone(value) {
    if (value == null) return value;
    return JSON.parse(JSON.stringify(value));
  }

  function number(value) {
    var parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }

  function emit(type) {
    listeners.forEach(function (listener) {
      try {
        listener(type || "all");
      } catch (erro) {
        /* Um listener com erro não impede os demais. */
      }
    });

    try {
      window.dispatchEvent(new window.CustomEvent("marea:admin-data", {
        detail: { type: type || "all" }
      }));
    } catch (erro) {
      /* Ambientes sem CustomEvent continuam funcionando. */
    }
  }

  function subscribe(listener) {
    listeners.add(listener);
    return function () {
      listeners.delete(listener);
    };
  }

  /* Normalização ------------------------------------------------------------ */

  function normalizeProduct(raw) {
    var product = raw || {};

    return Object.assign({}, product, {
      id: Number(product.id),
      categoriaId: Number(product.categoriaId),
      categoriaNome: product.categoriaNome || "",
      preco: number(product.preco),
      precoCusto: product.precoCusto == null ? null : number(product.precoCusto),
      estoque: number(product.estoque),
      ativo: Boolean(product.ativo),
      publicado: Boolean(product.publicado),
      variacoes: (product.variacoes || []).map(function (variation) {
        return Object.assign({}, variation, {
          id: Number(variation.id),
          estoque: number(variation.estoque),
          ativo: Boolean(variation.ativo)
        });
      })
    });
  }

  function normalizeCategory(raw) {
    var category = raw || {};

    return Object.assign({}, category, {
      id: Number(category.id),
      ativo: Boolean(category.ativo)
    });
  }

  function normalizeItem(raw) {
    var item = raw || {};

    return Object.assign({}, item, {
      nome: item.produtoNome || item.nome || "",
      preco: number(item.precoUnitario != null ? item.precoUnitario : item.preco),
      quantidade: number(item.quantidade),
      subtotal: number(item.subtotal)
    });
  }

  function normalizeOrder(raw) {
    var order = raw || {};
    var delivery = order.enderecoEntrega || {};
    var address = order.endereco || {};

    return Object.assign({}, order, {
      id: Number(order.id),
      numero: "#" + order.id,
      usuarioId: Number(order.usuarioId),
      clienteNome: order.usuarioNome || order.clienteNome || "",
      clienteEmail: order.clienteEmail || "",
      enderecoId: Number(order.enderecoId),
      endereco: {
        destinatario: delivery.destinatario || address.destinatario || "",
        cep: delivery.cep || address.cep || "",
        endereco: delivery.logradouro || address.endereco || "",
        logradouro: delivery.logradouro || address.logradouro || "",
        numero: delivery.numero || address.numero || "",
        complemento: delivery.complemento || address.complemento || "",
        bairro: delivery.bairro || address.bairro || "",
        cidade: delivery.cidade || address.cidade || "",
        uf: delivery.uf || address.uf || ""
      },
      itens: (order.itens || []).map(normalizeItem),
      subtotal: number(order.subtotal),
      frete: number(order.frete),
      desconto: number(order.desconto),
      total: number(order.total),
      pagamento: order.pagamento || ""
    });
  }

  function normalizeAddress(raw) {
    var address = raw || {};

    return Object.assign({}, address, {
      id: Number(address.id),
      principal: Boolean(address.principal),
      ativo: Boolean(address.ativo)
    });
  }

  /* Cargas ------------------------------------------------------------------ */

  function run(key, task) {
    if (loading[key]) return loading[key];

    loading[key] = task().finally(function () {
      loading[key] = null;
    });

    return loading[key];
  }

  function loadCategories(silent) {
    return run("categories", function () {
      return api.fetchAll("/categorias", { sort: "nome,asc" }).then(function (list) {
        cache.categories = list.map(normalizeCategory);
        if (!silent) emit("categories");
        return cache.categories;
      });
    });
  }

  function loadProducts(silent) {
    return run("products", function () {
      return api.fetchAll("/produtos", { sort: "nome,asc" }).then(function (list) {
        cache.products = list.map(normalizeProduct);
        if (!silent) emit("products");
        return cache.products;
      });
    });
  }

  function loadOrders(silent) {
    return run("orders", function () {
      return api.fetchAll("/pedidos", { sort: "criadoEm,desc" }).then(function (list) {
        cache.orders = list.map(normalizeOrder);
        if (!silent) emit("orders");
        return cache.orders;
      });
    });
  }

  function loadUsers(silent) {
    return run("users", function () {
      return api.fetchAll("/usuarios", { sort: "nome,asc" }).then(function (list) {
        cache.users = list.map(function (user) {
          return Object.assign({}, user, {
            id: Number(user.id),
            ativo: Boolean(user.ativo)
          });
        });
        if (!silent) emit("users");
        return cache.users;
      });
    });
  }

  function loadCoupons(silent) {
    return run("coupons", function () {
      return api.fetchAll("/cupons", { sort: "criadoEm,desc" }).then(function (list) {
        cache.coupons = list.map(function (coupon) {
          return Object.assign({}, coupon, {
            id: Number(coupon.id),
            ativo: Boolean(coupon.ativo),
            vigente: Boolean(coupon.vigente),
            quantidadeUsada: number(coupon.quantidadeUsada),
            valor: number(coupon.valor)
          });
        });
        if (!silent) emit("coupons");
        return cache.coupons;
      });
    });
  }

  function loadAll() {
    if (loading.all) return loading.all;

    var failures = [];

    function track(task) {
      return task.catch(function (erro) {
        failures.push(erro);
        return null;
      });
    }

    loading.all = Promise.all([
      track(loadCategories(true)),
      track(loadProducts(true)),
      track(loadOrders(true)),
      track(loadUsers(true)),
      track(loadCoupons(true))
    ]).then(function (result) {
      if (failures.length) {
        // As cargas que deram certo continuam visíveis; a primeira falha
        // vira o aviso exibido ao administrador.
        throw failures[0];
      }

      return {
        categories: result[0],
        products: result[1],
        orders: result[2],
        users: result[3],
        coupons: result[4]
      };
    }).finally(function () {
      loading.all = null;
      // Mesmo se um endpoint falhar, as cargas concluídas já podem ser exibidas.
      emit("all");
    });

    return loading.all;
  }

  function loadAddresses(userId) {
    return api.fetchAll("/usuarios/" + userId + "/enderecos", { sort: "id,asc" })
      .then(function (list) {
        cache.addressesByUser[userId] = list.map(normalizeAddress);
        emit("addresses");
        return cache.addressesByUser[userId];
      });
  }

  function loadOrdersByUser(userId) {
    return api.fetchAll("/usuarios/" + userId + "/pedidos", { sort: "criadoEm,desc" })
      .then(function (list) {
        cache.ordersByUser[userId] = list.map(normalizeOrder);
        emit("orders");
        return cache.ordersByUser[userId];
      });
  }

  /* Consultas em cache ------------------------------------------------------ */

  function getCategories() {
    return cache.categories.slice();
  }

  function getCategory(id) {
    return cache.categories.filter(function (category) {
      return Number(category.id) === Number(id);
    })[0] || null;
  }

  function getActiveCategories() {
    return cache.categories.filter(function (category) {
      return category.ativo;
    });
  }

  function getProducts() {
    return cache.products.slice();
  }

  function getProduct(id) {
    return cache.products.filter(function (product) {
      return Number(product.id) === Number(id);
    })[0] || null;
  }

  function getPublicProducts() {
    return cache.products.filter(function (product) {
      if (!product.ativo || !product.publicado) return false;

      var category = getCategory(product.categoriaId);
      return !category || category.ativo;
    });
  }

  function getAddresses(userId) {
    return (cache.addressesByUser[userId] || []).slice();
  }

  function getAddress(userId, id) {
    return getAddresses(userId).filter(function (address) {
      return Number(address.id) === Number(id);
    })[0] || null;
  }

  function getCoupons() {
    return cache.coupons.slice();
  }

  function getCoupon(id) {
    return cache.coupons.filter(function (coupon) {
      return Number(coupon.id) === Number(id);
    })[0] || null;
  }

  function getOrders() {
    return cache.orders.slice();
  }

  function getOrder(id) {
    return cache.orders.filter(function (order) {
      return Number(order.id) === Number(id);
    })[0] || null;
  }

  function getOrdersByUser(userId) {
    return (cache.ordersByUser[userId] || []).slice();
  }

  function getOrderForUser(userId, id) {
    return getOrdersByUser(userId).filter(function (order) {
      return Number(order.id) === Number(id);
    })[0] || null;
  }

  function listUsers() {
    return cache.users.slice();
  }

  function getNextStatuses(status) {
    return (ORDER_TRANSITIONS[status] || []).slice();
  }

  function couponVigente(coupon) {
    if (!coupon) return false;

    var now = Date.now();
    var start = coupon.inicioEm ? new Date(coupon.inicioEm).getTime() : 0;
    var end = coupon.fimEm ? new Date(coupon.fimEm).getTime() : Infinity;

    return coupon.ativo && start <= now && now <= end;
  }

  function couponUsosRestantes(coupon) {
    if (!coupon || coupon.quantidadeMaxima == null) return null;

    return Math.max(0, Number(coupon.quantidadeMaxima) - (Number(coupon.quantidadeUsada) || 0));
  }

  function listCoupons(filters) {
    var options = filters || {};
    var list = getCoupons();

    if (options.codigo) {
      var code = String(options.codigo).toUpperCase();
      list = list.filter(function (coupon) {
        return String(coupon.codigo || "").toUpperCase().indexOf(code) >= 0;
      });
    }

    if (options.ativo !== "" && options.ativo != null) {
      var active = options.ativo === true || options.ativo === "true";
      list = list.filter(function (coupon) {
        return coupon.ativo === active;
      });
    }

    if (options.vigente !== "" && options.vigente != null) {
      var current = options.vigente === true || options.vigente === "true";
      list = list.filter(function (coupon) {
        return couponVigente(coupon) === current;
      });
    }

    if (options.criadoDe) {
      var from = new Date(options.criadoDe).getTime();
      list = list.filter(function (coupon) {
        return new Date(coupon.criadoEm).getTime() >= from;
      });
    }

    if (options.criadoAte) {
      var to = new Date(options.criadoAte).getTime();
      list = list.filter(function (coupon) {
        return new Date(coupon.criadoEm).getTime() <= to;
      });
    }

    var sort = String(options.sort || "criadoEm,desc").split(",");
    var field = sort[0];
    var direction = sort[1] === "asc" ? 1 : -1;

    list.sort(function (a, b) {
      var valueA = a[field];
      var valueB = b[field];

      if (valueA == null) valueA = "";
      if (valueB == null) valueB = "";

      if (typeof valueA === "string" || typeof valueB === "string") {
        return String(valueA).localeCompare(String(valueB), "pt-BR") * direction;
      }

      return (Number(valueA) - Number(valueB)) * direction;
    });

    return list;
  }

  function getSummary() {
    return {
      categorias: cache.categories.length,
      categoriasAtivas: cache.categories.filter(function (category) {
        return category.ativo;
      }).length,
      produtos: cache.products.length,
      publicados: cache.products.filter(function (product) {
        return product.publicado && product.ativo;
      }).length,
      pedidos: cache.orders.length,
      aguardando: cache.orders.filter(function (order) {
        return order.status === "AGUARDANDO_PAGAMENTO";
      }).length,
      usuarios: cache.users.length,
      usuariosAtivos: cache.users.filter(function (user) {
        return user.ativo;
      }).length,
      cupons: cache.coupons.length,
      cuponsVigentes: cache.coupons.filter(function (coupon) {
        return couponVigente(coupon);
      }).length
    };
  }

  /* Mutações ---------------------------------------------------------------- */

  function saveCategory(payload) {
    var body = {
      nome: String(payload.nome || "").trim(),
      slug: String(payload.slug || "").trim(),
      descricao: payload.descricao || null
    };

    var request = payload.id
      ? api.put("/categorias/" + payload.id, body)
      : api.post("/categorias", body);

    return request.then(function (saved) {
      if (payload.ativo != null && Boolean(saved.ativo) !== Boolean(payload.ativo)) {
        return api.patch("/categorias/" + saved.id + (payload.ativo ? "/ativar" : "/desativar"));
      }

      return saved;
    }).then(function (saved) {
      return loadCategories();
    });
  }

  function deleteCategory(id) {
    return api.delete("/categorias/" + id).then(function () {
      return loadCategories();
    }).then(function () {
      return { ok: true };
    }).catch(function (erro) {
      if (erro && (erro.status === 400 || erro.status === 409)) {
        return { ok: false, reason: erro.message };
      }

      throw erro;
    });
  }

  function productBody(payload) {
    return {
      categoriaId: Number(payload.categoriaId),
      nome: String(payload.nome || "").trim(),
      slug: String(payload.slug || "").trim(),
      descricao: payload.descricao || null,
      preco: Number(payload.preco),
      precoCusto: payload.precoCusto === "" || payload.precoCusto == null
        ? null
        : Number(payload.precoCusto),
      imagemUrl: payload.imagemUrl || null,
      guiaMedidas: payload.guiaMedidas || null,
      variacoes: (payload.variacoes || []).map(function (variation) {
        return {
          id: variation.id || null,
          cor: String(variation.cor || "").trim(),
          tamanho: String(variation.tamanho || "").trim(),
          sku: String(variation.sku || "").trim(),
          estoque: Math.max(0, Math.floor(Number(variation.estoque) || 0))
        };
      })
    };
  }

  function syncProductFlags(id, payload, saved) {
    var operations = Promise.resolve(saved);

    if (payload.ativo != null && Boolean(saved.ativo) !== Boolean(payload.ativo)) {
      operations = operations.then(function () {
        return api.patch("/produtos/" + id + (payload.ativo ? "/ativar" : "/desativar"));
      });
    }

    if (payload.publicado && !saved.publicado) {
      operations = operations.then(function () {
        return api.patch("/produtos/" + id + "/publicar");
      });
    }

    return operations;
  }

  function saveProduct(payload) {
    var body = productBody(payload);
    var request = payload.id
      ? api.put("/produtos/" + payload.id, body)
      : api.post("/produtos", body);

    return request.then(function (saved) {
      return syncProductFlags(saved.id, payload, saved).then(function () {
        return saved;
      }).catch(function (erro) {
        // O produto já foi salvo; guarda o id para permitir corrigir e
        // reenviar sem criar um duplicado.
        erro.productId = saved.id;
        return loadProducts().catch(function () {
          return null;
        }).then(function () {
          throw erro;
        });
      });
    }).then(function (saved) {
      return loadProducts().then(function () {
        return saved;
      });
    });
  }

  function setProductFlag(id, flag, value) {
    if (flag === "publicado") {
      if (!value) {
        return Promise.reject(new Error(
          "A API não permite despublicar um produto. Use Desativar para tirá-lo da loja."
        ));
      }

      return api.patch("/produtos/" + id + "/publicar").then(function () {
        return loadProducts();
      });
    }

    if (flag === "ativo") {
      return api.patch("/produtos/" + id + (value ? "/ativar" : "/desativar")).then(function () {
        return loadProducts();
      });
    }

    return Promise.reject(new Error("Ação de produto inválida."));
  }

  function deleteProduct(id) {
    return api.delete("/produtos/" + id).then(function () {
      return loadProducts();
    });
  }

  function addressBody(payload) {
    return {
      apelido: payload.apelido || null,
      destinatario: String(payload.destinatario || "").trim(),
      cep: String(payload.cep || "").replace(/\D/g, ""),
      logradouro: String(payload.logradouro || "").trim(),
      numero: String(payload.numero || "").trim(),
      complemento: payload.complemento || null,
      bairro: String(payload.bairro || "").trim(),
      cidade: String(payload.cidade || "").trim(),
      uf: String(payload.uf || "").trim().toUpperCase(),
      principal: Boolean(payload.principal)
    };
  }

  function saveAddress(userId, payload) {
    var body = addressBody(payload);
    var request = payload.id
      ? api.put("/usuarios/" + userId + "/enderecos/" + payload.id, body)
      : api.post("/usuarios/" + userId + "/enderecos", body);

    return request.then(function (saved) {
      if (payload.id && payload.principal && !saved.principal) {
        return api.patch("/usuarios/" + userId + "/enderecos/" + saved.id + "/principal");
      }

      return saved;
    }).then(function (saved) {
      return loadAddresses(userId).then(function () {
        return saved;
      });
    });
  }

  function setAddressActive(userId, id, active) {
    return api.patch(
      "/usuarios/" + userId + "/enderecos/" + id + (active ? "/ativar" : "/desativar")
    ).then(function () {
      return loadAddresses(userId);
    });
  }

  function setPrincipalAddress(userId, id) {
    return api.patch("/usuarios/" + userId + "/enderecos/" + id + "/principal")
      .then(function () {
        return loadAddresses(userId);
      });
  }

  function deleteAddress(userId, id) {
    return api.delete("/usuarios/" + userId + "/enderecos/" + id).then(function () {
      return loadAddresses(userId);
    });
  }

  function saveCoupon(payload) {
    var body = {
      codigo: String(payload.codigo || "").trim().toUpperCase(),
      descricao: payload.descricao || null,
      tipoDesconto: payload.tipoDesconto,
      valor: Number(payload.valor),
      inicioEm: payload.inicioEm || null,
      fimEm: payload.fimEm || null,
      quantidadeMaxima: payload.quantidadeMaxima == null || payload.quantidadeMaxima === ""
        ? null
        : Number(payload.quantidadeMaxima)
    };

    var request = payload.id
      ? api.put("/cupons/" + payload.id, body)
      : api.post("/cupons", body);

    return request.then(function () {
      return loadCoupons();
    });
  }

  function setCouponActive(id, active) {
    return api.patch("/cupons/" + id + (active ? "/ativar" : "/desativar"))
      .then(function () {
        return loadCoupons();
      });
  }

  function deleteCoupon(id) {
    return api.delete("/cupons/" + id).then(function () {
      return loadCoupons();
    });
  }

  function updateUser(id, changes) {
    var current = cache.users.filter(function (user) {
      return Number(user.id) === Number(id);
    })[0] || {};

    var body = {
      nome: changes && changes.nome !== undefined ? changes.nome : current.nome,
      email: changes && changes.email !== undefined ? changes.email : current.email,
      telefone: changes && changes.telefone !== undefined
        ? changes.telefone
        : (current.telefone || "")
    };

    return api.put("/usuarios/" + id, body).then(function () {
      if (changes && Object.prototype.hasOwnProperty.call(changes, "ativo") &&
          Boolean(changes.ativo) !== Boolean(current.ativo)) {
        return api.patch("/usuarios/" + id + (changes.ativo ? "/ativar" : "/desativar"));
      }

      return null;
    }).then(function () {
      return loadUsers();
    });
  }

  function createAdmin(payload) {
    return api.post("/usuarios/admins", {
      nome: String(payload && payload.nome || "").trim(),
      email: String(payload && payload.email || "").trim().toLowerCase(),
      senha: String(payload && payload.senha || "")
    }).then(function () {
      return loadUsers();
    });
  }

  function updateOrderStatus(id, status) {
    return api.patch("/pedidos/" + id + "/status", { status: status }).then(function () {
      return Promise.all([loadOrders(), loadOrdersForCurrentUsers()]);
    });
  }

  function updateOrderTracking(id, codigo) {
    return api.patch("/pedidos/" + id + "/rastreio", {
      codigoRastreio: codigo || null
    }).then(function () {
      return Promise.all([loadOrders(), loadOrdersForCurrentUsers()]);
    });
  }

  function deleteOrder(id) {
    return api.delete("/pedidos/" + id).then(function () {
      return Promise.all([loadOrders(), loadOrdersForCurrentUsers()]);
    });
  }

  function loadOrdersForCurrentUsers() {
    return Promise.all(Object.keys(cache.ordersByUser).map(function (userId) {
      return loadOrdersByUser(userId).catch(function () {
        return null;
      });
    }));
  }

  function createOrder(payload) {
    var key = api.idempotencyKey();
    var body = {
      enderecoId: Number(payload.enderecoId),
      frete: Number(payload.frete) || 0,
      cupomCodigo: payload.cupomCodigo || null,
      itens: (payload.itens || []).map(function (item) {
        return {
          variacaoId: Number(item.variacaoId),
          quantidade: Math.max(1, Math.floor(Number(item.quantidade) || 1))
        };
      })
    };

    function attempt(retried) {
      return api.post("/usuarios/" + payload.usuarioId + "/pedidos", body, {
        headers: { "Idempotency-Key": key }
      }).catch(function (erro) {
        if (erro && erro.status === 409 && !retried) {
          return new Promise(function (resolve) {
            window.setTimeout(resolve, 400);
          }).then(function () {
            return attempt(true);
          });
        }

        throw erro;
      });
    }

    return attempt(false).then(function (order) {
      loadOrdersByUser(payload.usuarioId).catch(function () {
        /* O pedido já foi criado; a lista pode ser atualizada depois. */
      });
      return order;
    });
  }

  function previewCoupon(codigo) {
    var normalized = String(codigo || "").trim().toUpperCase();

    if (!normalized) {
      return { valid: false, codigo: "", desconto: 0, message: "" };
    }

    return {
      valid: true,
      codigo: normalized,
      desconto: 0,
      message: "O cupom será validado pela API ao finalizar o pedido."
    };
  }

  function report(path, inicio, fim, status) {
    return api.get(path, {
      inicio: inicio,
      fim: fim,
      status: status || undefined
    });
  }

  function getVendasReport(inicio, fim, status) {
    return report("/relatorios/vendas", inicio, fim, status);
  }

  function getClientesReport(inicio, fim) {
    return report("/relatorios/clientes", inicio, fim);
  }

  function getLucrosReport(inicio, fim, status) {
    return report("/relatorios/lucros", inicio, fim, status);
  }

  function cancelExpiredOrders() {
    return Promise.resolve({ cancelados: 0 });
  }

  Marea.adminData = {
    PEDIDO_MINIMO_ITENS: PEDIDO_MINIMO_ITENS,
    PEDIDO_MINIMO_VALOR: PEDIDO_MINIMO_VALOR,
    PEDIDO_EXPIRACAO_HORAS: PEDIDO_EXPIRACAO_HORAS,
    ORDER_STATUS: ORDER_STATUS.slice(),
    ORDER_STATUS_LABELS: Object.assign({}, ORDER_STATUS_LABELS),
    ORDER_TRANSITIONS: clone(ORDER_TRANSITIONS),
    PROFILE_LABELS: Object.assign({}, PROFILE_LABELS),
    STATUS_VENDA: STATUS_VENDA.slice(),
    loadAll: loadAll,
    loadCategories: loadCategories,
    loadProducts: loadProducts,
    loadOrders: loadOrders,
    loadUsers: loadUsers,
    loadCoupons: loadCoupons,
    loadAddresses: loadAddresses,
    loadOrdersByUser: loadOrdersByUser,
    getCategories: getCategories,
    getCategory: getCategory,
    getActiveCategories: getActiveCategories,
    saveCategory: saveCategory,
    deleteCategory: deleteCategory,
    getProducts: getProducts,
    getProduct: getProduct,
    getPublicProducts: getPublicProducts,
    saveProduct: saveProduct,
    setProductFlag: setProductFlag,
    deleteProduct: deleteProduct,
    getAddresses: getAddresses,
    getAddress: getAddress,
    saveAddress: saveAddress,
    setAddressActive: setAddressActive,
    setPrincipalAddress: setPrincipalAddress,
    deleteAddress: deleteAddress,
    getCoupons: getCoupons,
    getCoupon: getCoupon,
    listCoupons: listCoupons,
    saveCoupon: saveCoupon,
    setCouponActive: setCouponActive,
    deleteCoupon: deleteCoupon,
    couponVigente: couponVigente,
    couponUsosRestantes: couponUsosRestantes,
    previewCoupon: previewCoupon,
    getOrders: getOrders,
    getOrdersByUser: getOrdersByUser,
    getOrder: getOrder,
    getOrderForUser: getOrderForUser,
    getNextStatuses: getNextStatuses,
    createOrder: createOrder,
    updateOrderStatus: updateOrderStatus,
    updateOrderTracking: updateOrderTracking,
    deleteOrder: deleteOrder,
    cancelExpiredOrders: cancelExpiredOrders,
    listUsers: listUsers,
    updateUser: updateUser,
    createAdmin: createAdmin,
    getSummary: getSummary,
    getVendasReport: getVendasReport,
    getClientesReport: getClientesReport,
    getLucrosReport: getLucrosReport,
    subscribe: subscribe,
    isLoading: function () {
      return Object.keys(loading).some(function (key) {
        return Boolean(loading[key]);
      });
    }
  };
})(window.Marea);
