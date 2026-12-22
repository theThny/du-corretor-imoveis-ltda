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
- `admin.html` — painel interno de imóveis (não aparece no menu do site)

## Como editar os imóveis (painel administrativo)

Abra **`admin.html`** no site publicado
(https://thethny.github.io/du-corretor-imoveis-ltda/admin.html) e entre com
um **token fine-grained do GitHub**. No painel dá para adicionar, editar,
duplicar e excluir imóveis por formulário: título, categoria, situação
(publicado / rascunho / vendido), destaque na página inicial, preço, bairro,
cidade, resumo, descrição, características e **até 10 fotos** (a primeira é
a capa). As fotos são reduzidas no navegador (máx. ~1600px) e salvas em
`assets/fotos/<id-do-imovel>/`. Ao tocar em **Publicar no site**, tudo vai
num único commit para a branch `main` e o GitHub Pages atualiza em alguns
minutos. Rascunhos não aparecem no site; vendidos aparecem com selo.

### Como criar o token (uma vez por pessoa)

1. Entre na sua conta do GitHub e abra
   https://github.com/settings/personal-access-tokens/new
2. **Token name:** `Painel Du Corretor` · **Expiration:** escolha um prazo
   (ex.: 90 dias; vencido, é só criar outro).
3. **Repository access:** marque **Only select repositories** e escolha
   `theThny/du-corretor-imoveis-ltda`.
4. **Permissions → Repository permissions → Contents:** mude para
   **Read and write**. Nenhuma outra permissão é necessária.
5. **Generate token**, copie o código e cole na tela de entrada do painel.

Regras de segurança:

- **Cada pessoa usa o seu próprio token** — nunca compartilhe.
- O token fica só em `sessionStorage` (some ao sair ou fechar a aba),
  nunca no código do site.
- Para outra pessoa (ex.: o Du) cadastrar sozinha, ela precisa de conta no
  GitHub, ser convidada como colaboradora com escrita neste repositório
  (Settings → Collaborators) e criar o token dela.

O catálogo em si fica em **`assets/imoveis.json`** — é esse arquivo que o
site lê e que o painel edita. Editar o JSON na mão também funciona, mas o
painel é o caminho recomendado.

> **Fotos:** as fotos atuais dos imóveis de exemplo são de estoque
> (Unsplash). Troque pelas fotos reais pelo painel antes de divulgar.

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
