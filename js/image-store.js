(function (Marea) {
  "use strict";

  /**
   * Armazenamento local das fotos enviadas pelo painel.
   * IndexedDB é usado como armazenamento principal (aceita arquivos maiores).
   * O localStorage serve apenas como contingência para navegadores sem IndexedDB.
   *
   * O produto guarda uma referência estável no formato "local-image:<chave>".
   * A URL exibida é resolvida por este módulo, inclusive após recarregar a página.
   */
  var DB_NAME = "marea-images";
  var DB_VERSION = 1;
  var STORE_NAME = "images";
  var FALLBACK_KEY = "marea.images.fallback";
  var REF_PREFIX = "local-image:";
  var MAX_FILE_BYTES = 8 * 1024 * 1024;
  var ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif"];

  var PLACEHOLDER = "data:image/svg+xml;charset=UTF-8," + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="450" viewBox="0 0 300 450">' +
      '<rect width="300" height="450" fill="#d9d9d9"/>' +
      '<path d="M78 300l56-74 45 52 34-40 68 62H78z" fill="#a9b3a9"/>' +
      '<circle cx="204" cy="148" r="24" fill="#a9b3a9"/>' +
      '<text x="150" y="345" text-anchor="middle" font-family="Arial, sans-serif" font-size="16" fill="#6b776a">Sem imagem</text>' +
    "</svg>"
  );

  var cache = {};
  var listeners = new Set();
  var dbPromise = null;
  var started = false;
  var resolveReady;
  var ready = new Promise(function (resolve) {
    resolveReady = resolve;
  });

  function hasIndexedDB() {
    try {
      return typeof window !== "undefined" &&
        window.indexedDB != null &&
        typeof window.indexedDB.open === "function";
    } catch (erro) {
      return false;
    }
  }

  function openDatabase() {
    return new Promise(function (resolve, reject) {
      if (!hasIndexedDB()) {
        reject(new Error("IndexedDB indisponível."));
        return;
      }

      var request = window.indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = function () {
        var db = request.result;

        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };

      request.onsuccess = function () {
        resolve(request.result);
      };

      request.onerror = function () {
        reject(request.error || new Error("Não foi possível abrir o armazenamento de imagens."));
      };

      request.onblocked = function () {
        reject(new Error("O armazenamento de imagens está bloqueado por outra aba."));
      };
    });
  }

  function database() {
    if (!dbPromise) dbPromise = openDatabase();
    return dbPromise;
  }

  function makeKey() {
    return "img-" + Date.now().toString(36) + "-" +
      Math.random().toString(36).slice(2, 10);
  }

  function reference(key) {
    return REF_PREFIX + key;
  }

  function isReference(value) {
    return typeof value === "string" && value.indexOf(REF_PREFIX) === 0;
  }

  function keyOf(value) {
    return String(value || "").slice(REF_PREFIX.length);
  }

  function notify() {
    listeners.forEach(function (listener) {
      listener("images");
    });
  }

  function readFile(file) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();

      reader.onload = function () {
        resolve(String(reader.result || ""));
      };

      reader.onerror = function () {
        reject(new Error("Não foi possível ler a imagem selecionada."));
      };

      reader.readAsDataURL(file);
    });
  }

  function putRecord(key, dataUrl) {
    return database().then(function (db) {
      return new Promise(function (resolve, reject) {
        var transaction = db.transaction(STORE_NAME, "readwrite");

        transaction.oncomplete = function () {
          resolve();
        };
        transaction.onerror = function () {
          reject(transaction.error || new Error("Não foi possível salvar a imagem."));
        };
        transaction.onabort = function () {
          reject(transaction.error || new Error("Não foi possível salvar a imagem."));
        };

        transaction.objectStore(STORE_NAME).put(dataUrl, key);
      });
    });
  }

  function deleteRecord(key) {
    return database().then(function (db) {
      return new Promise(function (resolve, reject) {
        var transaction = db.transaction(STORE_NAME, "readwrite");

        transaction.oncomplete = function () {
          resolve();
        };
        transaction.onerror = function () {
          reject(transaction.error || new Error("Não foi possível remover a imagem."));
        };
        transaction.onabort = function () {
          reject(transaction.error || new Error("Não foi possível remover a imagem."));
        };

        transaction.objectStore(STORE_NAME).delete(key);
      });
    });
  }

  function allRecords() {
    return database().then(function (db) {
      return new Promise(function (resolve, reject) {
        var transaction = db.transaction(STORE_NAME, "readonly");
        var result = {};
        var request = transaction.objectStore(STORE_NAME).openCursor();

        request.onsuccess = function () {
          var cursor = request.result;

          if (!cursor) {
            resolve(result);
            return;
          }

          result[cursor.key] = String(cursor.value || "");
          cursor.continue();
        };

        request.onerror = function () {
          reject(request.error || new Error("Não foi possível carregar as imagens."));
        };
      });
    });
  }

  function readFallback() {
    try {
      var raw = Marea.storage ? Marea.storage.get(FALLBACK_KEY) : null;
      var parsed = raw ? JSON.parse(raw) : null;
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch (erro) {
      return {};
    }
  }

  function writeFallback(map) {
    try {
      if (Marea.storage && Marea.storage.set(FALLBACK_KEY, JSON.stringify(map)) === false) {
        throw new Error("Armazenamento local indisponível.");
      }
    } catch (erro) {
      throw new Error("Não há espaço neste navegador para armazenar a imagem. Tente uma foto menor.");
    }
  }

  function saveFallback(key, dataUrl) {
    var map = readFallback();
    map[key] = dataUrl;
    writeFallback(map);
  }

  function removeFallback(key) {
    var map = readFallback();
    delete map[key];
    writeFallback(map);
  }

  function validate(file) {
    if (!file) {
      throw new Error("Selecione uma imagem.");
    }

    if (ALLOWED_TYPES.indexOf(String(file.type || "").toLowerCase()) < 0) {
      throw new Error("Escolha um arquivo JPG, PNG, WebP, GIF ou AVIF.");
    }

    if (file.size > MAX_FILE_BYTES) {
      throw new Error("A imagem deve ter no máximo 8 MB.");
    }
  }

  function save(file) {
    return Promise.resolve().then(function () {
      validate(file);
      return readFile(file);
    }).then(function (dataUrl) {
      var key = makeKey();

      function keep() {
        cache[reference(key)] = dataUrl;
        notify();
        return reference(key);
      }

      if (!hasIndexedDB()) {
        saveFallback(key, dataUrl);
        return keep();
      }

      return putRecord(key, dataUrl).then(keep, function () {
        saveFallback(key, dataUrl);
        return keep();
      });
    });
  }

  function remove(value) {
    if (!isReference(value)) return Promise.resolve();

    var key = keyOf(value);
    delete cache[value];
    notify();

    if (!hasIndexedDB()) {
      removeFallback(key);
      return Promise.resolve();
    }

    return deleteRecord(key).catch(function () {
      removeFallback(key);
    });
  }

  function url(value) {
    if (isReference(value)) {
      return cache[value] || PLACEHOLDER;
    }

    return value || PLACEHOLDER;
  }

  function load() {
    if (started) return ready;
    started = true;

    function finish(records) {
      Object.keys(records || {}).forEach(function (key) {
        cache[reference(key)] = records[key];
      });

      resolveReady();
      notify();
    }

    if (!hasIndexedDB()) {
      finish(readFallback());
      return ready;
    }

    allRecords().then(finish, function () {
      finish(readFallback());
    });

    return ready;
  }

  function subscribe(listener) {
    listeners.add(listener);
    return function () {
      listeners.delete(listener);
    };
  }

  Marea.productImages = {
    MAX_FILE_BYTES: MAX_FILE_BYTES,
    PLACEHOLDER: PLACEHOLDER,
    ready: ready,
    load: load,
    read: readFile,
    save: save,
    remove: remove,
    url: url,
    isReference: isReference,
    subscribe: subscribe
  };

  load();
})(window.Marea);
