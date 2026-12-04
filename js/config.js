(function (Marea) {
  "use strict";

  /*
   * Configuração de ambiente do front.
   *
   * A URL da API e o telefone do WhatsApp ficam em <meta> no index.html para
   * não haver endereço fixo espalhado pelo código. O valor padrão de API é
   * "/api" (mesma origem), útil quando houver proxy reverso.
   */

  function meta(name) {
    var element = document.querySelector('meta[name="' + name + '"]');
    var content = element ? String(element.getAttribute("content") || "").trim() : "";
    return content;
  }

  var apiBase = meta("marea-api-base") || "/api";
  apiBase = apiBase.replace(/\/+$/, "");

  Marea.config = {
    apiBaseUrl: apiBase,
    whatsappPhone: meta("marea-whatsapp").replace(/\D/g, ""),
    requestTimeoutMs: 15000,
    pageSize: 100
  };
})(window.Marea);
