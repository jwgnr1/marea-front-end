# Maréa – Front-end

Front-end da Maréa feito com **HTML, CSS e JavaScript puros**: sem framework, sem
bundler e sem etapa de build. O projeto consome a API Spring Boot (`../marea-api`)
e cobre vitrine, carrinho, checkout, conta do cliente e painel administrativo.

## Requisitos

- API no ar (por padrão em `http://localhost:8080`).
- Um servidor HTTP local: Python 3 ou Node.js (`npx serve`).
- Navegador moderno com suporte a `fetch`, `Promise` e `AbortController`.
- **Não abra o `index.html` via `file://`**: as chamadas à API dependem de HTTP e
  das regras de CORS.

## Como executar

Na pasta do front:

```bash
python3 -m http.server 5173
```

Depois acesse **http://localhost:5173**.

A porta `5173` já está liberada no CORS padrão da API, assim como `3000`. Se usar
outra porta, inclua a origem no `.env` da API e reinicie-a:

```dotenv
CORS_ALLOWED_ORIGINS=http://localhost:8000
```

Alternativas para servir os arquivos:

```bash
npx serve .
# ou
python3 -m http.server 3000
```

> A porta `8080` é da API: não sirva o front nela.

## Configuração

Os valores de ambiente ficam em `<meta>` no topo do `index.html`:

```html
<meta name="marea-api-base" content="http://localhost:8080/api">
<meta name="marea-whatsapp" content="558398374598">
```

- `marea-api-base`: URL base da API, sem barra final. O padrão do código é `/api`
  (mesma origem), útil atrás de um proxy reverso.
- `marea-whatsapp`: telefone que recebe a confirmação do pedido, apenas dígitos.

O `js/config.js` lê essas tags e expõe os valores em `Marea.config`. Não há
credenciais, token ou URL de banco no front. As credenciais administrativas ficam
somente no `.env` da API (`ADMIN_EMAIL` e `ADMIN_PASSWORD`).

## Rotas

A navegação usa hash, então não é necessário configurar rewrite no servidor:

| Rota | Tela | Acesso |
|---|---|---|
| `#catalogo` | Vitrine e busca | Público |
| `#produto/{slug}` | Detalhe do produto | Público |
| `#carrinho` | Carrinho e cupom | Público |
| `#checkout` | Endereço e criação do pedido | Login exigido ao finalizar |
| `#login` | Login e cadastro | Público |
| `#conta` | Perfil, endereços e pedidos | Autenticado |
| `#admin` | Painel administrativo | `ADMIN` |

O `js/router.js` aplica os guards; sem sessão válida, `#conta` redireciona para
o login e `#admin` mostra a tela de acesso negado para quem não é `ADMIN`. O
`#checkout` pode ser aberto por visitante, mas exige login ao finalizar o pedido.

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
│   ├── produto.jpg         # Fallback de imagem de produto
│   └── produtos/           # Opcional: imagens locais de produto
└── README.md
```

Os scripts são carregados na ordem definida no fim do `index.html` e compartilham
o namespace global `window.Marea`; alterar essa ordem pode quebrar a
inicialização. O arquivo `js/image-store.js` é legado, não é carregado e pode ser
ignorado.

## Funcionalidades

- Catálogo com dados reais da API, busca, filtros, favoritos e ordenação.
- Página de produto por slug (`#produto/{slug}`), com fallback por id.
- Carrinho persistido no navegador, com reconciliação de preço e estoque.
- Frete calculado no front (grátis a partir de R$ 199; caso contrário R$ 15) e
  enviado na criação do pedido.
- Cupom validado de forma otimista no front e confirmado pela API no checkout.
- Checkout com endereço salvo ou novo, pedido mínimo de 6 peças ou R$ 300 e
  confirmação de pagamento por WhatsApp.
- Conta do cliente: perfil, troca de senha, endereços e histórico de pedidos.
- Painel administrativo: visão geral, produtos, categorias, pedidos, usuários,
  cupons e relatórios de vendas, clientes e lucros.

## Imagens dos produtos

A API não tem upload de arquivos. O produto guarda apenas uma URL no campo
`imagemUrl` (até 500 caracteres), usada diretamente pelo catálogo, pela página do
produto e pelo carrinho. Quando a URL está vazia ou quebra, o front usa
`img/produto.jpg` como fallback.

### Arquivos locais (desenvolvimento)

1. Coloque a imagem em `img/produtos/`, por exemplo
   `img/produtos/blusa-lara-01.webp`.
2. No painel **Admin → Produtos**, edite o produto e informe o caminho relativo:
   ```text
   img/produtos/blusa-lara-01.webp
   ```
3. Confirme que a imagem abre direto em
   `http://localhost:5173/img/produtos/blusa-lara-01.webp`.

Use caminho relativo sem barra inicial (`img/...`, não `/img/...`): assim ele
continua funcionando se o front for publicado em um subdiretório. Evite espaços,
acentos e maiúsculas no nome do arquivo.

### Imagem hospedada

Para produção, informe uma URL pública HTTPS, por exemplo de Supabase Storage,
Cloudflare R2 ou Cloudinary. A URL precisa ser acessível sem autenticação, porque
o navegador a carrega diretamente em uma tag `<img>`.

Recomendações: proporção retrato (~1000×1500 px), WebP/JPG e 100–300 KB por
imagem.

> Na edição via API, enviar `imagemUrl` vazia ou omitida grava `null` e remove a
> imagem do produto. Pelo painel o campo já vem preenchido com a URL atual.

## Integração com a API

- Toda requisição passa por `js/api.js`, que centraliza URL base, timeout,
  `Authorization: Bearer`, envelope de erro e paginação.
- O token JWT fica no `localStorage` e expira em 30 minutos. Ao receber `401`, a
  sessão é encerrada e o usuário volta ao login.
- A API é a autoridade final de preço, estoque, cupom e total do pedido; o front
  reconcilia o carrinho quando o catálogo carrega.
- A criação do pedido usa `Idempotency-Key` e reenvia automaticamente uma vez em
  `409`.
- Um produto publicado pode ser despublicado pelo painel: ele sai da vitrine sem ser desativado e pode ser publicado novamente depois.
- O `precoCusto` é usado nos relatórios e não volta na edição do produto; deixar o
  campo vazio preserva o custo atual.
- O pagamento não é processado pelo sistema: o pedido é registrado e a
  confirmação é combinada pelo WhatsApp.

## Problemas comuns

| Sintoma | Causa provável | Solução |
|---|---|---|
| “Falha de conexão com a API” | API parada ou URL errada | Suba a API e confira `marea-api-base` |
| Erro de CORS no console | Origem do front fora da lista | Inclua a origem em `CORS_ALLOWED_ORIGINS` e reinicie a API |
| Imagem quebrada | Caminho/URL errada ou arquivo ausente | Abra a URL da imagem direto no navegador |
| Sessão encerrada sozinha | Token expirado (30 min) | Faça login novamente |
| Alteração de JS não aparece | Cache do navegador | Recarregue com `Ctrl+Shift+R` |
| Página em branco com `file://` | `fetch` bloqueado fora de HTTP | Sirva por `python3 -m http.server` |

## Observações de escopo

- Galeria de múltiplas imagens por cor, upload pelo painel e cancelamento de
  pedido pelo cliente ficaram para etapas futuras.
- As imagens do seed da API apontam para `example.com`; o fallback local cobre a
  vitrine até que URLs reais sejam cadastradas.
