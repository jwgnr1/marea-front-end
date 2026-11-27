# Maréa – Front-end

Feito com **HTML, CSS e JavaScript puros**, sem
dependências de build. O projeto inclui catálogo, página de produto, carrinho,
cupom, checkout com validação e tela de login/cadastro.

## Estrutura

```text
marea-front-end/
├── index.html              # Estrutura semântica de todas as telas
├── css/
│   ├── base.css            # Tokens, reset, tipografia e acessibilidade
│   ├── layout.css          # Cabeçalho, navegação e estrutura da página
│   ├── components.css      # Componentes reutilizáveis
│   ├── pages.css           # Estilos específicos de cada tela
│   └── responsive.css      # Media queries e prefers-reduced-motion
├── js/
│   ├── data.js             # Produto, catálogo, frete e cupons
│   ├── store.js            # Estado e regras do carrinho/favoritos
│   ├── ui.js               # Renderização e toast
│   ├── search.js           # Animação de digitação da busca
│   ├── catalog.js          # Eventos do catálogo e da página de produto
│   ├── cart.js             # Eventos do carrinho e cupom
│   ├── checkout.js         # Validação e confirmação do pedido
│   ├── auth.js             # Login/cadastro
│   ├── router.js           # Navegação por hash
│   └── main.js             # Inicialização e assinatura do estado
├── img/
│   ├── logo.png
│   └── produto.jpg
└── README.md
```

## Como executar

Abra o arquivo `index.html` diretamente no navegador ou sirva a pasta com um
servidor local:

```bash
npx serve .
# ou
python -m http.server 8000
```

Depois acesse `http://localhost:8000`.

## Organização do código

- **HTML**: marcação semântica, sem estilos inline, com labels, `aria-*` e um
  sprite SVG para os ícones.
- **CSS**: dividido por responsabilidade, com variáveis para cores, sombras e
  raios, além de nomenclatura baseada em componentes.
- **JavaScript**: scripts em IIFE que compartilham o namespace `window.Marea`,
  separando dados, estado, renderização, eventos e rotas. Não é necessário
  bundler e o projeto continua funcionando via `file://`.

## Funcionalidades

- Catálogo de produtos com favoritos e adição rápida ao carrinho.
- Página de produto com seleção de tamanho.
- Carrinho com quantidade, remoção, frete e cupom `MAREA10` (10% de desconto).
- Checkout com validação de campos e confirmação do pedido.
- Login e cadastro com validação de e-mail e senha.
