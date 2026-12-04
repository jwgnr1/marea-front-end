(function (Marea) {
  "use strict";

  var storage = Marea.storage;
  var USERS_KEY = "marea.users";
  var SESSION_KEY = "marea.session";

  /*
   * Contas estritamente de demonstração, enquanto a integração com a API não
   * é realizada. As senhas não são gravadas em texto puro no localStorage.
   */
  var DEMO_ACCOUNTS = [
    {
      nome: "Administradora Maréa",
      email: "admin@marea.com",
      senha: "Admin@123",
      tipoPerfil: "ADMIN"
    },
    {
      nome: "Cliente Maréa",
      email: "cliente@marea.com",
      senha: "Cliente@123",
      tipoPerfil: "CLIENTE"
    }
  ];

  var current = null;

  function hashPassword(senha) {
    var text = "marea-local::" + String(senha || "");
    var hash = 5381;

    for (var i = 0; i < text.length; i += 1) {
      hash = ((hash << 5) + hash + text.charCodeAt(i)) >>> 0;
    }

    return "local-" + hash.toString(16) + "-" + text.length;
  }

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
      criadoEm: user.criadoEm
    };
  }

  function readUsers() {
    var users = storage.getJSON(USERS_KEY, null);
    if (!Array.isArray(users)) users = [];

    var changed = false;

    DEMO_ACCOUNTS.forEach(function (demo) {
      var email = demo.email.toLowerCase();
      var exists = users.some(function (user) {
        return String(user.email || "").toLowerCase() === email;
      });

      if (!exists) {
        users.push({
          id: nextId(users),
          nome: demo.nome,
          email: email,
          senhaHash: hashPassword(demo.senha),
          tipoPerfil: demo.tipoPerfil,
          ativo: true,
          criadoEm: new Date().toISOString()
        });
        changed = true;
      }
    });

    if (changed) storage.setJSON(USERS_KEY, users);
    return users;
  }

  function nextId(users) {
    return users.reduce(function (max, user) {
      return Math.max(max, Number(user.id) || 0);
    }, 0) + 1;
  }

  function saveUsers(users) {
    storage.setJSON(USERS_KEY, users);
  }

  function readSession() {
    var saved = storage.getJSON(SESSION_KEY, null);
    if (!saved || !saved.user) return null;

    var users = readUsers();
    var user = users.find(function (item) {
      return Number(item.id) === Number(saved.user.id);
    });

    if (!user || !user.ativo) {
      storage.remove(SESSION_KEY);
      return null;
    }

    return sanitize(user);
  }

  function emit(type) {
    try {
      var event = new window.CustomEvent("marea:session", {
        detail: { type: type, user: current }
      });
      window.dispatchEvent(event);
    } catch (erro) {
      /* Ambientes sem CustomEvent não impedem a sessão de funcionar. */
    }
  }

  function persist() {
    if (current) {
      storage.setJSON(SESSION_KEY, {
        user: sanitize(current),
        atualizadoEm: new Date().toISOString()
      });
    } else {
      storage.remove(SESSION_KEY);
    }
  }

  function start(user) {
    current = sanitize(user);
    persist();
    emit("login");
    return current;
  }

  function login(email, senha) {
    return new Promise(function (resolve, reject) {
      var normalized = String(email || "").trim().toLowerCase();

      if (!normalized) {
        reject(sessionError("Informe seu e-mail.", "email"));
        return;
      }
      if (!senha) {
        reject(sessionError("Informe sua senha.", "password"));
        return;
      }

      var users = readUsers();
      var user = users.find(function (item) {
        return String(item.email || "").toLowerCase() === normalized;
      });

      if (!user || user.senhaHash !== hashPassword(senha)) {
        reject(sessionError("E-mail ou senha inválidos.", "password"));
        return;
      }

      if (!user.ativo) {
        reject(sessionError("Esta conta está desativada.", "email"));
        return;
      }

      resolve(start(user));
    });
  }

  function register(payload) {
    return new Promise(function (resolve, reject) {
      var nome = String(payload && payload.nome || "").trim();
      var email = String(payload && payload.email || "").trim().toLowerCase();
      var senha = String(payload && payload.senha || "");

      if (nome.length < 3) {
        reject(sessionError("O nome deve ter pelo menos 3 caracteres.", "name"));
        return;
      }
      if (!/^\S+@\S+\.\S+$/.test(email)) {
        reject(sessionError("Informe um e-mail válido.", "email"));
        return;
      }
      if (senha.length < 8 || !/[A-Za-z]/.test(senha) || !/\d/.test(senha)) {
        reject(sessionError(
          "A senha deve ter no mínimo 8 caracteres, com ao menos uma letra e um número.",
          "password"
        ));
        return;
      }

      var users = readUsers();
      var exists = users.some(function (user) {
        return String(user.email || "").toLowerCase() === email;
      });

      if (exists) {
        reject(sessionError("Este e-mail já está cadastrado.", "email"));
        return;
      }

      var user = {
        id: nextId(users),
        nome: nome,
        email: email,
        senhaHash: hashPassword(senha),
        tipoPerfil: "CLIENTE",
        ativo: true,
        criadoEm: new Date().toISOString()
      };

      users.push(user);
      saveUsers(users);
      resolve(start(user));
    });
  }

  function createAdmin(payload) {
    return new Promise(function (resolve, reject) {
      var nome = String(payload && payload.nome || "").trim();
      var email = String(payload && payload.email || "").trim().toLowerCase();
      var senha = String(payload && payload.senha || "");

      if (nome.length < 3) {
        reject(sessionError("O nome deve ter pelo menos 3 caracteres.", "nome"));
        return;
      }
      if (!/^\S+@\S+\.\S+$/.test(email)) {
        reject(sessionError("Informe um e-mail válido.", "email"));
        return;
      }
      if (senha.length < 8 || senha.length > 64 ||
          !/[A-Za-z]/.test(senha) || !/\d/.test(senha)) {
        reject(sessionError(
          "A senha deve ter entre 8 e 64 caracteres, com ao menos uma letra e um número.",
          "senha"
        ));
        return;
      }

      var users = readUsers();
      var exists = users.some(function (user) {
        return String(user.email || "").toLowerCase() === email;
      });

      if (exists) {
        reject(sessionError("Este e-mail já está cadastrado.", "email"));
        return;
      }

      var user = {
        id: nextId(users),
        nome: nome,
        email: email,
        senhaHash: hashPassword(senha),
        tipoPerfil: "ADMIN",
        ativo: true,
        criadoEm: new Date().toISOString()
      };

      users.push(user);
      saveUsers(users);
      resolve(sanitize(user));
    });
  }

  function changePassword(id, senhaAtual, novaSenha, confirmarSenha) {
    var users = readUsers();
    var index = users.findIndex(function (item) {
      return Number(item.id) === Number(id);
    });

    if (index < 0) {
      throw sessionError("Usuário não encontrado.", "usuario");
    }

    if (!String(senhaAtual || "")) {
      throw sessionError("A senha atual é obrigatória.", "senhaAtual");
    }

    if (String(novaSenha || "") !== String(confirmarSenha || "")) {
      throw sessionError("A confirmação da nova senha não corresponde.", "confirmarSenha");
    }

    if (!/^(?=.*[A-Za-z])(?=.*\d).{8,64}$/.test(String(novaSenha || ""))) {
      throw sessionError(
        "A senha deve ter entre 8 e 64 caracteres e conter ao menos uma letra e um número.",
        "novaSenha"
      );
    }

    if (users[index].senhaHash !== hashPassword(senhaAtual)) {
      throw sessionError("A senha atual está incorreta.", "senhaAtual");
    }

    if (hashPassword(novaSenha) === users[index].senhaHash) {
      throw sessionError("A nova senha não pode ser igual à senha atual.", "novaSenha");
    }

    users[index].senhaHash = hashPassword(novaSenha);
    users[index].atualizadoEm = new Date().toISOString();
    saveUsers(users);

    if (current && Number(current.id) === Number(id)) {
      current = sanitize(users[index]);
      persist();
      emit("refresh");
    }

    return true;
  }

  function logout() {
    current = null;
    persist();
    emit("logout");
  }

  function refresh() {
    current = readSession();
    if (current) emit("refresh");
    return current;
  }

  function isAuthenticated() {
    return Boolean(current);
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

  function listUsers() {
    return readUsers().map(sanitize);
  }

  function findUser(id) {
    var user = readUsers().find(function (item) {
      return Number(item.id) === Number(id);
    });
    return sanitize(user);
  }

  function updateUser(id, changes) {
    var users = readUsers();
    var index = users.findIndex(function (item) {
      return Number(item.id) === Number(id);
    });

    if (index < 0) return null;

    var allowed = ["nome", "email", "telefone", "cpf", "ativo", "tipoPerfil"];
    allowed.forEach(function (key) {
      if (changes && Object.prototype.hasOwnProperty.call(changes, key)) {
        if (key === "tipoPerfil") {
          if (changes[key] === "ADMIN" || changes[key] === "CLIENTE") {
            users[index][key] = changes[key];
          }
          return;
        }

        if (key === "ativo") {
          users[index][key] = Boolean(changes[key]);
          return;
        }

        users[index][key] = changes[key];
      }
    });

    users[index].atualizadoEm = new Date().toISOString();
    saveUsers(users);

    if (current && Number(current.id) === Number(id)) {
      current = sanitize(users[index]);
      persist();
      emit("refresh");
    }

    return sanitize(users[index]);
  }

  current = readSession();

  Marea.session = {
    login: login,
    register: register,
    createAdmin: createAdmin,
    logout: logout,
    refresh: refresh,
    getUser: getUser,
    getUserId: getUserId,
    displayName: displayName,
    isAuthenticated: isAuthenticated,
    isAdmin: isAdmin,
    listUsers: listUsers,
    findUser: findUser,
    updateUser: updateUser,
    changePassword: changePassword,
    demoAccounts: DEMO_ACCOUNTS.map(function (account) {
      return {
        nome: account.nome,
        email: account.email,
        senha: account.senha,
        tipoPerfil: account.tipoPerfil
      };
    })
  };
})(window.Marea);
