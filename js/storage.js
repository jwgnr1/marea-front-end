(function (Marea) {
  "use strict";

  var memory = new Map();
  var available = detect();

  function detect() {
    try {
      var key = "__marea_storage_test__";
      window.localStorage.setItem(key, "1");
      window.localStorage.removeItem(key);
      return true;
    } catch (erro) {
      return false;
    }
  }

  function get(key) {
    if (available) {
      try {
        return window.localStorage.getItem(key);
      } catch (erro) {
        /* Usa o fallback em memória. */
      }
    }
    return memory.has(key) ? memory.get(key) : null;
  }

  function set(key, value) {
    var text = String(value);

    if (available) {
      try {
        window.localStorage.setItem(key, text);
        return true;
      } catch (erro) {
        /* Usa o fallback em memória. */
      }
    }

    memory.set(key, text);
    return false;
  }

  function remove(key) {
    if (available) {
      try {
        window.localStorage.removeItem(key);
      } catch (erro) {
        /* Ignora. */
      }
    }
    memory.delete(key);
  }

  function getJSON(key, fallback) {
    var raw = get(key);
    if (!raw) return fallback;

    try {
      return JSON.parse(raw);
    } catch (erro) {
      return fallback;
    }
  }

  function setJSON(key, value) {
    try {
      return set(key, JSON.stringify(value));
    } catch (erro) {
      return false;
    }
  }

  function clear(prefix) {
    var start = prefix || "";
    var keys = [];

    if (available) {
      try {
        for (var i = 0; i < window.localStorage.length; i += 1) {
          var key = window.localStorage.key(i);
          if (key && key.indexOf(start) === 0) keys.push(key);
        }
      } catch (erro) {
        /* Ignora. */
      }
    }

    memory.forEach(function (value, key) {
      if (key.indexOf(start) === 0) keys.push(key);
    });

    keys.forEach(remove);
  }

  Marea.storage = {
    available: available,
    get: get,
    set: set,
    remove: remove,
    getJSON: getJSON,
    setJSON: setJSON,
    clear: clear
  };
})(window.Marea);
