# Maréa – Front-end

Feito com **HTML, CSS e JavaScript puros**, sem dependências de build. O front
consome a API Spring Boot do projeto e cobre vitrine, conta do cliente e painel
administrativo.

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
│   ├── config.js           # Lê a URL da API e o WhatsApp das meta tags
│   ├── storage.js          # Acesso ao armazenamento local
│   ├── theme.js            # Tema claro/escuro
│   ├── api.js              # fetch, erros da API, paginação e idempotência
│   ├── catalog-data.js     # Cache do catálogo público
│   ├── session.js          # Login, cadastro, sessão e perfil
│   ├── admin-data.js       # Adaptador/cache dos dados da API
│   ├── data.js             # Constantes locais (regra de frete)
│   ├── store.js            # Carrinho, favoritos, frete e cupom
│   ├── ui.js               # Renderização e toast
│   ├── search.js           # Animação de digitação da busca
│   ├── catalog.js          # Catálogo, filtros e página de produto
│   ├── cart.js             # Eventos do carrinho e cupom
│   ├── checkout.js         # Endereço, pedido e confirmação no WhatsApp
│   ├── account.js          # Dados, endereços e pedidos do cliente
│   ├── admin.js            # Painel administrativo
│   ├── auth.js             # Login/cadastro
│   ├── router.js           # Navegação por hash e proteção de rotas
│   └── main.js             # Inicialização e assinatura do estado
├── img/
│   ├── logo.png
│   └── produto.jpg
└── README.md
```

## Como executar

O front precisa ser servido por HTTP (não abra `index.html` via `file://`,
porque as chamadas à API usam CORS). Na pasta do front:

```bash
python -m http.server 8000
# ou
npx serve .
```

Depois acesse `http://localhost:8000`.

### Configuração da API

Os valores de ambiente ficam em `<meta>` no topo do `index.html`:

```html
<meta name="marea-api-base" content="http://localhost:8080/api">
<meta name="marea-whatsapp" content="558398374598">
```

- `marea-api-base`: URL base da API (sem barra final).
- `marea-whatsapp`: telefone que recebe a confirmação do pedido, só dígitos.

A origem do front precisa estar liberada na API. No `.env` da API, inclua a
origem usada no navegador:

```dotenv
CORS_ALLOWED_ORIGINS=http://localhost:8000
```

Mantenha `DB_*`, `JWT_SECRET` e as demais variáveis no `.env` da API. Não há
credenciais nem URL de banco no front.

## Funcionalidades

- Catálogo com dados reais da API, busca, filtros, favoritos e ordenação.
- Página de produto por slug (`#produto/{slug}`), com fallback por id.
- Carrinho persistido no navegador, com reconciliação de preço/estoque.
- Frete calculado no front (grátis a partir de R$ 199; caso contrário R$ 15) e
  enviado na criação do pedido.
- Cupom validado de forma otimista no front e confirmado pela API no checkout.
- Checkout com endereço salvo ou novo, pedido mínimo de 6 peças ou R$ 300 e
  confirmação de pagamento por WhatsApp.
- Conta do cliente: perfil, troca de senha, endereços e histórico de pedidos.
- Painel administrativo: visão geral, produtos, categorias, pedidos, usuários,
  cupons e relatórios de vendas, clientes e lucros.

## Observações de integração

- O pagamento não é processado pelo sistema; o fluxo combina o pagamento pelo
  WhatsApp após o pedido ser registrado.
- A imagem do produto é informada por URL (`imagemUrl`). A galeria por cor foi
  deixada para uma etapa futura.
- A API não permite despublicar um produto: para retirá-lo da loja, desative-o.
- O custo (`precoCusto`) é usado nos relatórios e não é devolvido na edição do
  produto. Deixar o campo vazio mantém o custo já cadastrado.
- O token JWT é mantido no armazenamento local do navegador e expira em 30
  minutos; ao expirar, a sessão é encerrada e o usuário volta ao login.
