(function (Marea) {
  "use strict";

  const { ui } = Marea;
  const EMAIL_PATTERN = /^\S+@\S+\.\S+$/;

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

  function init() {
    const form = document.querySelector("#auth-form");

    document
      .querySelector("#tab-login")
      .addEventListener("click", () => setMode("login"));
    document
      .querySelector("#tab-register")
      .addEventListener("click", () => setMode("register"));

    form.addEventListener("submit", (event) => {
      event.preventDefault();

      const elements = form.elements;
      let valid = true;

      if (mode === "register") {
        const hasName = elements.name.value.trim().length > 0;
        if (!setError(elements.name, hasName ? "" : "Digite seu nome.")) {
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

      const validPassword = elements.password.value.length >= 6;
      if (
        !setError(
          elements.password,
          validPassword ? "" : "A senha precisa ter 6 caracteres ou mais."
        )
      ) {
        valid = false;
      }

      if (valid) {
        ui.showToast(
          mode === "login" ? "Bem-vindo de volta!" : "Conta criada!"
        );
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
