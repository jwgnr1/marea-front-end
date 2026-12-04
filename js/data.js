(function (global) {
  "use strict";

  /*
   * Constantes locais do front.
   *
   * O catálogo, os cupons e os demais dados agora vêm da API. A regra de frete
   * continua no front e é enviada no corpo do pedido; o valor é o mesmo usado
   * no resumo do carrinho e no checkout.
   */
  const SHIPPING = Object.freeze({
    freeFrom: 199,
    fee: 15
  });

  global.Marea = global.Marea || {};
  global.Marea.SHIPPING = SHIPPING;
})(window);
