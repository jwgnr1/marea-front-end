(function (Marea) {
  "use strict";

  var config = Marea.config || { apiBaseUrl: "/api", requestTimeoutMs: 15000, pageSize: 100 };
  var token = null;
  var unauthorizedHandler = null;

  function ApiError(message, options) {
    this.name = "ApiError";
    this.message = message || "Não foi possível concluir a solicitação.";
    this.status = options && options.status ? options.status : 0;
    this.payload = options && options.payload ? options.payload : null;
    this.network = Boolean(options && options.network);
    this.fields = {};
    this.field = "";

    var campos = this.payload && Array.isArray(this.payload.campos)
      ? this.payload.campos
      : [];

    for (var index = 0; index < campos.length; index += 1) {
      var campo = campos[index] && campos[index].campo;
      var mensagem = campos[index] && campos[index].mensagem;

      if (!campo) continue;
      if (!this.fields[campo]) this.fields[campo] = mensagem || this.message;
    }

    this.field = Object.keys(this.fields)[0] || "";

    if (typeof Error.captureStackTrace === "function") {
      Error.captureStackTrace(this, ApiError);
    }
  }

  ApiError.prototype = Object.create(Error.prototype);
  ApiError.prototype.constructor = ApiError;

  function setToken(value) {
    token = value ? String(value) : null;
  }

  function getToken() {
    return token;
  }

  function onUnauthorized(handler) {
    unauthorizedHandler = typeof handler === "function" ? handler : null;
  }

  function buildQuery(params) {
    if (!params) return "";

    var parts = [];

    Object.keys(params).forEach(function (key) {
      var value = params[key];

      if (value === undefined || value === null || value === "") return;

      if (Array.isArray(value)) {
        value.forEach(function (entry) {
          if (entry !== undefined && entry !== null && entry !== "") {
            parts.push(encodeURIComponent(key) + "=" + encodeURIComponent(entry));
          }
        });
        return;
      }

      parts.push(encodeURIComponent(key) + "=" + encodeURIComponent(value));
    });

    return parts.length ? "?" + parts.join("&") : "";
  }

  function parseBody(response) {
    var type = String(response.headers.get("content-type") || "");

    if (response.status === 204) return Promise.resolve(null);

    if (type.indexOf("application/json") >= 0) {
      return response.json().catch(function () {
        return null;
      });
    }

    return response.text().then(function (text) {
      return text ? { mensagem: text } : null;
    });
  }

  function request(path, options) {
    var settings = options || {};
    var method = String(settings.method || "GET").toUpperCase();
    var authenticated = settings.auth !== false;
    var url = /^https?:\/\//i.test(path)
      ? path
      : config.apiBaseUrl + (path.charAt(0) === "/" ? path : "/" + path);
    var query = buildQuery(settings.query);
    var headers = Object.assign({ Accept: "application/json" }, settings.headers || {});
    var controller = typeof AbortController === "function" ? new AbortController() : null;
    var timeout = window.setTimeout(function () {
      if (controller) controller.abort();
    }, settings.timeoutMs || config.requestTimeoutMs);

    if (settings.body !== undefined && settings.body !== null) {
      headers["Content-Type"] = "application/json";
    }

    if (authenticated && token) {
      headers.Authorization = "Bearer " + token;
    }

    return fetch(url + query, {
      method: method,
      headers: headers,
      body: settings.body !== undefined && settings.body !== null
        ? JSON.stringify(settings.body)
        : undefined,
      signal: controller ? controller.signal : undefined
    }).then(function (response) {
      return parseBody(response).then(function (payload) {
        if (response.ok) return payload;
        throw new ApiError(
          payload && (payload.mensagem || payload.erro) || "Não foi possível concluir a solicitação.",
          { status: response.status, payload: payload }
        );
      });
    }).catch(function (error) {
      if (error instanceof ApiError) {
        if (error.status === 401 && authenticated && typeof unauthorizedHandler === "function") {
          unauthorizedHandler(error);
        }
        throw error;
      }

      throw new ApiError(
        error && error.name === "AbortError"
          ? "A solicitação demorou mais que o esperado. Tente novamente."
          : "Falha de conexão com a API. Verifique se o servidor está no ar.",
        { network: true }
      );
    }).finally(function () {
      window.clearTimeout(timeout);
    });
  }

  function get(path, query, options) {
    return request(path, Object.assign({}, options || {}, { method: "GET", query: query }));
  }

  function post(path, body, options) {
    return request(path, Object.assign({}, options || {}, { method: "POST", body: body }));
  }

  function put(path, body, options) {
    return request(path, Object.assign({}, options || {}, { method: "PUT", body: body }));
  }

  function patch(path, body, options) {
    return request(path, Object.assign({}, options || {}, { method: "PATCH", body: body }));
  }

  function del(path, options) {
    return request(path, Object.assign({}, options || {}, { method: "DELETE" }));
  }

  /*
   * Percorre todas as páginas de um endpoint paginado e devolve a lista
   * completa. Usado nas telas administrativas, que trabalham com o conjunto
   * inteiro antes de filtrar localmente.
   */
  function fetchAll(path, params) {
    var base = Object.assign({}, params || {});
    var size = Math.min(100, Math.max(1, Number(base.size) || config.pageSize));
    var first = null;
    var all = [];

    base.page = 0;
    base.size = size;

    return get(path, base).then(function (page) {
      if (!page || !Array.isArray(page.content)) {
        return Array.isArray(page) ? page : [];
      }

      first = page;
      all = all.concat(page.content);

      var totalPages = Math.max(1, Number(page.totalPages) || 1);
      var chain = Promise.resolve();

      for (var number = 1; number < totalPages; number += 1) {
        chain = chain.then(function (nextPage) {
          return function () {
            var query = Object.assign({}, base, { page: nextPage });
            return get(path, query).then(function (result) {
              if (result && Array.isArray(result.content)) {
                all = all.concat(result.content);
              }
            });
          };
        }(number));
      }

      return chain.then(function () {
        return all;
      });
    });
  }

  function idempotencyKey() {
    if (window.crypto && typeof window.crypto.randomUUID === "function") {
      return window.crypto.randomUUID();
    }

    return "marea-" + Date.now().toString(36) + "-" +
      Math.random().toString(36).slice(2, 10);
  }

  Marea.api = {
    ApiError: ApiError,
    setToken: setToken,
    getToken: getToken,
    onUnauthorized: onUnauthorized,
    request: request,
    get: get,
    post: post,
    put: put,
    patch: patch,
    delete: del,
    fetchAll: fetchAll,
    idempotencyKey: idempotencyKey,
    buildQuery: buildQuery
  };
})(window.Marea);
