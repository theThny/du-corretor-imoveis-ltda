# Site — Du Corretor Imóveis Ltda

Site institucional e catálogo de imóveis da **Du Corretor Imóveis Ltda**
(Malacacheta/MG e região — CRECI/MG 6799 J).

HTML, CSS e JavaScript puros, sem etapa de build. Funciona em qualquer
hospedagem estática, incluindo o GitHub Pages.

## Páginas

- `index.html` — página inicial (destaques, bairros, sobre, contato)
- `imoveis.html` — catálogo com filtros (Casas / Lotes / Chácaras / Comercial)
- `imovel.html?id=...` — página de detalhe de cada imóvel
- `sobre.html` — sobre a imobiliária + formulário de avaliação (abre o WhatsApp)
- `contato.html` — contato e bairros de atuação

## Como editar os imóveis

Todos os imóveis ficam em **`assets/imoveis.js`**, numa lista fácil de editar:
título, bairro, preço, descrição, características e fotos. Para adicionar um
imóvel, copie um bloco existente, troque os dados e dê um `id` novo
(ex.: `casa-centro-2`). O link dele será `imovel.html?id=casa-centro-2`.

> **Fotos:** as fotos atuais são de estoque (Unsplash), só como exemplo.
> Troque pelos links ou arquivos das fotos reais de cada imóvel antes de
> divulgar o site. Para usar fotos próprias, coloque os arquivos em
> `assets/fotos/` e aponte o campo `fotos` para eles
> (ex.: `"assets/fotos/predio-progresso-1.jpg"`).

## Como publicar no GitHub Pages

1. Crie um repositório no GitHub (ex.: `du-corretor-imoveis`).
2. Envie **o conteúdo desta pasta** (`site/`) para a raiz do repositório
   — o `index.html` precisa ficar na raiz.
3. No repositório, vá em **Settings → Pages**.
4. Em **Build and deployment → Source**, escolha **Deploy from a branch**.
5. Selecione a branch `main` e a pasta `/ (root)` e clique em **Save**.
6. Aguarde alguns minutos: o site fica em
   `https://SEU-USUARIO.github.io/du-corretor-imoveis/`.

Para usar um domínio próprio depois (ex.: `ducorretorimoveis.com.br`),
configure em **Settings → Pages → Custom domain** e aponte o DNS do domínio
para o GitHub Pages.

## Contatos configurados

- WhatsApp: (33) 99192-7644
- Telefone: (33) 99999-4632
- Instagram: @ducorretor_imoveis_ltda
- CRECI/MG 6799 J · CRECI 36917F · Avaliador CNAI 36932
