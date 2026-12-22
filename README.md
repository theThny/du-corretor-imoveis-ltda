# Site — Du Corretor Imóveis Ltda

Site institucional e catálogo de imóveis da **Du Corretor Imóveis Ltda**
(Malacacheta/MG e região — CRECI/MG 6799 J).

HTML, CSS e JavaScript puros, sem etapa de build, hospedado no GitHub
Pages. Os imóveis e as fotos ficam no **Supabase** (plano gratuito) e
são editados pelo painel em **`/admin`**, com login de e-mail e senha.
Se o Supabase não estiver configurado ou estiver fora do ar, o site usa
o catálogo de reserva `assets/imoveis.json` e continua no ar.

## Páginas

- `index.html` — página inicial (destaques, bairros, sobre, contato)
- `imoveis.html` — catálogo com filtros (Casas / Lotes / Chácaras / Comercial)
- `imovel.html?id=...` — página de detalhe de cada imóvel
- `sobre.html` — sobre a imobiliária + formulário de avaliação (abre o WhatsApp)
- `contato.html` — contato e bairros de atuação
- `admin/index.html` — painel interno de imóveis (endereço `/admin`,
  link discreto “Área restrita” no rodapé; `admin.html` só redireciona)

## Como editar os imóveis (painel administrativo)

Abra **`/admin`** no site publicado
(https://thethny.github.io/du-corretor-imoveis-ltda/admin/) e entre com
**e-mail e senha**. No painel dá para adicionar, editar, duplicar e
excluir imóveis por formulário: título, categoria, situação
(publicado / rascunho / vendido), destaque na página inicial, preço,
bairro, cidade, resumo, descrição, características e **até 10 fotos**
(a primeira é a capa). As fotos são reduzidas no navegador
(máx. ~1600px, JPEG) e enviadas para o bucket `fotos-imoveis` do
Supabase Storage. **Salvar grava na hora**: publicado e vendido
aparecem no site imediatamente; rascunho fica escondido. Quem esquece
a senha usa “Esqueci minha senha” na tela de entrada e recebe o link
de recuperação por e-mail. O campo cidade sugere as cidades já
cadastradas, mas aceita cidade nova digitada.

No site público, o catálogo tem filtro por cidade (gerado das
cidades com imóveis publicados/vendidos, com contagem) combinável
com o filtro de tipo, e a página inicial traz o bloco “Imóveis por
cidade” levando ao catálogo já filtrado
(`imoveis.html?cidade=Água Boa/MG`).

Para conhecer o painel sem login, abra `/admin/?demo=1`: ele simula
tudo com o catálogo de reserva e não grava nada.

## Ligando o Supabase (uma vez só)

> Estado atual: código pronto, aguardando as chaves. Enquanto
> `assets/config.js` estiver vazio, o painel mostra que falta
> configurar e o site público usa `assets/imoveis.json`.

1. Crie uma conta gratuita em https://supabase.com e um projeto novo
   (ex.: `du-corretor-imoveis`, região mais perto do Brasil, senha do
   banco guardada em lugar seguro).
2. No projeto, abra **SQL Editor → New query**, cole o conteúdo de
   `../supabase-setup.sql` (fica fora da pasta publicada) e clique em
   **Run**. Isso cria a tabela `imoveis`, a tabela `administradores`,
   as regras de segurança (RLS), o bucket de fotos `fotos-imoveis` e
   cadastra os 8 imóveis atuais do site.
3. Em **Authentication → Users → Add user**, crie um usuário para o
   Anthony e outro para o Du (e-mail + senha de cada um, marcando
   **Auto Confirm User**). Cada um entra no `/admin` com o seu login.
4. Volte ao **SQL Editor** e libere os dois como administradores
   (o comando pronto está no final do `supabase-setup.sql`, é só
   trocar os e-mails).
5. Em **Authentication → Providers → Email**, desmarque
   **Allow new users to sign up** para ninguém criar conta sozinho.
   Em **Authentication → URL Configuration**, adicione
   `https://thethny.github.io/du-corretor-imoveis-ltda/admin/` em
   **Redirect URLs** (é para onde o link de “esqueci minha senha”
   volta).
6. Em **Settings → API**, copie a **Project URL** e a chave
   **anon public** e cole em `assets/config.js`
   (`SUPABASE_URL` e `SUPABASE_ANON_KEY`). A chave anon é pública e
   segura com o RLS ligado; **nunca** cole a chave `service_role`
   no site.
7. Publique a pasta `site/` no GitHub Pages (abaixo) e teste:
   abrir `/admin`, entrar, editar um imóvel, salvar e conferir no
   site. Depois troque as fotos de estoque pelas reais pelo painel.

Segurança, resumindo: visitante só lê imóvel publicado/vendido;
rascunho, criação, edição, exclusão e envio de foto só para quem
estiver logado **e** estiver na tabela `administradores`. Para tirar
o acesso de alguém, apague a linha dele dessa tabela (comando no
final do SQL) ou exclua o usuário em Authentication.

## Como publicar no GitHub Pages

1. Repositório atual: `theThny/du-corretor-imoveis-ltda` (público).
2. Envie **o conteúdo desta pasta** (`site/`) para a raiz do
   repositório — o `index.html` precisa ficar na raiz e a pasta
   `admin/` vai junto (é ela que faz o endereço `/admin` funcionar).
3. Em **Settings → Pages → Build and deployment → Source**, escolha
   **Deploy from a branch**, branch `main`, pasta `/ (root)`, **Save**.
4. O site fica em https://thethny.github.io/du-corretor-imoveis-ltda/
   e o painel em https://thethny.github.io/du-corretor-imoveis-ltda/admin/

Para usar um domínio próprio depois (ex.: `ducorretorimoveis.com.br`),
configure em **Settings → Pages → Custom domain**, aponte o DNS do
domínio para o GitHub Pages e adicione o novo endereço `/admin` nas
Redirect URLs do Supabase.

> **Fotos:** as fotos atuais dos imóveis de exemplo são de estoque
> (Unsplash). Troque pelas fotos reais pelo painel antes de divulgar.

## Contatos configurados

- WhatsApp: (33) 99192-7644
- Telefone: (33) 99999-4632
- Instagram: @ducorretor_imoveis_ltda
- CRECI/MG 6799 J · CRECI 36917F · Avaliador CNAI 36932
