(function (global) {
  "use strict";

  /**
   * Dados da loja.
   * O catálogo visual atual continua usando PRODUCT/CATALOG. As coleções
   * CATEGORIES e PRODUCTS abaixo seguem os formatos da API e serão usadas
   * pelas próximas etapas, sem integração HTTP nesta fase.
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

  const CATEGORIES = Object.freeze([
    {
      id: 1,
      nome: "Infantil",
      slug: "infantil",
      descricao: "Peças leves e confortáveis para os pequenos.",
      ativo: true
    },
    {
      id: 2,
      nome: "Feminino",
      slug: "feminino",
      descricao: "Looks femininos para todos os dias.",
      ativo: true
    },
    {
      id: 3,
      nome: "Masculino",
      slug: "masculino",
      descricao: "Básicos e peças casuais masculinas.",
      ativo: true
    },
    {
      id: 4,
      nome: "Acessórios",
      slug: "acessorios",
      descricao: "Detalhes que completam qualquer produção.",
      ativo: true
    }
  ]);

  const PRODUCTS = Object.freeze([
    {
      id: 1,
      categoriaId: 1,
      categoriaNome: "Infantil",
      nome: "Blusa Lara",
      slug: "blusa-lara",
      descricao: "Blusa de alça com tecido leve. Troca grátis em até 30 dias.",
      preco: 28,
      precoCusto: 12,
      estoque: 18,
      imagemUrl: "img/produto.jpg",
      guiaMedidas: "P: 4 a 5 anos\nM: 6 a 7 anos\nG: 8 a 9 anos\nGG: 10 a 11 anos",
      ativo: true,
      publicado: true,
      variacoes: [
        { id: 1, cor: "Sálvia", tamanho: "P", sku: "BLUSA-LARA-P", estoque: 4, ativo: true },
        { id: 2, cor: "Sálvia", tamanho: "M", sku: "BLUSA-LARA-M", estoque: 6, ativo: true },
        { id: 3, cor: "Sálvia", tamanho: "G", sku: "BLUSA-LARA-G", estoque: 5, ativo: true },
        { id: 4, cor: "Sálvia", tamanho: "GG", sku: "BLUSA-LARA-GG", estoque: 3, ativo: true }
      ]
    },
    {
      id: 2,
      categoriaId: 2,
      categoriaNome: "Feminino",
      nome: "Vestido Sol",
      slug: "vestido-sol",
      descricao: "Vestido midi fluido, com alças reguláveis e caimento leve.",
      preco: 189.9,
      precoCusto: 95,
      estoque: 12,
      imagemUrl: "img/produto.jpg",
      guiaMedidas: "P: busto 86 cm\nM: busto 90 cm\nG: busto 94 cm",
      ativo: true,
      publicado: true,
      variacoes: [
        { id: 5, cor: "Areia", tamanho: "P", sku: "VESTIDO-SOL-P", estoque: 4, ativo: true },
        { id: 6, cor: "Areia", tamanho: "M", sku: "VESTIDO-SOL-M", estoque: 5, ativo: true },
        { id: 7, cor: "Areia", tamanho: "G", sku: "VESTIDO-SOL-G", estoque: 3, ativo: true }
      ]
    },
    {
      id: 3,
      categoriaId: 3,
      categoriaNome: "Masculino",
      nome: "Camiseta Maré",
      slug: "camiseta-mare",
      descricao: "Camiseta de algodão orgânico com estampa discreta no peito.",
      preco: 79.9,
      precoCusto: 38,
      estoque: 22,
      imagemUrl: "img/produto.jpg",
      guiaMedidas: "P: tórax 94 cm\nM: tórax 100 cm\nG: tórax 106 cm\nGG: tórax 112 cm",
      ativo: true,
      publicado: true,
      variacoes: [
        { id: 8, cor: "Off-white", tamanho: "P", sku: "CAMISETA-MARE-P", estoque: 6, ativo: true },
        { id: 9, cor: "Off-white", tamanho: "M", sku: "CAMISETA-MARE-M", estoque: 7, ativo: true },
        { id: 10, cor: "Off-white", tamanho: "G", sku: "CAMISETA-MARE-G", estoque: 6, ativo: true },
        { id: 11, cor: "Off-white", tamanho: "GG", sku: "CAMISETA-MARE-GG", estoque: 3, ativo: true }
      ]
    },
    {
      id: 4,
      categoriaId: 2,
      categoriaNome: "Feminino",
      nome: "Conjunto Brisa",
      slug: "conjunto-brisa",
      descricao: "Conjunto de top e short em linho, pensado para dias quentes.",
      preco: 229.9,
      precoCusto: 110,
      estoque: 8,
      imagemUrl: "img/produto.jpg",
      guiaMedidas: "P: cintura 66 cm\nM: cintura 70 cm\nG: cintura 74 cm",
      ativo: true,
      publicado: true,
      variacoes: [
        { id: 12, cor: "Verde", tamanho: "P", sku: "CONJUNTO-BRISA-P", estoque: 3, ativo: true },
        { id: 13, cor: "Verde", tamanho: "M", sku: "CONJUNTO-BRISA-M", estoque: 3, ativo: true },
        { id: 14, cor: "Verde", tamanho: "G", sku: "CONJUNTO-BRISA-G", estoque: 2, ativo: true }
      ]
    },
    {
      id: 5,
      categoriaId: 1,
      categoriaNome: "Infantil",
      nome: "Short Ondas",
      slug: "short-ondas",
      descricao: "Short de sarja macia com elástico interno e bolsos laterais.",
      preco: 59.9,
      precoCusto: 28,
      estoque: 15,
      imagemUrl: "img/produto.jpg",
      guiaMedidas: "P: 4 a 5 anos\nM: 6 a 7 anos\nG: 8 a 9 anos",
      ativo: true,
      publicado: true,
      variacoes: [
        { id: 15, cor: "Azul", tamanho: "P", sku: "SHORT-ONDAS-P", estoque: 5, ativo: true },
        { id: 16, cor: "Azul", tamanho: "M", sku: "SHORT-ONDAS-M", estoque: 6, ativo: true },
        { id: 17, cor: "Azul", tamanho: "G", sku: "SHORT-ONDAS-G", estoque: 4, ativo: true }
      ]
    },
    {
      id: 6,
      categoriaId: 4,
      categoriaNome: "Acessórios",
      nome: "Bolsa Coral",
      slug: "bolsa-coral",
      descricao: "Bolsa transversal pequena, com alça ajustável e fecho magnético.",
      preco: 149.9,
      precoCusto: 70,
      estoque: 6,
      imagemUrl: "img/produto.jpg",
      guiaMedidas: "20 cm de largura x 15 cm de altura x 7 cm de profundidade",
      ativo: true,
      publicado: true,
      variacoes: [
        { id: 18, cor: "Coral", tamanho: "Único", sku: "BOLSA-CORAL-U", estoque: 6, ativo: true }
      ]
    },
    {
      id: 7,
      categoriaId: 3,
      categoriaNome: "Masculino",
      nome: "Moletom Vento",
      slug: "moletom-vento",
      descricao: "Moletom leve com capuz e bolso canguru, ideal para noites frescas.",
      preco: 259.9,
      precoCusto: 130,
      estoque: 10,
      imagemUrl: "img/produto.jpg",
      guiaMedidas: "P: tórax 100 cm\nM: tórax 106 cm\nG: tórax 112 cm",
      ativo: true,
      publicado: true,
      variacoes: [
        { id: 19, cor: "Grafite", tamanho: "P", sku: "MOLETOM-VENTO-P", estoque: 4, ativo: true },
        { id: 20, cor: "Grafite", tamanho: "M", sku: "MOLETOM-VENTO-M", estoque: 4, ativo: true },
        { id: 21, cor: "Grafite", tamanho: "G", sku: "MOLETOM-VENTO-G", estoque: 2, ativo: true }
      ]
    },
    {
      id: 8,
      categoriaId: 2,
      categoriaNome: "Feminino",
      nome: "Saia Areia",
      slug: "saia-areia",
      descricao: "Saia midi plissada com cós elástico e movimento fluido.",
      preco: 139.9,
      precoCusto: 65,
      estoque: 9,
      imagemUrl: "img/produto.jpg",
      guiaMedidas: "P: cintura 66 cm\nM: cintura 70 cm\nG: cintura 74 cm",
      ativo: true,
      publicado: true,
      variacoes: [
        { id: 22, cor: "Areia", tamanho: "P", sku: "SAIA-AREIA-P", estoque: 3, ativo: true },
        { id: 23, cor: "Areia", tamanho: "M", sku: "SAIA-AREIA-M", estoque: 3, ativo: true },
        { id: 24, cor: "Areia", tamanho: "G", sku: "SAIA-AREIA-G", estoque: 3, ativo: true }
      ]
    }
  ]);

  global.Marea = global.Marea || {};
  Object.assign(global.Marea, {
    PRODUCT,
    CATALOG,
    SHIPPING,
    COUPONS,
    CATEGORIES,
    PRODUCTS
  });
})(window);
