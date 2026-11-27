(function (global) {
  "use strict";

  /**
   * Dados da loja.
   * O catálogo usa o mesmo produto como demonstração, mas a estrutura já
   * permite trocar por uma lista de produtos diferentes.
   */
  const PRODUCT = Object.freeze({
    id: "blusa-lara",
    name: "Blusa Lara",
    category: "Infantil",
    price: 28,
    installments: 2,
    image: "img/produto.jpg",
    sizes: Object.freeze(["P", "M", "G", "GG"]),
    defaultSize: "M",
    description: "Blusa de alça com tecido leve. Troca grátis em até 30 dias."
  });

  const CATALOG = Object.freeze(
    Array.from({ length: 12 }, (_, index) => ({
      ...PRODUCT,
      key: `${PRODUCT.id}-${index}`
    }))
  );

  const SHIPPING = Object.freeze({
    freeFrom: 199,
    fee: 15
  });

  const COUPONS = Object.freeze({
    MAREA10: 0.1
  });

  global.Marea = global.Marea || {};
  Object.assign(global.Marea, { PRODUCT, CATALOG, SHIPPING, COUPONS });
})(window);
