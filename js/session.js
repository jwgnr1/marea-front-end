(function (Marea) {
  "use strict";

  var storage = Marea.storage;
  var api = Marea.api;
  var SESSION_KEY = "marea.session";

  var current = null;
  var expiraEm = null;

  function sessionError(message, field) {
    var erro = new Error(message);
    erro.field = field || "";
    return erro;
  }

  function sanitize(user) {
    if (!user) return null;

    return {
      id: user.id,
      nome: user.nome,
      email: user.email,
      telefone: user.telefone || "",
      cpf: user.cpf || "",
      tipoPerfil: user.tipoPerfil,
      ativo: user.ativo,
      criadoEm: user.criadoEm,
      atualizadoEm: user.atualizadoEm
    };
  }

  function emit(type) {
    try {
      window.dispatchEvent(new window.CustomEvent("marea:session", {
        detail: { type: type, user: current }
      }));
    } catch (erro) {
      /* Ambientes sem CustomEvent não impedem a sessão de funcionar. */
    }
  }

  function persist() {
    if (!current || !api.getToken()) {
      storage.remove(SESSION_KEY);
      return;
    }

    storage.setJSON(SESSION_KEY, {
      token: api.getToken(),
      expiraEm: expiraEm,
      user: sanitize(current),
      atualizadoEm: new Date().toISOString()
    });
  }

  function clear() {
    current = null;
    expiraEm = null;
    api.setToken("");
    storage.remove(SESSION_KEY);
  }

  function expired(value) {
    if (!value) return false;

    var time = new Date(value).getTime();
    return isFinite(time) && time <= Date.now() + 5000;
  }

  function readStored() {
    var saved = storage.getJSON(SESSION_KEY, null);

    if (!saved || !saved.token || !saved.user) return null;

    if (expired(saved.expiraEm)) {
      storage.remove(SESSION_KEY);
      return null;
    }

    api.setToken(saved.token);
    current = sanitize(saved.user);
    expiraEm = saved.expiraEm || null;

    return current;
  }

  function start(response) {
    if (!response || !response.token) {
      throw sessionError("A API não retornou um token de acesso.", "password");
    }

    api.setToken(response.token);
    current = sanitize(response.usuario);
    expiraEm = response.expiraEm || null;
    persist();
    emit("login");
    return current;
  }

  function login(email, senha) {
    var normalized = String(email || "").trim().toLowerCase();

    if (!normalized) {
      return Promise.reject(sessionError("Informe seu e-mail.", "email"));
    }

    if (!senha) {
      return Promise.reject(sessionError("Informe sua senha.", "password"));
    }

    return api.post("/auth/login", {
      email: normalized,
      senha: senha
    }, { auth: false }).then(start).catch(function (erro) {
      if (erro && erro.status === 401) {
        throw sessionError("E-mail ou senha inválidos.", "password");
      }

      if (erro && erro.status === 429) {
        throw sessionError(
          "Muitas tentativas de login. Aguarde um pouco e tente novamente.",
          "password"
        );
      }

      if (erro && erro.status === 403) {
        throw sessionError("Esta conta está desativada.", "email");
      }

      throw erro;
    });
  }

  function register(payload) {
    var nome = String(payload && payload.nome || "").trim();
    var email = String(payload && payload.email || "").trim().toLowerCase();
    var senha = String(payload && payload.senha || "");

    if (nome.length < 3) {
      return Promise.reject(sessionError("O nome deve ter pelo menos 3 caracteres.", "name"));
    }

    if (!/^\S+@\S+\.\S+$/.test(email)) {
      return Promise.reject(sessionError("Informe um e-mail válido.", "email"));
    }

    if (!/^(?=.*[A-Za-z])(?=.*\d).{8,64}$/.test(senha)) {
      return Promise.reject(sessionError(
        "A senha deve ter entre 8 e 64 caracteres, com ao menos uma letra e um número.",
        "password"
      ));
    }

    return api.post("/usuarios/clientes", {
      nome: nome,
      email: email,
      senha: senha
    }, { auth: false }).then(function () {
      return login(email, senha);
    }).catch(function (erro) {
      if (erro && erro.status === 409 && !erro.field) {
        erro.field = "email";
      }
      throw erro;
    });
  }

  function refresh() {
    if (!api.getToken()) return Promise.resolve(null);

    return api.get("/auth/me").then(function (user) {
      current = sanitize(user);
      persist();
      emit("refresh");
      return current;
    });
  }

  function bootstrap() {
    current = readStored();

    if (!current) return Promise.resolve(null);

    return refresh().catch(function (erro) {
      if (erro && (erro.status === 401 || erro.status === 403)) {
        clear();
        emit("expired");
      }

      return current;
    });
  }

  function logout() {
    clear();
    emit("logout");
  }

  function changePassword(id, senhaAtual, novaSenha, confirmarSenha) {
    var atual = String(senhaAtual || "");
    var nova = String(novaSenha || "");
    var confirmar = String(confirmarSenha || "");

    if (!atual) {
      return Promise.reject(sessionError("A senha atual é obrigatória.", "senhaAtual"));
    }

    if (nova !== confirmar) {
      return Promise.reject(sessionError(
        "A confirmação da nova senha não corresponde.",
        "confirmarSenha"
      ));
    }

    if (!/^(?=.*[A-Za-z])(?=.*\d).{8,64}$/.test(nova)) {
      return Promise.reject(sessionError(
        "A senha deve ter entre 8 e 64 caracteres e conter ao menos uma letra e um número.",
        "novaSenha"
      ));
    }

    var email = current ? current.email : "";

    return api.patch("/usuarios/" + id + "/senha", {
      senhaAtual: atual,
      novaSenha: nova,
      confirmarSenha: confirmar
    }).then(function () {
      // A troca de senha invalida o token atual; autentica de novo.
      return login(email, nova);
    });
  }

  function updateUser(id, changes) {
    var user = current && Number(current.id) === Number(id) ? current : null;
    var nome = changes && changes.nome !== undefined ? changes.nome : user && user.nome;
    var email = changes && changes.email !== undefined ? changes.email : user && user.email;
    var telefone = changes && changes.telefone !== undefined
      ? changes.telefone
      : user && user.telefone;

    return api.put("/usuarios/" + id, {
      nome: nome,
      email: email,
      telefone: telefone || ""
    }).then(function (updated) {
      if (changes && Object.prototype.hasOwnProperty.call(changes, "ativo")) {
        var path = changes.ativo ? "/ativar" : "/desativar";
        return api.patch("/usuarios/" + id + path).then(function () {
          return updated;
        });
      }

      return updated;
    }).then(function (updated) {
      if (current && Number(current.id) === Number(id)) {
        current = sanitize(Object.assign({}, current, updated || {}));
        persist();
        emit("refresh");
      }

      return updated;
    });
  }

  function createAdmin(payload) {
    return api.post("/usuarios/admins", {
      nome: String(payload && payload.nome || "").trim(),
      email: String(payload && payload.email || "").trim().toLowerCase(),
      senha: String(payload && payload.senha || "")
    });
  }

  function isAuthenticated() {
    return Boolean(current && api.getToken());
  }

  function isAdmin() {
    return Boolean(current && current.tipoPerfil === "ADMIN");
  }

  function getUser() {
    return current ? Object.assign({}, current) : null;
  }

  function getUserId() {
    return current ? current.id : null;
  }

  function displayName() {
    if (!current) return "Visitante";
    return String(current.nome || "").split(/\s+/)[0] || "Cliente";
  }

  api.onUnauthorized(function () {
    if (!current) return;
    clear();
    emit("expired");
  });

  current = readStored();

  Marea.session = {
    bootstrap: bootstrap,
    login: login,
    register: register,
    refresh: refresh,
    logout: logout,
    getUser: getUser,
    getUserId: getUserId,
    displayName: displayName,
    isAuthenticated: isAuthenticated,
    isAdmin: isAdmin,
    changePassword: changePassword,
    updateUser: updateUser,
    createAdmin: createAdmin
  };
})(window.Marea);
