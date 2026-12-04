(function (Marea) {
  "use strict";

  const EMAIL_PATTERN = /^\S+@\S+\.\S+$/;
  const PASSWORD_PATTERN = /^(?=.*[A-Za-z])(?=.*\d).{8,64}$/;

  let mode = "login";

  function setError(input, message) {
    const field = input.closest(".field");
    const error = field && field.querySelector(`[data-error-for="${input.name}"]`);

    if (error) error.textContent = message;
    input.setAttribute("aria-invalid", message ? "true" : "false");

    return !message;
  }

  function clearErrors(form) {
    form.querySelectorAll("[data-error-for]").forEach((element) => {
      element.textContent = "";
    });

    form.querySelectorAll("[aria-invalid]").forEach((input) => {
      input.setAttribute("aria-invalid", "false");
    });
  }

  function setMode(nextMode) {
    mode = nextMode;
    const isRegister = mode === "register";
    const form = document.querySelector("#auth-form");

    document
      .querySelector("#tab-login")
      .setAttribute("aria-selected", String(!isRegister));
    document
      .querySelector("#tab-register")
      .setAttribute("aria-selected", String(isRegister));

    form.setAttribute(
      "aria-labelledby",
      isRegister ? "tab-register" : "tab-login"
    );

    document.querySelector("#name-field").hidden = !isRegister;
    document.querySelector("#forgot-password").hidden = isRegister;
    document.querySelector("#auth-submit").textContent = isRegister
      ? "Criar conta"
      : "Entrar";

    form.elements.password.setAttribute(
      "autocomplete",
      isRegister ? "new-password" : "current-password"
    );

    clearErrors(form);
  }

  function validate(form) {
    const elements = form.elements;
    let valid = true;

    if (mode === "register") {
      const name = elements.name.value.trim();
      if (!setError(elements.name, name ? "" : "Digite seu nome.")) {
        valid = false;
      }
    }

    const validEmail = EMAIL_PATTERN.test(elements.email.value);
    if (
      !setError(
        elements.email,
        validEmail ? "" : "Digite um e-mail válido."
      )
    ) {
      valid = false;
    }

    const password = elements.password.value;
    /*
     * No login mantém-se a regra original da tela (6 caracteres). No cadastro
     * aplica-se a regra da API: 8 caracteres, com ao menos uma letra e um número.
     */
    const validPassword = mode === "register"
      ? PASSWORD_PATTERN.test(password)
      : password.length >= 6;
    if (
      !setError(
        elements.password,
        validPassword
          ? ""
          : (mode === "register"
              ? "Use ao menos 8 caracteres, com letra e número."
              : "A senha precisa ter 6 caracteres ou mais.")
      )
    ) {
      valid = false;
    }

    return valid;
  }

  function applySessionError(form, erro) {
    const message = erro && erro.message ? erro.message : "Não foi possível concluir.";
    const field = erro && erro.field;
    const input = field && form.elements[field];

    if (input) {
      setError(input, message);
    } else {
      setError(form.elements.password, message);
    }

    if (Marea.ui && Marea.ui.showToast) {
      Marea.ui.showToast(message);
    }
  }

  function goAfterLogin() {
    const intended = Marea.router && Marea.router.consumeIntended
      ? Marea.router.consumeIntended()
      : null;

    Marea.router.navigate(intended || "conta");
  }

  function init() {
    const form = document.querySelector("#auth-form");
    if (!form) return;

    document
      .querySelector("#tab-login")
      .addEventListener("click", () => setMode("login"));
    document
      .querySelector("#tab-register")
      .addEventListener("click", () => setMode("register"));

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      clearErrors(form);

      if (!validate(form)) return;

      const elements = form.elements;
      const submit = document.querySelector("#auth-submit");
      const originalLabel = submit.textContent;

      submit.disabled = true;
      submit.textContent = mode === "login" ? "Entrando…" : "Criando conta…";

      try {
        if (mode === "login") {
          await Marea.session.login(
            elements.email.value,
            elements.password.value
          );
          Marea.ui.showToast("Bem-vindo de volta!");
        } else {
          await Marea.session.register({
            nome: elements.name.value,
            email: elements.email.value,
            senha: elements.password.value
          });
          Marea.ui.showToast("Conta criada com sucesso!");
        }

        form.reset();
        goAfterLogin();
      } catch (erro) {
        applySessionError(form, erro);
      } finally {
        submit.disabled = false;
        submit.textContent = originalLabel;
      }
    });

    form.addEventListener("input", (event) => {
      if (
        event.target.matches("input") &&
        event.target.getAttribute("aria-invalid") === "true"
      ) {
        setError(event.target, "");
      }
    });
  }

  Marea.auth = { init };
})(window.Marea);
