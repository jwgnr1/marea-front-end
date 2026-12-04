(function (Marea) {
  "use strict";

  /*
   * Dados administrativos locais desta fase.
   * Os formatos seguem os modelos da API para facilitar a futura integração,
   * mas nada aqui faz requisição HTTP. Tudo fica no localStorage do navegador.
   */

  var storage = Marea.storage;
  var CATEGORIES_KEY = "marea.admin.categories";
  var PRODUCTS_KEY = "marea.admin.products";
  var ORDERS_KEY = "marea.admin.orders";
  var ADDRESSES_KEY = "marea.addresses";
  var COUPONS_KEY = "marea.admin.coupons";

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

  var listeners = new Set();
  var categories = null;
  var products = null;
  var orders = null;
  var addresses = null;
  var coupons = null;

  function clone(value) {
    if (value == null) return value;
    return JSON.parse(JSON.stringify(value));
  }

  function fieldError(message, field) {
    var erro = new Error(message);
    erro.field = field || "";
    return erro;
  }

  function slugify(value) {
    var text = String(value == null ? "" : value);

    if (typeof text.normalize === "function") {
      text = text.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    }

    return text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 80);
  }

  function nextId(list) {
    return list.reduce(function (max, item) {
      return Math.max(max, Number(item.id) || 0);
    }, 0) + 1;
  }

  function roundMoney(value) {
    return Math.round((Number(value) || 0) * 100) / 100;
  }

  function emit(type) {
    listeners.forEach(function (listener) {
      try {
        listener(type);
      } catch (erro) {
        /* Um listener com erro não impede os demais. */
      }
    });

    try {
      if (typeof window !== "undefined" && typeof window.CustomEvent === "function") {
        window.dispatchEvent(new window.CustomEvent("marea:admin-data", {
          detail: { type: type }
        }));
      }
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

  /* Categorias ------------------------------------------------------------- */

  function seedCategories() {
    return clone(Marea.CATEGORIES || []);
  }

  function normalizeCategory(raw, index) {
    var nome = String(raw && raw.nome || "").trim();

    return {
      id: Number(raw && raw.id) || index + 1,
      nome: nome,
      slug: String(raw && raw.slug || slugify(nome)),
      descricao: String(raw && raw.descricao || ""),
      ativo: raw ? raw.ativo !== false : true
    };
  }

  function findCategory(id) {
    return categories.filter(function (category) {
      return Number(category.id) === Number(id);
    })[0] || null;
  }

  /* Produtos --------------------------------------------------------------- */

  function seedProducts() {
    return clone(Marea.PRODUCTS || []);
  }

  function normalizeVariation(raw, index) {
    return {
      id: Number(raw && raw.id) || 0,
      cor: String(raw && raw.cor || "").trim(),
      tamanho: String(raw && raw.tamanho || "").trim(),
      sku: String(raw && raw.sku || "").trim(),
      estoque: Math.max(0, Math.floor(Number(raw && raw.estoque) || 0)),
      ativo: raw ? raw.ativo !== false : true,
      _index: index
    };
  }

  /*
   * Mapa local cor -> imagem. O backend ainda não possui imagem por variação,
   * por isso a associação fica no produto apenas neste navegador, sem alterar
   * o formato de `variacoes` enviado futuramente para a API.
   */
  function normalizeColorImages(raw) {
    var result = {};

    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return result;

    Object.keys(raw).forEach(function (color) {
      var name = String(color || "").trim();
      var value = raw[color];

      if (!name || value === undefined || value === null) return;

      var image = String(value).trim();
      if (image) result[name] = image;
    });

    return result;
  }

  function normalizeProduct(raw, index) {
    var categoryId = raw && raw.categoriaId != null ? Number(raw.categoriaId) : null;
    var category = findCategory(categoryId);
    var variacoes = Array.isArray(raw && raw.variacoes)
      ? raw.variacoes.map(normalizeVariation)
      : [];

    var nextVariationId = variacoes.reduce(function (max, variation) {
      return Math.max(max, variation.id || 0);
    }, 0) + 1;

    variacoes.forEach(function (variation) {
      if (!variation.id) {
        variation.id = nextVariationId;
        nextVariationId += 1;
      }
      delete variation._index;
    });

    var estoque = variacoes.length
      ? variacoes.reduce(function (total, variation) {
          return total + variation.estoque;
        }, 0)
      : Math.max(0, Math.floor(Number(raw && raw.estoque) || 0));

    return {
      id: Number(raw && raw.id) || index + 1,
      categoriaId: category ? category.id : null,
      categoriaNome: category ? category.nome : "Sem categoria",
      nome: String(raw && raw.nome || "").trim(),
      slug: String(raw && raw.slug || slugify(raw && raw.nome)),
      descricao: String(raw && raw.descricao || ""),
      preco: roundMoney(raw && raw.preco),
      precoCusto: roundMoney(raw && raw.precoCusto),
      estoque: estoque,
      imagemUrl: raw && raw.imagemUrl !== undefined && raw.imagemUrl !== null
        ? String(raw.imagemUrl)
        : "img/produto.jpg",
      imagensPorCor: normalizeColorImages(raw && raw.imagensPorCor),
      guiaMedidas: String(raw && raw.guiaMedidas || ""),
      ativo: raw ? raw.ativo !== false : true,
      publicado: raw ? raw.publicado !== false : true,
      variacoes: variacoes
    };
  }

  function findProduct(id) {
    return products.filter(function (product) {
      return Number(product.id) === Number(id);
    })[0] || null;
  }

  function refreshProductCategoryNames() {
    products.forEach(function (product) {
      var category = findCategory(product.categoriaId);
      product.categoriaNome = category ? category.nome : "Sem categoria";
    });
  }

  /* Endereços -------------------------------------------------------------- */

  function seedAddresses() {
    return [
      {
        id: 1,
        usuarioId: 2,
        apelido: "Casa",
        destinatario: "Cliente Maréa",
        cep: "58000000",
        logradouro: "Rua das Conchas",
        numero: "123",
        complemento: "Apto 12",
        bairro: "Centro",
        cidade: "João Pessoa",
        uf: "PB",
        principal: true,
        ativo: true,
        criadoEm: daysAgo(120),
        atualizadoEm: daysAgo(30)
      },
      {
        id: 2,
        usuarioId: 2,
        apelido: "Trabalho",
        destinatario: "Cliente Maréa",
        cep: "58000000",
        logradouro: "Avenida Beira-Mar",
        numero: "45",
        complemento: "Sala 3",
        bairro: "Manaíra",
        cidade: "João Pessoa",
        uf: "PB",
        principal: false,
        ativo: true,
        criadoEm: daysAgo(60),
        atualizadoEm: daysAgo(60)
      }
    ];
  }

  function normalizeAddress(raw, index) {
    return {
      id: Number(raw && raw.id) || index + 1,
      usuarioId: Number(raw && raw.usuarioId) || 0,
      apelido: String(raw && raw.apelido || "").trim(),
      destinatario: String(raw && raw.destinatario || "").trim(),
      cep: String(raw && raw.cep || "").replace(/\D/g, ""),
      logradouro: String(raw && raw.logradouro || "").trim(),
      numero: String(raw && raw.numero || "").trim(),
      complemento: String(raw && raw.complemento || "").trim(),
      bairro: String(raw && raw.bairro || "").trim(),
      cidade: String(raw && raw.cidade || "").trim(),
      uf: String(raw && raw.uf || "").trim().toUpperCase(),
      principal: raw ? Boolean(raw.principal) : false,
      ativo: raw ? raw.ativo !== false : true,
      criadoEm: raw && raw.criadoEm || new Date().toISOString(),
      atualizadoEm: raw && raw.atualizadoEm || raw && raw.criadoEm || new Date().toISOString()
    };
  }

  function findAddress(id) {
    return addresses.filter(function (address) {
      return Number(address.id) === Number(id);
    })[0] || null;
  }

  function addressesOf(usuarioId) {
    return addresses.filter(function (address) {
      return Number(address.usuarioId) === Number(usuarioId);
    });
  }

  function addressUsedInOrders(id) {
    return orders.some(function (order) {
      return order.enderecoId != null && Number(order.enderecoId) === Number(id);
    });
  }

  function clearPrincipal(usuarioId, exceptId) {
    addressesOf(usuarioId).forEach(function (address) {
      if (Number(address.id) !== Number(exceptId)) {
        address.principal = false;
      }
    });
  }

  function promotePrincipal(usuarioId, ignoredId) {
    var hasPrincipal = addressesOf(usuarioId).some(function (address) {
      return address.ativo && address.principal;
    });

    if (hasPrincipal) return true;

    var candidate = addressesOf(usuarioId).filter(function (address) {
      return address.ativo && Number(address.id) !== Number(ignoredId);
    })[0];

    if (!candidate) return false;

    clearPrincipal(usuarioId, candidate.id);
    candidate.principal = true;
    candidate.atualizadoEm = new Date().toISOString();
    return true;
  }

  function validateAddressData(data) {
    function text(value) {
      return String(value == null ? "" : value).trim();
    }

    var destinatario = text(data.destinatario);
    var cep = text(data.cep).replace(/\D/g, "");
    var logradouro = text(data.logradouro);
    var numero = text(data.numero);
    var bairro = text(data.bairro);
    var cidade = text(data.cidade);
    var uf = text(data.uf).toUpperCase();
    var apelido = text(data.apelido);
    var complemento = text(data.complemento);

    if (!destinatario || destinatario.length > 120) {
      throw fieldError("O nome do destinatário é obrigatório (até 120 caracteres).", "destinatario");
    }
    if (!/^\d{8}$/.test(cep)) {
      throw fieldError("O CEP deve conter exatamente 8 números.", "cep");
    }
    if (!logradouro || logradouro.length > 160) {
      throw fieldError("O logradouro é obrigatório (até 160 caracteres).", "logradouro");
    }
    if (!numero || numero.length > 20) {
      throw fieldError("O número é obrigatório (até 20 caracteres).", "numero");
    }
    if (!bairro || bairro.length > 100) {
      throw fieldError("O bairro é obrigatório (até 100 caracteres).", "bairro");
    }
    if (!cidade || cidade.length > 100) {
      throw fieldError("A cidade é obrigatória (até 100 caracteres).", "cidade");
    }
    if (!/^[A-Za-z]{2}$/.test(uf)) {
      throw fieldError("A UF deve conter exatamente 2 letras.", "uf");
    }
    if (apelido.length > 50) {
      throw fieldError("O apelido deve ter no máximo 50 caracteres.", "apelido");
    }
    if (complemento.length > 100) {
      throw fieldError("O complemento deve ter no máximo 100 caracteres.", "complemento");
    }

    return {
      apelido: apelido,
      destinatario: destinatario,
      cep: cep,
      logradouro: logradouro,
      numero: numero,
      complemento: complemento,
      bairro: bairro,
      cidade: cidade,
      uf: uf
    };
  }

  /* Cupons ----------------------------------------------------------------- */

  function seedCoupons() {
    return [
      {
        id: 1,
        codigo: "MAREA10",
        descricao: "10% de desconto na primeira compra",
        tipoDesconto: "PERCENTUAL",
        valor: 10,
        inicioEm: null,
        fimEm: new Date(Date.now() + 365 * 86400000).toISOString(),
        quantidadeMaxima: null,
        quantidadeUsada: 0,
        ativo: true,
        criadoEm: daysAgo(30),
        atualizadoEm: daysAgo(30)
      }
    ];
  }

  function parseInstant(value) {
    if (value == null || value === "") return null;
    if (value instanceof Date) {
      return isFinite(value.getTime()) ? value.toISOString() : null;
    }

    var text = String(value).trim();
    if (!text) return null;

    var date = new Date(text);
    return isFinite(date.getTime()) ? date.toISOString() : null;
  }

  function normalizeCoupon(raw, index) {
    var tipo = raw && raw.tipoDesconto === "VALOR_FIXO"
      ? "VALOR_FIXO"
      : "PERCENTUAL";
    var quantidadeMaxima = raw && raw.quantidadeMaxima != null
      ? Math.max(1, Math.floor(Number(raw.quantidadeMaxima) || 1))
      : null;
    var fimEm = parseInstant(raw && raw.fimEm) ||
      new Date(Date.now() + 30 * 86400000).toISOString();

    return {
      id: Number(raw && raw.id) || index + 1,
      codigo: String(raw && raw.codigo || "").trim().toUpperCase(),
      descricao: String(raw && raw.descricao || "").trim(),
      tipoDesconto: tipo,
      valor: roundMoney(raw && raw.valor),
      inicioEm: parseInstant(raw && raw.inicioEm),
      fimEm: fimEm,
      quantidadeMaxima: quantidadeMaxima,
      quantidadeUsada: Math.max(0, Math.floor(Number(raw && raw.quantidadeUsada) || 0)),
      ativo: raw ? raw.ativo !== false : true,
      criadoEm: raw && raw.criadoEm || new Date().toISOString(),
      atualizadoEm: raw && raw.atualizadoEm || raw && raw.criadoEm || new Date().toISOString()
    };
  }

  function findCoupon(id) {
    return coupons.filter(function (coupon) {
      return Number(coupon.id) === Number(id);
    })[0] || null;
  }

  function findCouponByCodigo(codigo) {
    var normalized = String(codigo || "").trim().toUpperCase();
    if (!normalized) return null;

    return coupons.filter(function (coupon) {
      return coupon.codigo.toUpperCase() === normalized;
    })[0] || null;
  }

  function couponVigente(coupon, agora) {
    if (!coupon || !coupon.ativo) return false;

    var now = agora == null ? Date.now() : new Date(agora).getTime();
    var inicio = parseInstant(coupon.inicioEm);
    var fim = parseInstant(coupon.fimEm);

    if (inicio && now < new Date(inicio).getTime()) return false;
    if (!fim || now >= new Date(fim).getTime()) return false;

    return coupon.quantidadeMaxima == null ||
      coupon.quantidadeUsada < coupon.quantidadeMaxima;
  }

  function couponUsosRestantes(coupon) {
    if (!coupon || coupon.quantidadeMaxima == null) return null;
    return Math.max(0, coupon.quantidadeMaxima - coupon.quantidadeUsada);
  }

  function couponUsageError(coupon, agora) {
    var now = agora == null ? Date.now() : new Date(agora).getTime();

    if (!coupon.ativo) return "O cupom está inativo";

    var inicio = parseInstant(coupon.inicioEm);

    if (inicio && now < new Date(inicio).getTime()) {
      return "O cupom ainda não está vigente";
    }

    var fim = parseInstant(coupon.fimEm);

    if (!fim || now >= new Date(fim).getTime()) {
      return "O cupom está expirado";
    }

    if (coupon.quantidadeMaxima != null &&
        coupon.quantidadeUsada >= coupon.quantidadeMaxima) {
      return "O cupom atingiu o limite de usos";
    }

    return "";
  }

  function calcularDescontoCupom(coupon, subtotal) {
    var base = Math.max(0, roundMoney(subtotal));
    var valor = Number(coupon && coupon.valor) || 0;
    var desconto = coupon && coupon.tipoDesconto === "PERCENTUAL"
      ? roundMoney(base * valor / 100)
      : roundMoney(valor);

    if (desconto > base) desconto = base;
    if (desconto < 0) desconto = 0;

    return roundMoney(desconto);
  }

  function previewCoupon(codigo, subtotal) {
    ensureLoaded();

    var normalized = String(codigo || "").trim().toUpperCase();

    if (!normalized) {
      return {
        valid: false,
        codigo: "",
        desconto: 0,
        coupon: null,
        message: "Informe o código do cupom."
      };
    }

    var coupon = findCouponByCodigo(normalized);

    if (!coupon) {
      return {
        valid: false,
        codigo: normalized,
        desconto: 0,
        coupon: null,
        message: "Cupom inválido ou não encontrado"
      };
    }

    var problem = couponUsageError(coupon, Date.now());

    if (problem) {
      return {
        valid: false,
        codigo: coupon.codigo,
        desconto: 0,
        coupon: clone(coupon),
        message: problem
      };
    }

    return {
      valid: true,
      codigo: coupon.codigo,
      desconto: calcularDescontoCupom(coupon, subtotal),
      coupon: clone(coupon),
      message: ""
    };
  }

  function validateCouponData(data, existing, agora) {
    var codigo = String(data.codigo || "").trim();
    var descricao = String(data.descricao || "").trim();
    var tipo = String(data.tipoDesconto || "").trim().toUpperCase();
    var valor = Number(data.valor);
    var now = agora == null ? Date.now() : new Date(agora).getTime();

    if (!codigo) {
      throw fieldError("O código do cupom é obrigatório", "codigo");
    }

    if (codigo.length > 40) {
      throw fieldError("O código deve ter no máximo 40 caracteres", "codigo");
    }

    if (descricao.length > 255) {
      throw fieldError("A descrição deve ter no máximo 255 caracteres", "descricao");
    }

    if (tipo !== "PERCENTUAL" && tipo !== "VALOR_FIXO") {
      throw fieldError("O tipo de desconto é obrigatório", "tipoDesconto");
    }

    if (data.valor === "" || data.valor == null || !isFinite(valor)) {
      throw fieldError("O valor do desconto é obrigatório", "valor");
    }

    if (valor <= 0) {
      throw fieldError("O valor do desconto deve ser maior que zero", "valor");
    }

    if (tipo === "PERCENTUAL" && valor > 100) {
      throw fieldError("O desconto percentual não pode ser maior que 100%", "valor");
    }

    var fimEm = parseInstant(data.fimEm);

    if (!data.fimEm) {
      throw fieldError("O fim da vigência é obrigatório", "fimEm");
    }

    if (!fimEm) {
      throw fieldError("Informe uma data de fim válida", "fimEm");
    }

    if (new Date(fimEm).getTime() <= now) {
      throw fieldError("O fim da vigência deve ser uma data futura", "fimEm");
    }

    var inicioEm = null;

    if (data.inicioEm) {
      inicioEm = parseInstant(data.inicioEm);

      if (!inicioEm) {
        throw fieldError("Informe uma data de início válida", "inicioEm");
      }

      if (new Date(inicioEm).getTime() >= new Date(fimEm).getTime()) {
        throw fieldError("O início da vigência deve ser anterior ao fim", "inicioEm");
      }
    }

    var quantidadeMaxima = null;

    if (data.quantidadeMaxima !== "" && data.quantidadeMaxima != null) {
      quantidadeMaxima = Number(data.quantidadeMaxima);

      if (!isFinite(quantidadeMaxima) || Math.floor(quantidadeMaxima) !== quantidadeMaxima ||
          quantidadeMaxima <= 0) {
        throw fieldError("A quantidade máxima de usos deve ser maior que zero", "quantidadeMaxima");
      }

      if (existing && quantidadeMaxima < existing.quantidadeUsada) {
        throw fieldError(
          "A quantidade máxima não pode ser menor que os usos já registrados (" +
          existing.quantidadeUsada + ")",
          "quantidadeMaxima"
        );
      }
    }

    return {
      codigo: codigo,
      descricao: descricao,
      tipoDesconto: tipo,
      valor: roundMoney(valor),
      inicioEm: inicioEm,
      fimEm: fimEm,
      quantidadeMaxima: quantidadeMaxima
    };
  }

  function saveCoupon(payload) {
    ensureLoaded();

    var data = payload || {};
    var id = data.id != null ? Number(data.id) : 0;
    var index = coupons.findIndex(function (coupon) {
      return Number(coupon.id) === id;
    });
    var existing = index >= 0 ? coupons[index] : null;

    if (id && !existing) {
      throw fieldError("Cupom não encontrado.", "cupom");
    }

    var values = validateCouponData(data, existing, Date.now());
    var codigo = values.codigo.toUpperCase();

    var duplicate = coupons.some(function (coupon) {
      return coupon.codigo.toUpperCase() === codigo &&
        (!existing || Number(coupon.id) !== Number(existing.id));
    });

    if (duplicate) {
      throw fieldError("Este código de cupom já está cadastrado", "codigo");
    }

    var now = new Date().toISOString();
    var coupon = {
      id: existing ? existing.id : nextId(coupons),
      codigo: codigo,
      descricao: values.descricao,
      tipoDesconto: values.tipoDesconto,
      valor: values.valor,
      inicioEm: values.inicioEm,
      fimEm: values.fimEm,
      quantidadeMaxima: values.quantidadeMaxima,
      quantidadeUsada: existing ? existing.quantidadeUsada : 0,
      ativo: existing ? existing.ativo : true,
      criadoEm: existing ? existing.criadoEm : now,
      atualizadoEm: now
    };

    if (existing) coupons[index] = coupon;
    else coupons.push(coupon);

    storage.setJSON(COUPONS_KEY, coupons);
    emit("coupons");

    return clone(coupon);
  }

  function setCouponActive(id, active) {
    ensureLoaded();

    var coupon = findCoupon(id);

    if (!coupon) {
      throw fieldError("Cupom não encontrado.", "cupom");
    }

    var next = Boolean(active);

    if (coupon.ativo === next) {
      throw fieldError(
        next ? "Este cupom já está ativo" : "Este cupom já está desativado",
        "ativo"
      );
    }

    coupon.ativo = next;
    coupon.atualizadoEm = new Date().toISOString();
    storage.setJSON(COUPONS_KEY, coupons);
    emit("coupons");

    return clone(coupon);
  }

  function deleteCoupon(id) {
    ensureLoaded();

    var index = coupons.findIndex(function (coupon) {
      return Number(coupon.id) === Number(id);
    });

    if (index < 0) {
      throw fieldError("Cupom não encontrado.", "cupom");
    }

    var coupon = coupons[index];
    var used = coupon.quantidadeUsada > 0 || orders.some(function (order) {
      return Number(order.cupomId) === Number(coupon.id) ||
        String(order.cupomCodigo || "").toUpperCase() === coupon.codigo;
    });

    if (used) {
      throw fieldError(
        "Este cupom já foi utilizado e não pode ser excluído; desative-o",
        "cupom"
      );
    }

    coupons.splice(index, 1);
    storage.setJSON(COUPONS_KEY, coupons);
    emit("coupons");

    return { ok: true };
  }

  function couponSortValue(coupon, campo) {
    if (campo === "id") return Number(coupon.id) || 0;
    if (campo === "codigo") return coupon.codigo;
    if (campo === "fimEm") return new Date(coupon.fimEm).getTime() || 0;
    if (campo === "quantidadeUsada") return coupon.quantidadeUsada;
    if (campo === "atualizadoEm") return new Date(coupon.atualizadoEm).getTime() || 0;
    return new Date(coupon.criadoEm).getTime() || 0;
  }

  function listCoupons(filters) {
    ensureLoaded();

    var options = filters || {};
    var codigo = String(options.codigo || "").trim().toUpperCase();
    var now = Date.now();
    var ativo = options.ativo === true || options.ativo === "true"
      ? true
      : (options.ativo === false || options.ativo === "false" ? false : null);
    var vigente = options.vigente === true || options.vigente === "true"
      ? true
      : (options.vigente === false || options.vigente === "false" ? false : null);

    var criadoDe = null;
    var criadoAte = null;

    if (options.criadoDe || options.criadoAte) {
      if (!options.criadoDe || !options.criadoAte) {
        throw fieldError(
          "Informe as duas datas do período (início e fim)",
          "periodo"
        );
      }

      criadoDe = parseInstant(options.criadoDe);
      criadoAte = parseInstant(options.criadoAte);

      if (!criadoDe || !criadoAte) {
        throw fieldError("Informe datas válidas para o período", "periodo");
      }

      if (new Date(criadoDe).getTime() > new Date(criadoAte).getTime()) {
        throw fieldError(
          "A data inicial não pode ser posterior à data final",
          "periodo"
        );
      }
    }

    var list = coupons.filter(function (coupon) {
      if (codigo && coupon.codigo.toUpperCase().indexOf(codigo) < 0) return false;
      if (ativo != null && coupon.ativo !== ativo) return false;

      if (vigente != null) {
        var isVigente = couponVigente(coupon, now);
        if (vigente !== isVigente) return false;
      }

      if (criadoDe) {
        var criado = new Date(coupon.criadoEm).getTime();
        if (!isFinite(criado) ||
            criado < new Date(criadoDe).getTime() ||
            criado > new Date(criadoAte).getTime()) {
          return false;
        }
      }

      return true;
    });

    var sort = String(options.sort || "criadoEm,desc").split(",");
    var campo = sort[0] || "criadoEm";
    var direction = String(sort[1] || "desc").toLowerCase() === "asc" ? 1 : -1;

    list.sort(function (a, b) {
      var valueA = couponSortValue(a, campo);
      var valueB = couponSortValue(b, campo);

      if (valueA < valueB) return -1 * direction;
      if (valueA > valueB) return 1 * direction;

      return (Number(b.id) - Number(a.id)) * direction;
    });

    return clone(list);
  }

  function getCoupons() {
    return listCoupons({});
  }

  function getCoupon(id) {
    ensureLoaded();
    var coupon = findCoupon(id);
    return coupon ? clone(coupon) : null;
  }

  function resolveCouponForUse(codigo) {
    var normalized = String(codigo || "").trim().toUpperCase();

    if (!normalized) return null;

    var coupon = findCouponByCodigo(normalized);

    if (!coupon) {
      throw fieldError("Cupom inválido ou não encontrado", "cupomCodigo");
    }

    var problem = couponUsageError(coupon, Date.now());

    if (problem) {
      throw fieldError(problem, "cupomCodigo");
    }

    return coupon;
  }

  function restoreCoupon(order) {
    if (!order || order.cupomDevolvido) return false;

    var coupon = order.cupomId != null
      ? findCoupon(order.cupomId)
      : findCouponByCodigo(order.cupomCodigo);

    if (!coupon) {
      order.cupomDevolvido = true;
      return false;
    }

    if (coupon.quantidadeUsada > 0) {
      coupon.quantidadeUsada -= 1;
      coupon.atualizadoEm = new Date().toISOString();
      storage.setJSON(COUPONS_KEY, coupons);
      emit("coupons");
    }

    order.cupomDevolvido = true;
    return true;
  }

  function reconcileCouponUsage() {
    if (!coupons || !orders) return false;

    var changed = false;

    coupons.forEach(function (coupon) {
      var used = orders.filter(function (order) {
        if (!order || order.status === "CANCELADO") return false;

        return Number(order.cupomId) === Number(coupon.id) ||
          String(order.cupomCodigo || "").toUpperCase() === coupon.codigo;
      }).length;

      if (coupon.quantidadeUsada !== used) {
        coupon.quantidadeUsada = used;
        changed = true;
      }
    });

    if (changed) storage.setJSON(COUPONS_KEY, coupons);
    return changed;
  }

  /* Pedidos ---------------------------------------------------------------- */

  function padNumber(value) {
    return String(value).padStart(4, "0");
  }

  function daysAgo(days) {
    return new Date(Date.now() - days * 86400000).toISOString();
  }

  function seedOrders() {
    var byId = {};
    (Marea.PRODUCTS || []).forEach(function (product) {
      byId[product.id] = product;
    });

    function item(productId, tamanho, quantidade) {
      var product = byId[productId];
      if (!product) return null;

      var variation = (product.variacoes || []).filter(function (entry) {
        return entry.tamanho === tamanho;
      })[0] || null;

      return {
        produtoId: product.id,
        produtoNome: product.nome,
        variacaoId: variation ? variation.id : null,
        sku: variation ? variation.sku : "",
        cor: variation ? variation.cor : "",
        nome: product.nome,
        tamanho: tamanho,
        quantidade: quantidade,
        preco: product.preco,
        precoUnitario: product.preco,
        custoUnitario: roundMoney(product.precoCusto),
        subtotal: roundMoney(product.preco * quantidade)
      };
    }

    function create(id, nome, email, itens, frete, desconto, status, pagamento, dias, endereco, enderecoId) {
      var validItems = itens.filter(Boolean);
      var subtotal = validItems.reduce(function (total, product) {
        return total + product.preco * product.quantidade;
      }, 0);
      var snapshot = {
        destinatario: nome,
        cep: String(endereco.cep || "").replace(/\D/g, ""),
        logradouro: endereco.endereco,
        numero: endereco.numero,
        complemento: endereco.complemento || "",
        bairro: endereco.bairro || "",
        cidade: endereco.cidade || "",
        uf: String(endereco.uf || "").toUpperCase()
      };

      return {
        id: id,
        numero: "MAR-" + padNumber(id),
        clienteId: email === "cliente@marea.com" ? 2 : null,
        usuarioId: email === "cliente@marea.com" ? 2 : null,
        clienteNome: nome,
        clienteEmail: email,
        enderecoId: enderecoId || null,
        enderecoEntrega: snapshot,
        itens: validItems,
        subtotal: roundMoney(subtotal),
        frete: roundMoney(frete),
        desconto: roundMoney(desconto),
        cupomId: desconto > 0 ? 1 : null,
        cupomCodigo: desconto > 0 ? "MAREA10" : "",
        cupomDevolvido: false,
        total: roundMoney(subtotal - desconto + frete),
        status: status,
        pagamento: pagamento,
        codigoRastreio: "",
        endereco: endereco,
        estoqueReservado: false,
        criadoEm: daysAgo(dias),
        atualizadoEm: daysAgo(Math.max(0, dias - 1))
      };
    }

    return [
      create(
        1,
        "Cliente Maréa",
        "cliente@marea.com",
        [item(2, "M", 1)],
        0,
        0,
        "ENTREGUE",
        "pix",
        12,
        {
          cep: "58000-000",
          numero: "123",
          endereco: "Rua das Conchas",
          bairro: "Centro",
          cidade: "João Pessoa",
          uf: "PB"
        },
        1
      ),
      create(
        2,
        "Ana Souza",
        "ana.souza@exemplo.com",
        [item(1, "P", 2), item(5, "M", 1)],
        15,
        0,
        "EM_SEPARACAO",
        "cartao",
        4,
        {
          cep: "58400-000",
          numero: "45",
          endereco: "Avenida Beira-Mar",
          bairro: "Manaíra",
          cidade: "João Pessoa",
          uf: "PB"
        },
        null
      ),
      create(
        3,
        "Cliente Maréa",
        "cliente@marea.com",
        [item(4, "P", 1)],
        0,
        22.99,
        "AGUARDANDO_PAGAMENTO",
        "pix",
        0.25,
        {
          cep: "58000-000",
          numero: "123",
          endereco: "Rua das Conchas",
          bairro: "Centro",
          cidade: "João Pessoa",
          uf: "PB"
        },
        1
      )
    ];
  }

  function normalizeOrderItem(raw) {
    var nome = String(raw && (raw.produtoNome || raw.nome) || "Produto").trim();
    var preco = raw && raw.precoUnitario != null ? raw.precoUnitario : raw && raw.preco;
    var quantidade = Math.max(1, Math.floor(Number(raw && raw.quantidade) || 1));

    return {
      produtoId: raw && raw.produtoId != null ? Number(raw.produtoId) : null,
      produtoNome: nome,
      variacaoId: raw && raw.variacaoId != null ? Number(raw.variacaoId) : null,
      sku: String(raw && raw.sku || "").trim(),
      cor: String(raw && raw.cor || "").trim(),
      nome: nome,
      tamanho: String(raw && raw.tamanho || "").trim(),
      quantidade: quantidade,
      preco: roundMoney(preco),
      precoUnitario: roundMoney(preco),
      custoUnitario: roundMoney(raw && raw.custoUnitario),
      subtotal: roundMoney(raw && raw.subtotal != null
        ? raw.subtotal
        : (Number(preco) || 0) * quantidade)
    };
  }

  function normalizeOrder(raw, index) {
    var status = raw && ORDER_STATUS.indexOf(raw.status) >= 0
      ? raw.status
      : "AGUARDANDO_PAGAMENTO";

    var itens = Array.isArray(raw && raw.itens)
      ? raw.itens.map(normalizeOrderItem)
      : [];

    var entrega = raw && raw.enderecoEntrega || {};
    var legado = raw && raw.endereco || {};
    var cep = String(entrega.cep || legado.cep || "").replace(/\D/g, "");
    var logradouro = String(entrega.logradouro || legado.endereco || "").trim();
    var numero = String(entrega.numero || legado.numero || "").trim();
    var snapshot = {
      destinatario: String(entrega.destinatario || raw && raw.clienteNome || "").trim(),
      cep: cep,
      logradouro: logradouro,
      numero: numero,
      complemento: String(entrega.complemento || legado.complemento || "").trim(),
      bairro: String(entrega.bairro || legado.bairro || "").trim(),
      cidade: String(entrega.cidade || legado.cidade || "").trim(),
      uf: String(entrega.uf || legado.uf || "").trim().toUpperCase()
    };

    return {
      id: Number(raw && raw.id) || index + 1,
      numero: String(raw && raw.numero || ("MAR-" + padNumber(index + 1))),
      clienteId: raw && raw.clienteId != null
        ? Number(raw.clienteId)
        : (raw && raw.usuarioId != null ? Number(raw.usuarioId) : null),
      usuarioId: raw && raw.usuarioId != null
        ? Number(raw.usuarioId)
        : (raw && raw.clienteId != null ? Number(raw.clienteId) : null),
      clienteNome: String(raw && raw.clienteNome || "Cliente").trim(),
      clienteEmail: String(raw && raw.clienteEmail || "").trim(),
      enderecoId: raw && raw.enderecoId != null ? Number(raw.enderecoId) : null,
      enderecoEntrega: snapshot,
      itens: itens,
      subtotal: roundMoney(raw && raw.subtotal),
      frete: roundMoney(raw && raw.frete),
      desconto: roundMoney(raw && raw.desconto),
      cupomId: raw && raw.cupomId != null ? Number(raw.cupomId) : null,
      cupomCodigo: String(raw && raw.cupomCodigo || "").trim().toUpperCase(),
      cupomDevolvido: Boolean(raw && raw.cupomDevolvido),
      total: roundMoney(raw && raw.total),
      status: status,
      pagamento: String(raw && raw.pagamento || ""),
      codigoRastreio: String(raw && raw.codigoRastreio || ""),
      idempotencyKey: String(raw && raw.idempotencyKey || ""),
      estoqueReservado: Boolean(raw && raw.estoqueReservado),
      endereco: {
        cep: cep,
        numero: numero,
        endereco: logradouro,
        complemento: snapshot.complemento,
        bairro: snapshot.bairro,
        cidade: snapshot.cidade,
        uf: snapshot.uf
      },
      criadoEm: raw && raw.criadoEm || new Date().toISOString(),
      atualizadoEm: raw && raw.atualizadoEm || raw && raw.criadoEm || new Date().toISOString()
    };
  }

  function findOrder(id) {
    return orders.filter(function (order) {
      return Number(order.id) === Number(id);
    })[0] || null;
  }

  /* Carregamento ----------------------------------------------------------- */

  function loadCollection(key, seed) {
    var raw = storage.getJSON(key, null);
    if (Array.isArray(raw)) return raw;

    var initial = seed();
    storage.setJSON(key, initial);
    return initial;
  }

  function ensureLoaded() {
    if (!categories) {
      categories = loadCollection(CATEGORIES_KEY, seedCategories).map(normalizeCategory);
    }

    if (!products) {
      products = loadCollection(PRODUCTS_KEY, seedProducts).map(normalizeProduct);
    }

    if (!addresses) {
      addresses = loadCollection(ADDRESSES_KEY, seedAddresses).map(normalizeAddress);
    }

    if (!coupons) {
      coupons = loadCollection(COUPONS_KEY, seedCoupons).map(normalizeCoupon);
    }

    if (!orders) {
      orders = loadCollection(ORDERS_KEY, seedOrders).map(normalizeOrder);
      cancelExpiredOrders();
      reconcileCouponUsage();
    }
  }

  function reload() {
    categories = null;
    products = null;
    orders = null;
    addresses = null;
    coupons = null;
    emit("storage");
  }

  /* API de categorias ------------------------------------------------------ */

  function getCategories() {
    ensureLoaded();
    return clone(categories);
  }

  function getCategory(id) {
    ensureLoaded();
    var category = findCategory(id);
    return category ? clone(category) : null;
  }

  function saveCategory(payload) {
    ensureLoaded();

    var data = payload || {};
    var id = data.id != null ? Number(data.id) : 0;
    var nome = String(data.nome || "").trim();

    if (nome.length < 2) {
      throw fieldError("Informe o nome da categoria.", "nome");
    }

    var slug = slugify(data.slug || nome);
    if (!slug) {
      throw fieldError("Informe um slug válido.", "slug");
    }

    var duplicate = categories.some(function (category) {
      return category.slug === slug && Number(category.id) !== id;
    });

    if (duplicate) {
      throw fieldError("Já existe uma categoria com este slug.", "slug");
    }

    var index = categories.findIndex(function (category) {
      return Number(category.id) === id;
    });

    var category = {
      id: index >= 0 ? id : nextId(categories),
      nome: nome,
      slug: slug,
      descricao: String(data.descricao || "").trim(),
      ativo: data.ativo !== false
    };

    if (index >= 0) categories[index] = category;
    else categories.push(category);

    storage.setJSON(CATEGORIES_KEY, categories);
    refreshProductCategoryNames();
    emit("categories");

    return clone(category);
  }

  function deleteCategory(id) {
    ensureLoaded();

    var key = Number(id);
    if (!findCategory(key)) {
      return { ok: false, reason: "Categoria não encontrada." };
    }

    var linked = products.some(function (product) {
      return Number(product.categoriaId) === key;
    });

    if (linked) {
      return {
        ok: false,
        reason: "Existem produtos vinculados a esta categoria. Mova-os antes de excluir."
      };
    }

    categories = categories.filter(function (category) {
      return Number(category.id) !== key;
    });

    storage.setJSON(CATEGORIES_KEY, categories);
    emit("categories");
    return { ok: true };
  }

  /* API de produtos -------------------------------------------------------- */

  function getProducts() {
    ensureLoaded();
    refreshProductCategoryNames();
    return clone(products);
  }

  function getProduct(id) {
    ensureLoaded();
    refreshProductCategoryNames();
    var product = findProduct(id);
    return product ? clone(product) : null;
  }

  function getActiveCategories() {
    ensureLoaded();

    return clone(categories.filter(function (category) {
      return category.ativo;
    }));
  }

  function getPublicProducts() {
    ensureLoaded();
    refreshProductCategoryNames();

    return clone(products.filter(function (product) {
      if (!product.ativo || !product.publicado) return false;

      var category = findCategory(product.categoriaId);
      return Boolean(category && category.ativo);
    })).map(function (product) {
      // Custo interno nunca é exposto no catálogo público.
      delete product.precoCusto;
      return product;
    });
  }

  function normalizeFormVariations(list) {
    var variations = (Array.isArray(list) ? list : [])
      .map(normalizeVariation)
      .filter(function (variation) {
        return variation.cor || variation.tamanho || variation.sku;
      });

    /*
     * Os IDs de variação são usados pelo carrinho para localizar o produto.
     * Por isso precisam ser únicos entre todos os produtos, não apenas dentro
     * do produto que está sendo salvo.
     */
    var highestId = 0;

    products.forEach(function (product) {
      (product.variacoes || []).forEach(function (variation) {
        highestId = Math.max(highestId, Number(variation.id) || 0);
      });
    });

    variations.forEach(function (variation) {
      highestId = Math.max(highestId, Number(variation.id) || 0);
    });

    var nextVariationId = highestId + 1;

    var seenSku = {};

    variations.forEach(function (variation) {
      if (!variation.id) {
        variation.id = nextVariationId;
        nextVariationId += 1;
      }

      delete variation._index;

      if (variation.sku) {
        var sku = variation.sku.toUpperCase();
        if (seenSku[sku]) {
          throw fieldError("O SKU " + variation.sku + " está repetido.", "variacoes");
        }
        seenSku[sku] = true;
      }
    });

    return variations;
  }

  function saveProduct(payload) {
    ensureLoaded();

    var data = payload || {};
    var id = data.id != null ? Number(data.id) : 0;
    var nome = String(data.nome || "").trim();

    if (nome.length < 2) {
      throw fieldError("Informe o nome do produto.", "nome");
    }

    var category = findCategory(data.categoriaId);
    if (!category) {
      throw fieldError("Selecione uma categoria.", "categoria");
    }

    var preco = Number(data.preco);
    if (data.preco === "" || data.preco == null || !isFinite(preco) || preco < 0) {
      throw fieldError("Informe um preço válido.", "preco");
    }

    var index = products.findIndex(function (product) {
      return Number(product.id) === id;
    });
    var existingProduct = index >= 0 ? products[index] : null;
    var precoCusto;

    if (data.precoCusto === "" || data.precoCusto == null) {
      // O custo é opcional na atualização; omiti-lo preserva o valor atual.
      precoCusto = existingProduct ? Number(existingProduct.precoCusto) || 0 : 0;
    } else {
      precoCusto = Number(data.precoCusto);

      if (!isFinite(precoCusto) || precoCusto < 0) {
        throw fieldError("O custo não pode ser negativo", "precoCusto");
      }
    }

    var variations = normalizeFormVariations(data.variacoes);
    var estoque;

    if (variations.length) {
      estoque = variations.reduce(function (total, variation) {
        return total + variation.estoque;
      }, 0);
    } else {
      estoque = Math.floor(Number(data.estoque));
      if (!isFinite(estoque) || estoque < 0) {
        throw fieldError("Informe um estoque válido.", "estoque");
      }
    }

    var slug = slugify(data.slug || nome);
    if (!slug) {
      throw fieldError("Informe um slug válido.", "slug");
    }

    var duplicate = products.some(function (product) {
      return product.slug === slug && Number(product.id) !== id;
    });

    if (duplicate) {
      throw fieldError("Já existe um produto com este slug.", "slug");
    }

    var colorNames = {};
    variations.forEach(function (variation) {
      if (variation.cor) colorNames[variation.cor] = true;
    });

    var incomingImages = normalizeColorImages(data.imagensPorCor);
    var imagensPorCor = {};
    Object.keys(incomingImages).forEach(function (color) {
      if (colorNames[color]) imagensPorCor[color] = incomingImages[color];
    });

    var product = {
      id: index >= 0 ? id : nextId(products),
      categoriaId: category.id,
      categoriaNome: category.nome,
      nome: nome,
      slug: slug,
      descricao: String(data.descricao || "").trim(),
      preco: roundMoney(preco),
      precoCusto: roundMoney(precoCusto),
      estoque: estoque,
      imagemUrl: data.imagemUrl !== undefined && data.imagemUrl !== null
        ? String(data.imagemUrl).trim()
        : "img/produto.jpg",
      imagensPorCor: imagensPorCor,
      guiaMedidas: String(data.guiaMedidas || "").trim(),
      ativo: data.ativo !== false,
      publicado: data.publicado !== false,
      variacoes: variations
    };

    if (index >= 0) products[index] = product;
    else products.push(product);

    storage.setJSON(PRODUCTS_KEY, products);
    emit("products");

    return clone(product);
  }

  function setProductFlag(id, flag, value) {
    ensureLoaded();

    if (flag !== "ativo" && flag !== "publicado") {
      throw fieldError("Campo inválido.", "produto");
    }

    var product = findProduct(id);
    if (!product) {
      throw fieldError("Produto não encontrado.", "produto");
    }

    product[flag] = Boolean(value);
    storage.setJSON(PRODUCTS_KEY, products);
    emit("products");
    return clone(product);
  }

  function deleteProduct(id) {
    ensureLoaded();

    var key = Number(id);
    var index = products.findIndex(function (product) {
      return Number(product.id) === key;
    });

    if (index < 0) return false;

    products.splice(index, 1);
    storage.setJSON(PRODUCTS_KEY, products);
    emit("products");
    return true;
  }

  /* API de pedidos --------------------------------------------------------- */

  function getOrders() {
    ensureLoaded();

    return clone(orders).sort(function (a, b) {
      var timeA = new Date(a.criadoEm).getTime() || 0;
      var timeB = new Date(b.criadoEm).getTime() || 0;
      return timeB - timeA || b.id - a.id;
    });
  }

  function getOrdersByUser(usuarioId) {
    ensureLoaded();

    return clone(orders)
      .filter(function (order) {
        return Number(order.usuarioId != null ? order.usuarioId : order.clienteId) === Number(usuarioId);
      })
      .sort(function (a, b) {
        var timeA = new Date(a.criadoEm).getTime() || 0;
        var timeB = new Date(b.criadoEm).getTime() || 0;
        return timeB - timeA || b.id - a.id;
      });
  }

  function getOrder(id) {
    ensureLoaded();
    var order = findOrder(id);
    return order ? clone(order) : null;
  }

  function getOrderForUser(usuarioId, id) {
    ensureLoaded();
    var order = findOrder(id);
    var owner = order && Number(order.usuarioId != null ? order.usuarioId : order.clienteId);

    if (!order || owner !== Number(usuarioId)) return null;
    return clone(order);
  }

  function getNextStatuses(status) {
    return (ORDER_TRANSITIONS[status] || []).slice();
  }

  function findVariationById(variacaoId) {
    for (var i = 0; i < products.length; i += 1) {
      var product = products[i];
      var variation = (product.variacoes || []).filter(function (entry) {
        return Number(entry.id) === Number(variacaoId);
      })[0];

      if (variation) return { product: product, variation: variation };
    }

    return null;
  }

  function recalcProductStock(product) {
    if (product.variacoes && product.variacoes.length) {
      product.estoque = product.variacoes.reduce(function (total, variation) {
        return total + Math.max(0, Number(variation.estoque) || 0);
      }, 0);
    }
  }

  function restoreStock(order) {
    if (!order || !order.estoqueReservado) return false;

    var touched = false;

    order.itens.forEach(function (item) {
      if (item.variacaoId == null) return;

      var found = findVariationById(item.variacaoId);
      if (!found) return;

      found.variation.estoque += item.quantidade;
      touched = true;
    });

    if (touched) {
      products.forEach(recalcProductStock);
      storage.setJSON(PRODUCTS_KEY, products);
      order.estoqueReservado = false;
    }

    return touched;
  }

  function cancelExpiredOrders() {
    var limit = Date.now() - PEDIDO_EXPIRACAO_HORAS * 3600000;
    var changed = false;

    orders.forEach(function (order) {
      var created = new Date(order.criadoEm).getTime();

      if (
        order.status === "AGUARDANDO_PAGAMENTO" &&
        isFinite(created) &&
        created < limit
      ) {
        restoreStock(order);
        restoreCoupon(order);
        order.status = "CANCELADO";
        order.atualizadoEm = new Date().toISOString();
        changed = true;
      }
    });

    if (changed) storage.setJSON(ORDERS_KEY, orders);
  }

  function createLegacyOrder(data) {
    var itens = (Array.isArray(data.itens) ? data.itens : [])
      .map(normalizeOrderItem)
      .filter(function (item) {
        return item.quantidade > 0;
      });

    if (!itens.length) {
      throw fieldError("O pedido precisa de ao menos um item.", "itens");
    }

    var subtotal = roundMoney(itens.reduce(function (total, item) {
      return total + item.preco * item.quantidade;
    }, 0));

    var frete = Math.max(0, roundMoney(data.frete));
    var desconto = Math.max(0, roundMoney(data.desconto));
    var id = nextId(orders);
    var now = new Date().toISOString();
    var endereco = {
      cep: String(data.endereco && data.endereco.cep || ""),
      numero: String(data.endereco && data.endereco.numero || ""),
      endereco: String(data.endereco && data.endereco.endereco || "")
    };

    var order = {
      id: id,
      numero: "MAR-" + padNumber(id),
      clienteId: data.clienteId != null ? Number(data.clienteId) : null,
      usuarioId: data.clienteId != null ? Number(data.clienteId) : null,
      clienteNome: String(data.clienteNome || "Cliente").trim(),
      clienteEmail: String(data.clienteEmail || "").trim(),
      enderecoId: null,
      enderecoEntrega: {
        destinatario: String(data.clienteNome || "Cliente").trim(),
        cep: endereco.cep.replace(/\D/g, ""),
        logradouro: endereco.endereco,
        numero: endereco.numero,
        complemento: "",
        bairro: "",
        cidade: "",
        uf: ""
      },
      itens: itens,
      subtotal: subtotal,
      frete: frete,
      desconto: desconto,
      cupomId: null,
      cupomCodigo: "",
      cupomDevolvido: false,
      total: roundMoney(subtotal - desconto + frete),
      status: ORDER_STATUS.indexOf(data.status) >= 0 ? data.status : "AGUARDANDO_PAGAMENTO",
      pagamento: String(data.pagamento || ""),
      codigoRastreio: "",
      idempotencyKey: String(data.idempotencyKey || ""),
      estoqueReservado: false,
      endereco: endereco,
      criadoEm: now,
      atualizadoEm: now
    };

    orders.push(order);
    storage.setJSON(ORDERS_KEY, orders);
    emit("orders");

    return clone(order);
  }

  function createOrder(payload) {
    ensureLoaded();

    var data = payload || {};
    var itensData = Array.isArray(data.itens) ? data.itens : [];
    var apiStyle = data.usuarioId != null ||
      data.enderecoId != null ||
      itensData.some(function (item) {
        return item && item.variacaoId != null;
      });

    if (!apiStyle) return createLegacyOrder(data);

    var idempotencyKey = String(data.idempotencyKey || "").trim();

    if (idempotencyKey) {
      var existing = orders.filter(function (order) {
        return Number(order.usuarioId) === Number(data.usuarioId) &&
          order.idempotencyKey === idempotencyKey;
      })[0];

      if (existing) return clone(existing);
    }

    var user = listUsers().filter(function (item) {
      return Number(item.id) === Number(data.usuarioId);
    })[0];

    if (!user) throw fieldError("Usuário não encontrado.", "usuario");
    if (!user.ativo) {
      throw fieldError("Não é possível criar pedido para um usuário inativo.", "usuario");
    }

    var address = findAddress(data.enderecoId);
    if (!address) throw fieldError("Endereço não encontrado.", "endereco");
    if (Number(address.usuarioId) !== Number(user.id)) {
      throw fieldError("Este endereço não pertence ao usuário informado.", "endereco");
    }
    if (!address.ativo) {
      throw fieldError("Não é possível usar um endereço inativo em um pedido.", "endereco");
    }

    if (!itensData.length) {
      throw fieldError("O pedido deve conter ao menos um item.", "itens");
    }

    var seenVariations = {};
    var resolved = itensData.map(function (item, index) {
      var variacaoId = item && item.variacaoId != null ? Number(item.variacaoId) : null;
      var quantidade = Math.floor(Number(item && item.quantidade));

      if (!variacaoId) throw fieldError("A variação do produto é obrigatória.", "itens");
      if (!isFinite(quantidade) || quantidade <= 0) {
        throw fieldError("A quantidade deve ser maior que zero.", "itens");
      }
      if (seenVariations[variacaoId]) {
        throw fieldError("O pedido não pode conter a mesma variação mais de uma vez.", "itens");
      }
      seenVariations[variacaoId] = true;

      var found = findVariationById(variacaoId);
      if (!found) throw fieldError("Variação do produto não encontrada.", "itens");

      var product = found.product;
      var variation = found.variation;

      if (!variation.ativo) throw fieldError("A variação do produto está inativa.", "itens");
      if (!product.ativo) throw fieldError("O produto está inativo.", "itens");
      if (!product.publicado) throw fieldError("O produto não está publicado.", "itens");

      var category = findCategory(product.categoriaId);
      if (category && !category.ativo) {
        throw fieldError("A categoria do produto está inativa.", "itens");
      }

      if (variation.estoque < quantidade) {
        throw fieldError(
          "Estoque insuficiente para a variação SKU " + (variation.sku || variation.tamanho) +
          ". Disponível: " + variation.estoque,
          "itens"
        );
      }

      return {
        id: index + 1,
        produtoId: product.id,
        produtoNome: product.nome,
        variacaoId: variation.id,
        sku: variation.sku,
        cor: variation.cor,
        nome: product.nome,
        tamanho: variation.tamanho,
        quantidade: quantidade,
        preco: product.preco,
        precoUnitario: product.preco,
        custoUnitario: roundMoney(product.precoCusto),
        subtotal: roundMoney(product.preco * quantidade)
      };
    });

    var subtotal = roundMoney(resolved.reduce(function (total, item) {
      return total + item.subtotal;
    }, 0));

    var totalItens = resolved.reduce(function (total, item) {
      return total + item.quantidade;
    }, 0);

    if (totalItens < PEDIDO_MINIMO_ITENS && subtotal < PEDIDO_MINIMO_VALOR) {
      throw fieldError(
        "O pedido mínimo é de " + PEDIDO_MINIMO_ITENS + " peças ou R$ " +
        PEDIDO_MINIMO_VALOR.toFixed(2).replace(".", ",") +
        ". Itens: " + totalItens + ", subtotal: R$ " +
        subtotal.toFixed(2).replace(".", ",") + ".",
        "itens"
      );
    }

    var frete = Math.max(0, roundMoney(data.frete));
    var cupomCodigo = String(data.cupomCodigo || "").trim();
    var coupon = cupomCodigo ? resolveCouponForUse(cupomCodigo) : null;
    var desconto = coupon ? calcularDescontoCupom(coupon, subtotal) : 0;

    resolved.forEach(function (item) {
      var found = findVariationById(item.variacaoId);
      found.variation.estoque -= item.quantidade;
      recalcProductStock(found.product);
    });

    var id = nextId(orders);
    var now = new Date().toISOString();

    if (coupon) {
      // O uso é reservado já na criação do pedido; o cancelamento devolve.
      coupon.quantidadeUsada += 1;
      coupon.atualizadoEm = now;
      storage.setJSON(COUPONS_KEY, coupons);
    }

    var snapshot = {
      destinatario: address.destinatario,
      cep: address.cep,
      logradouro: address.logradouro,
      numero: address.numero,
      complemento: address.complemento,
      bairro: address.bairro,
      cidade: address.cidade,
      uf: address.uf
    };

    var order = {
      id: id,
      numero: "MAR-" + padNumber(id),
      usuarioId: user.id,
      clienteId: user.id,
      clienteNome: user.nome,
      clienteEmail: user.email,
      enderecoId: address.id,
      enderecoEntrega: snapshot,
      itens: resolved,
      subtotal: subtotal,
      frete: frete,
      desconto: desconto,
      cupomId: coupon ? coupon.id : null,
      cupomCodigo: coupon ? coupon.codigo : "",
      cupomDevolvido: false,
      total: roundMoney(subtotal - desconto + frete),
      status: "AGUARDANDO_PAGAMENTO",
      pagamento: String(data.pagamento || ""),
      codigoRastreio: "",
      idempotencyKey: idempotencyKey,
      estoqueReservado: true,
      endereco: {
        cep: address.cep,
        numero: address.numero,
        endereco: address.logradouro,
        complemento: address.complemento,
        bairro: address.bairro,
        cidade: address.cidade,
        uf: address.uf
      },
      criadoEm: now,
      atualizadoEm: now
    };

    orders.push(order);
    storage.setJSON(PRODUCTS_KEY, products);
    storage.setJSON(ORDERS_KEY, orders);
    emit("products");
    emit("orders");

    if (coupon) emit("coupons");

    return clone(order);
  }

  function updateOrderStatus(id, status) {
    ensureLoaded();

    if (ORDER_STATUS.indexOf(status) < 0) {
      throw fieldError("Status de pedido inválido.", "status");
    }

    var order = findOrder(id);
    if (!order) {
      throw fieldError("Pedido não encontrado.", "status");
    }

    if (order.status === status) {
      throw fieldError("O pedido já está com este status.", "status");
    }

    var allowed = ORDER_TRANSITIONS[order.status] || [];

    if (allowed.indexOf(status) < 0) {
      throw fieldError(
        "Não é permitido alterar o status de " +
        (ORDER_STATUS_LABELS[order.status] || order.status) + " para " +
        (ORDER_STATUS_LABELS[status] || status) + ".",
        "status"
      );
    }

    if (status === "CANCELADO") {
      restoreStock(order);
      restoreCoupon(order);
    }

    order.status = status;
    order.atualizadoEm = new Date().toISOString();
    storage.setJSON(ORDERS_KEY, orders);
    emit("orders");

    return clone(order);
  }

  function updateOrderTracking(id, codigoRastreio) {
    ensureLoaded();

    var order = findOrder(id);
    if (!order) {
      throw fieldError("Pedido não encontrado.", "rastreio");
    }

    var codigo = String(codigoRastreio || "").trim();

    if (!codigo) {
      throw fieldError("Informe o código de rastreio.", "rastreio");
    }

    if (codigo.length > 100) {
      throw fieldError("O código de rastreio deve ter no máximo 100 caracteres.", "rastreio");
    }

    order.codigoRastreio = codigo;
    order.atualizadoEm = new Date().toISOString();
    storage.setJSON(ORDERS_KEY, orders);
    emit("orders");

    return clone(order);
  }

  function deleteOrder(id) {
    ensureLoaded();

    var index = orders.findIndex(function (order) {
      return Number(order.id) === Number(id);
    });

    if (index < 0) {
      throw fieldError("Pedido não encontrado.", "status");
    }

    if (orders[index].status !== "CANCELADO") {
      throw fieldError(
        "Apenas pedidos cancelados podem ser excluídos; cancele o pedido antes.",
        "status"
      );
    }

    orders.splice(index, 1);
    storage.setJSON(ORDERS_KEY, orders);
    emit("orders");

    return { ok: true };
  }

  /* API de endereços ------------------------------------------------------- */

  function getAddresses(usuarioId) {
    ensureLoaded();

    return clone(addressesOf(usuarioId)).sort(function (a, b) {
      if (a.ativo !== b.ativo) return a.ativo ? -1 : 1;
      if (a.principal !== b.principal) return a.principal ? -1 : 1;
      return a.id - b.id;
    });
  }

  function getAddress(usuarioId, id) {
    ensureLoaded();
    var address = findAddress(id);

    if (!address || Number(address.usuarioId) !== Number(usuarioId)) return null;
    return clone(address);
  }

  function saveAddress(usuarioId, payload) {
    ensureLoaded();

    var user = listUsers().filter(function (item) {
      return Number(item.id) === Number(usuarioId);
    })[0];

    if (!user) throw fieldError("Usuário não encontrado.", "usuario");
    if (!user.ativo) {
      throw fieldError("Não é possível cadastrar endereço para um usuário inativo.", "usuario");
    }

    var data = payload || {};
    var id = data.id != null ? Number(data.id) : 0;
    var fields = validateAddressData(data);
    var index = addresses.findIndex(function (address) {
      return Number(address.id) === id;
    });
    var now = new Date().toISOString();
    var existing = index >= 0 ? addresses[index] : null;
    var wasPrincipal = Boolean(existing && existing.principal);

    if (existing) {
      if (Number(existing.usuarioId) !== Number(usuarioId)) {
        throw fieldError("Este endereço não pertence ao usuário informado.", "usuario");
      }
      if (!existing.ativo) {
        throw fieldError("Não é possível atualizar um endereço desativado.", "endereco");
      }
      if (addressUsedInOrders(existing.id)) {
        throw fieldError(
          "Este endereço já foi utilizado em pedidos e não pode ser alterado; desative-o e cadastre um novo endereço.",
          "endereco"
        );
      }
    }

    var principal = Boolean(data.principal);

    if (principal) clearPrincipal(usuarioId, id);

    var address = {
      id: existing ? existing.id : nextId(addresses),
      usuarioId: Number(usuarioId),
      apelido: fields.apelido,
      destinatario: fields.destinatario,
      cep: fields.cep,
      logradouro: fields.logradouro,
      numero: fields.numero,
      complemento: fields.complemento,
      bairro: fields.bairro,
      cidade: fields.cidade,
      uf: fields.uf,
      principal: principal,
      ativo: existing ? existing.ativo : true,
      criadoEm: existing ? existing.criadoEm : now,
      atualizadoEm: now
    };

    if (!existing) {
      var hasPrincipal = addressesOf(usuarioId).some(function (entry) {
        return entry.ativo && entry.principal;
      });

      if (!principal && !hasPrincipal) {
        address.principal = true;
      }

      addresses.push(address);
    } else {
      // Ao desmarcar o principal, outro endereço ativo assume; se não houver,
      // o endereço continua principal (mesma regra da API).
      if (wasPrincipal && !principal) {
        addresses[index] = address;

        if (!promotePrincipal(usuarioId, address.id)) {
          address.principal = true;
        }
      }

      addresses[index] = address;
    }

    storage.setJSON(ADDRESSES_KEY, addresses);
    emit("addresses");

    return clone(address);
  }

  function setAddressActive(usuarioId, id, active) {
    ensureLoaded();

    var address = findAddress(id);
    if (!address || Number(address.usuarioId) !== Number(usuarioId)) {
      throw fieldError("Endereço não encontrado.", "endereco");
    }

    var next = Boolean(active);
    if (address.ativo === next) {
      throw fieldError(
        next ? "Este endereço já está ativo." : "Este endereço já está desativado.",
        "endereco"
      );
    }

    var wasPrincipal = address.principal;
    address.ativo = next;
    address.atualizadoEm = new Date().toISOString();

    if (!next) {
      address.principal = false;
    } else {
      var hasPrincipal = addressesOf(usuarioId).some(function (entry) {
        return entry.ativo && entry.principal;
      });

      if (!hasPrincipal) {
        clearPrincipal(usuarioId, address.id);
        address.principal = true;
      }
    }

    if (!next && wasPrincipal) {
      promotePrincipal(usuarioId, address.id);
    }

    storage.setJSON(ADDRESSES_KEY, addresses);
    emit("addresses");

    return clone(address);
  }

  function setPrincipalAddress(usuarioId, id) {
    ensureLoaded();

    var address = findAddress(id);
    if (!address || Number(address.usuarioId) !== Number(usuarioId)) {
      throw fieldError("Endereço não encontrado.", "endereco");
    }
    if (!address.ativo) {
      throw fieldError("Não é possível definir um endereço inativo como principal.", "endereco");
    }
    if (address.principal) {
      throw fieldError("Este endereço já é o principal.", "endereco");
    }

    clearPrincipal(usuarioId, address.id);
    address.principal = true;
    address.atualizadoEm = new Date().toISOString();

    storage.setJSON(ADDRESSES_KEY, addresses);
    emit("addresses");

    return clone(address);
  }

  function deleteAddress(usuarioId, id) {
    ensureLoaded();

    var index = addresses.findIndex(function (address) {
      return Number(address.id) === Number(id) &&
        Number(address.usuarioId) === Number(usuarioId);
    });

    if (index < 0) {
      return { ok: false, reason: "Endereço não encontrado." };
    }

    if (addressUsedInOrders(id)) {
      return {
        ok: false,
        reason: "Este endereço já foi utilizado em pedidos e não pode ser excluído; desative-o."
      };
    }

    var wasPrincipal = addresses[index].principal;
    addresses.splice(index, 1);

    if (wasPrincipal) promotePrincipal(usuarioId, id);

    storage.setJSON(ADDRESSES_KEY, addresses);
    emit("addresses");

    return { ok: true };
  }

  /* Relatórios ------------------------------------------------------------- */

  function reportPeriod(inicio, fim) {
    if (!inicio || !fim) {
      throw fieldError(
        "Informe as duas datas do período (início e fim)",
        "periodo"
      );
    }

    var inicioIso = parseInstant(inicio);
    var fimIso = parseInstant(fim);

    if (!inicioIso || !fimIso) {
      throw fieldError("Informe datas válidas para o período", "periodo");
    }

    var start = new Date(inicioIso).getTime();
    var end = new Date(fimIso).getTime();

    if (start > end) {
      throw fieldError(
        "A data inicial não pode ser posterior à data final",
        "periodo"
      );
    }

    return { inicio: inicioIso, fim: fimIso, start: start, end: end };
  }

  function reportDay(value) {
    var date = new Date(value);

    if (!isFinite(date.getTime())) {
      return "1970-01-01";
    }

    return date.toISOString().slice(0, 10);
  }

  function reportStatus(status) {
    if (status == null || status === "") return null;

    if (ORDER_STATUS.indexOf(status) < 0) {
      throw fieldError("Status de pedido inválido.", "status");
    }

    return status;
  }

  function reportOrders(period, status) {
    return orders.filter(function (order) {
      var created = new Date(order.criadoEm).getTime();

      if (!isFinite(created) || created < period.start || created > period.end) {
        return false;
      }

      if (status) return order.status === status;

      return STATUS_VENDA.indexOf(order.status) >= 0;
    }).sort(function (a, b) {
      return (new Date(a.criadoEm).getTime() || 0) -
        (new Date(b.criadoEm).getTime() || 0) || a.id - b.id;
    });
  }

  function reportItemSubtotal(item) {
    if (item && item.subtotal != null && isFinite(Number(item.subtotal))) {
      return roundMoney(item.subtotal);
    }

    return roundMoney((Number(item && item.precoUnitario) || 0) *
      (Number(item && item.quantidade) || 0));
  }

  function reportItemCost(item) {
    return roundMoney((Number(item && item.custoUnitario) || 0) *
      (Number(item && item.quantidade) || 0));
  }

  function reportProductKey(item) {
    return "v" + Number(item.variacaoId);
  }

  function reportProductEntry(item) {
    return {
      produtoId: item.produtoId != null ? Number(item.produtoId) : null,
      produtoNome: String(item.produtoNome || item.nome || "Produto"),
      variacaoId: Number(item.variacaoId),
      sku: String(item.sku || ""),
      quantidade: 0,
      receita: 0,
      custo: 0,
      lucro: 0
    };
  }

  function getVendasReport(inicio, fim, status) {
    ensureLoaded();

    var period = reportPeriod(inicio, fim);
    var statusFiltro = reportStatus(status);
    var list = reportOrders(period, statusFiltro);

    var totalPedidos = list.length;
    var totalItens = 0;
    var subtotal = 0;
    var frete = 0;
    var descontos = 0;
    var receitaTotal = 0;
    var statusMap = {};
    var days = {};
    var products = {};

    list.forEach(function (order) {
      var receitaPedido = roundMoney(order.total);
      var day = reportDay(order.criadoEm);

      subtotal += Number(order.subtotal) || 0;
      frete += Number(order.frete) || 0;
      descontos += Number(order.desconto) || 0;
      receitaTotal += receitaPedido;

      if (!statusMap[order.status]) {
        statusMap[order.status] = { status: order.status, pedidos: 0, receita: 0 };
      }

      statusMap[order.status].pedidos += 1;
      statusMap[order.status].receita += receitaPedido;

      if (!days[day]) days[day] = { data: day, pedidos: 0, receita: 0 };
      days[day].pedidos += 1;
      days[day].receita += receitaPedido;

      (order.itens || []).forEach(function (item) {
        var quantidade = Math.max(0, Math.floor(Number(item.quantidade) || 0));
        totalItens += quantidade;

        if (item.variacaoId == null) return;

        var key = reportProductKey(item);
        var entry = products[key] || reportProductEntry(item);
        entry.quantidade += quantidade;
        entry.receita += reportItemSubtotal(item);
        products[key] = entry;
      });
    });

    var porStatus = ORDER_STATUS.filter(function (statusPedido) {
      return Boolean(statusMap[statusPedido]);
    }).map(function (statusPedido) {
      var entry = statusMap[statusPedido];
      return {
        status: entry.status,
        pedidos: entry.pedidos,
        receita: roundMoney(entry.receita)
      };
    });

    var porDia = Object.keys(days).sort().map(function (day) {
      var entry = days[day];
      return {
        data: entry.data,
        pedidos: entry.pedidos,
        receita: roundMoney(entry.receita)
      };
    });

    var produtosMaisVendidos = Object.keys(products).map(function (key) {
      var entry = products[key];
      return {
        produtoId: entry.produtoId,
        produtoNome: entry.produtoNome,
        variacaoId: entry.variacaoId,
        sku: entry.sku,
        quantidade: entry.quantidade,
        receita: roundMoney(entry.receita)
      };
    }).sort(function (a, b) {
      return b.receita - a.receita || b.quantidade - a.quantidade;
    }).slice(0, 10);

    return {
      inicio: period.inicio,
      fim: period.fim,
      statusFiltro: statusFiltro,
      totalPedidos: totalPedidos,
      totalItens: totalItens,
      subtotal: roundMoney(subtotal),
      frete: roundMoney(frete),
      descontos: roundMoney(descontos),
      receitaTotal: roundMoney(receitaTotal),
      ticketMedio: totalPedidos
        ? roundMoney(receitaTotal / totalPedidos)
        : 0,
      porStatus: porStatus,
      porDia: porDia,
      produtosMaisVendidos: produtosMaisVendidos
    };
  }

  function getClientesReport(inicio, fim) {
    ensureLoaded();

    var period = reportPeriod(inicio, fim);
    var clientes = listUsers().filter(function (user) {
      return user.tipoPerfil === "CLIENTE";
    });

    var novos = clientes.filter(function (cliente) {
      var created = new Date(cliente.criadoEm).getTime();
      return isFinite(created) && created >= period.start && created <= period.end;
    }).sort(function (a, b) {
      return (new Date(b.criadoEm).getTime() || 0) -
        (new Date(a.criadoEm).getTime() || 0) || b.id - a.id;
    });

    var ativos = clientes.filter(function (cliente) {
      return cliente.ativo;
    }).length;
    var days = {};

    novos.forEach(function (cliente) {
      var day = reportDay(cliente.criadoEm);
      days[day] = (days[day] || 0) + 1;
    });

    return {
      inicio: period.inicio,
      fim: period.fim,
      novosCadastros: novos.length,
      totalClientes: clientes.length,
      clientesAtivos: ativos,
      clientesInativos: clientes.length - ativos,
      porDia: Object.keys(days).sort().map(function (day) {
        return { data: day, cadastros: days[day] };
      }),
      clientes: novos.map(function (cliente) {
        return {
          id: cliente.id,
          nome: cliente.nome,
          email: cliente.email,
          telefone: cliente.telefone || "",
          ativo: cliente.ativo,
          criadoEm: cliente.criadoEm
        };
      })
    };
  }

  function getLucrosReport(inicio, fim, status) {
    ensureLoaded();

    var period = reportPeriod(inicio, fim);
    var statusFiltro = reportStatus(status);
    var list = reportOrders(period, statusFiltro);

    var totalPedidos = list.length;
    var totalItens = 0;
    var receitaItens = 0;
    var custoItens = 0;
    var descontos = 0;
    var freteArrecadado = 0;
    var products = {};
    var days = {};

    list.forEach(function (order) {
      var day = reportDay(order.criadoEm);
      var descontoPedido = roundMoney(order.desconto);
      var receitaPedido = 0;
      var custoPedido = 0;

      freteArrecadado += Number(order.frete) || 0;
      descontos += descontoPedido;

      (order.itens || []).forEach(function (item) {
        var quantidade = Math.max(0, Math.floor(Number(item.quantidade) || 0));
        var receitaItem = reportItemSubtotal(item);
        var custoItem = reportItemCost(item);

        totalItens += quantidade;
        receitaItens += receitaItem;
        custoItens += custoItem;
        receitaPedido += receitaItem;
        custoPedido += custoItem;

        if (item.variacaoId == null) return;

        var key = reportProductKey(item);
        var entry = products[key] || reportProductEntry(item);
        entry.quantidade += quantidade;
        entry.receita += receitaItem;
        entry.custo += custoItem;
        entry.lucro += receitaItem - custoItem;
        products[key] = entry;
      });

      if (!days[day]) {
        days[day] = {
          data: day,
          receita: 0,
          custo: 0,
          descontos: 0,
          lucro: 0
        };
      }

      days[day].receita += receitaPedido;
      days[day].custo += custoPedido;
      days[day].descontos += descontoPedido;
      days[day].lucro += receitaPedido - custoPedido - descontoPedido;
    });

    var lucroBruto = receitaItens - custoItens - descontos;

    return {
      inicio: period.inicio,
      fim: period.fim,
      statusFiltro: statusFiltro,
      totalPedidos: totalPedidos,
      totalItens: totalItens,
      receitaItens: roundMoney(receitaItens),
      custoItens: roundMoney(custoItens),
      descontos: roundMoney(descontos),
      freteArrecadado: roundMoney(freteArrecadado),
      lucroBruto: roundMoney(lucroBruto),
      margemBrutaPercentual: receitaItens > 0
        ? roundMoney(lucroBruto * 100 / receitaItens)
        : 0,
      porProduto: Object.keys(products).map(function (key) {
        var entry = products[key];
        return {
          produtoId: entry.produtoId,
          produtoNome: entry.produtoNome,
          variacaoId: entry.variacaoId,
          sku: entry.sku,
          quantidade: entry.quantidade,
          receita: roundMoney(entry.receita),
          custo: roundMoney(entry.custo),
          lucro: roundMoney(entry.lucro)
        };
      }).sort(function (a, b) {
        return b.lucro - a.lucro || b.receita - a.receita;
      }),
      porDia: Object.keys(days).sort().map(function (day) {
        var entry = days[day];
        return {
          data: entry.data,
          receita: roundMoney(entry.receita),
          custo: roundMoney(entry.custo),
          descontos: roundMoney(entry.descontos),
          lucro: roundMoney(entry.lucro)
        };
      })
    };
  }

  /* API de usuários -------------------------------------------------------- */

  function listUsers() {
    return Marea.session ? Marea.session.listUsers() : [];
  }

  function updateUser(id, changes) {
    if (!Marea.session) {
      throw fieldError("Sessão indisponível.", "usuario");
    }

    var data = changes || {};
    var users = listUsers();
    var user = users.filter(function (item) {
      return Number(item.id) === Number(id);
    })[0];

    if (!user) {
      throw fieldError("Usuário não encontrado.", "usuario");
    }

    var payload = {};

    if (Object.prototype.hasOwnProperty.call(data, "nome")) {
      var nome = String(data.nome || "").trim();
      if (nome.length < 3) {
        throw fieldError("O nome deve ter pelo menos 3 caracteres.", "nome");
      }
      payload.nome = nome;
    }

    if (Object.prototype.hasOwnProperty.call(data, "email")) {
      var email = String(data.email || "").trim().toLowerCase();
      if (!/^\S+@\S+\.\S+$/.test(email)) {
        throw fieldError("Informe um e-mail válido.", "email");
      }

      var duplicate = users.some(function (item) {
        return String(item.email || "").toLowerCase() === email &&
          Number(item.id) !== Number(id);
      });

      if (duplicate) {
        throw fieldError("Este e-mail já está em uso.", "email");
      }

      var demoEmails = ["admin@marea.com", "cliente@marea.com"];
      if (demoEmails.indexOf(String(user.email).toLowerCase()) >= 0 && email !== String(user.email).toLowerCase()) {
        throw fieldError("As contas de demonstração mantêm o e-mail original nesta fase.", "email");
      }

      payload.email = email;
    }

    if (Object.prototype.hasOwnProperty.call(data, "telefone")) {
      var telefone = String(data.telefone || "").trim();
      if (telefone.length > 20) {
        throw fieldError("O telefone deve ter no máximo 20 caracteres.", "telefone");
      }
      payload.telefone = telefone;
    }

    if (Object.prototype.hasOwnProperty.call(data, "tipoPerfil")) {
      if (data.tipoPerfil !== "ADMIN" && data.tipoPerfil !== "CLIENTE") {
        throw fieldError("Perfil inválido.", "perfil");
      }
      payload.tipoPerfil = data.tipoPerfil;
    }

    if (Object.prototype.hasOwnProperty.call(data, "ativo")) {
      payload.ativo = Boolean(data.ativo);
    }

    var updated = Marea.session.updateUser(id, payload);
    emit("users");
    return updated;
  }

  function createAdmin(payload) {
    if (!Marea.session || typeof Marea.session.createAdmin !== "function") {
      throw fieldError("Sessão indisponível.", "usuario");
    }

    return Marea.session.createAdmin(payload).then(function (user) {
      emit("users");
      return clone(user);
    });
  }

  function getSummary() {
    ensureLoaded();
    var users = listUsers();

    return {
      categorias: categories.length,
      categoriasAtivas: categories.filter(function (category) {
        return category.ativo;
      }).length,
      produtos: products.length,
      publicados: products.filter(function (product) {
        return product.publicado && product.ativo;
      }).length,
      pedidos: orders.length,
      aguardando: orders.filter(function (order) {
        return order.status === "AGUARDANDO_PAGAMENTO";
      }).length,
      usuarios: users.length,
      usuariosAtivos: users.filter(function (user) {
        return user.ativo;
      }).length,
      cupons: coupons.length,
      cuponsVigentes: coupons.filter(function (coupon) {
        return couponVigente(coupon, Date.now());
      }).length
    };
  }

  /* Sincronização entre abas ----------------------------------------------- */

  if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
    window.addEventListener("storage", function (event) {
      if (event.key && [CATEGORIES_KEY, PRODUCTS_KEY, ORDERS_KEY, ADDRESSES_KEY, COUPONS_KEY].indexOf(event.key) < 0) {
        return;
      }

      reload();
    });
  }

  Marea.adminData = {
    CATEGORIES_KEY: CATEGORIES_KEY,
    PRODUCTS_KEY: PRODUCTS_KEY,
    ORDERS_KEY: ORDERS_KEY,
    ADDRESSES_KEY: ADDRESSES_KEY,
    COUPONS_KEY: COUPONS_KEY,
    PEDIDO_MINIMO_ITENS: PEDIDO_MINIMO_ITENS,
    PEDIDO_MINIMO_VALOR: PEDIDO_MINIMO_VALOR,
    PEDIDO_EXPIRACAO_HORAS: PEDIDO_EXPIRACAO_HORAS,
    ORDER_STATUS: ORDER_STATUS.slice(),
    ORDER_STATUS_LABELS: Object.assign({}, ORDER_STATUS_LABELS),
    ORDER_TRANSITIONS: clone(ORDER_TRANSITIONS),
    PROFILE_LABELS: Object.assign({}, PROFILE_LABELS),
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
    reload: reload
  };
})(window.Marea);
