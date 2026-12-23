-- ============================================================
-- Du Corretor Imóveis Ltda — referência do esquema legado
-- Use somente numa base nova de staging; não reaplique em produção.
-- ------------------------------------------------------------
-- Como usar: no painel do Supabase, abra SQL Editor → New query,
-- cole este arquivo inteiro e clique em Run. Pode rodar de novo
-- sem duplicar nada (tudo é "se não existir" / upsert).
--
-- O que ele cria:
--   1. Tabela `imoveis` (o catálogo do site)
--   2. Tabela `administradores` (quem pode entrar no /admin)
--   3. Regras de segurança (RLS):
--      - qualquer visitante lê imóveis publicados/vendidos;
--      - rascunho só aparece para administrador logado;
--      - criar/editar/excluir só administrador logado.
--   4. Bucket de fotos `fotos-imoveis` (leitura pública,
--      escrita só administrador logado)
--   5. Nenhum anúncio. Use dados sintéticos somente em testes.
--
-- Escolha de segurança: escrita liberada só para quem estiver na
-- tabela `administradores` (não basta estar logado). Assim, mesmo
-- que alguém crie uma conta, não consegue mexer no catálogo.
-- Ainda assim, desligue o cadastro público em
-- Authentication → Providers → Email → "Allow new users to sign up"
-- (desmarcar), para ninguém criar conta à toa.
-- ============================================================

create extension if not exists pgcrypto;

-- ---------- 1. Catálogo de imóveis ----------
create table if not exists public.imoveis (
  id         text primary key
             check (id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  titulo     text not null check (length(trim(titulo)) > 0),
  categoria  text not null check (categoria in ('casas','lotes','chacaras','comercial')),
  status     text not null default 'publicado'
             check (status in ('publicado','rascunho','vendido')),
  destaque   boolean not null default false,
  bairro     text not null check (length(trim(bairro)) > 0),
  cidade     text not null default 'Malacacheta/MG',
  preco      text not null default 'Consulte',
  resumo     text not null default '',
  descricao  text not null default '',
  specs      jsonb not null default '{}'::jsonb
             check (jsonb_typeof(specs) = 'object'),
  fotos      jsonb not null default '[]'::jsonb
             check (jsonb_typeof(fotos) = 'array' and jsonb_array_length(fotos) between 1 and 10),
  ordem      integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.tocar_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists imoveis_updated_at on public.imoveis;
create trigger imoveis_updated_at
  before update on public.imoveis
  for each row execute function public.tocar_updated_at();

-- ---------- 2. Quem é administrador ----------
create table if not exists public.administradores (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  email      text not null,
  created_at timestamptz not null default now()
);

-- Função usada pelas regras abaixo. SECURITY DEFINER para poder
-- consultar a tabela de administradores sem cair em recursão de RLS.
create or replace function public.eh_admin()
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.administradores a where a.user_id = auth.uid()
  );
$$;

-- ---------- 3. Regras de segurança (RLS) ----------
alter table public.imoveis enable row level security;
alter table public.administradores enable row level security;

-- Visitante (anon) e logados leem publicados/vendidos; rascunho, não.
drop policy if exists "imoveis leitura publica" on public.imoveis;
create policy "imoveis leitura publica"
  on public.imoveis for select
  to anon, authenticated
  using (status <> 'rascunho');

-- Administrador lê tudo, incluindo rascunhos.
drop policy if exists "imoveis leitura admin" on public.imoveis;
create policy "imoveis leitura admin"
  on public.imoveis for select
  to authenticated
  using (public.eh_admin());

-- Só administrador cria, edita e exclui.
drop policy if exists "imoveis escrita admin" on public.imoveis;
create policy "imoveis escrita admin"
  on public.imoveis for insert
  to authenticated
  with check (public.eh_admin());

drop policy if exists "imoveis edicao admin" on public.imoveis;
create policy "imoveis edicao admin"
  on public.imoveis for update
  to authenticated
  using (public.eh_admin())
  with check (public.eh_admin());

drop policy if exists "imoveis exclusao admin" on public.imoveis;
create policy "imoveis exclusao admin"
  on public.imoveis for delete
  to authenticated
  using (public.eh_admin());

-- Cada administrador só enxerga a própria linha (o painel usa isso
-- para confirmar o acesso logo após o login). Ninguém escreve aqui
-- pelo site: a lista é gerenciada no painel do Supabase.
drop policy if exists "administradores leitura propria" on public.administradores;
create policy "administradores leitura propria"
  on public.administradores for select
  to authenticated
  using (user_id = auth.uid());

-- ---------- 4. Bucket de fotos ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos-imoveis', 'fotos-imoveis', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update
  set public = true,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Leitura pública das fotos (elas aparecem no site).
drop policy if exists "fotos leitura publica" on storage.objects;
create policy "fotos leitura publica"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'fotos-imoveis');

-- Enviar, trocar e apagar foto: só administrador logado.
drop policy if exists "fotos envio admin" on storage.objects;
create policy "fotos envio admin"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'fotos-imoveis' and public.eh_admin());

drop policy if exists "fotos edicao admin" on storage.objects;
create policy "fotos edicao admin"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'fotos-imoveis' and public.eh_admin())
  with check (bucket_id = 'fotos-imoveis' and public.eh_admin());

drop policy if exists "fotos exclusao admin" on storage.objects;
create policy "fotos exclusao admin"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'fotos-imoveis' and public.eh_admin());

-- ---------- 5. Dados ----------
-- O esquema não contém anúncios. O seed histórico permanece no commit 215f742.

-- ============================================================
-- DEPOIS DE RODAR: liberar Anthony e Du como administradores
-- ------------------------------------------------------------
-- 1. Em Authentication → Users → Add user, crie um usuário para
--    cada pessoa (e-mail + senha; marque "Auto Confirm User").
-- 2. Volte aqui no SQL Editor e rode, trocando os e-mails:
--
--    insert into public.administradores (user_id, email)
--    select id, email from auth.users
--    where email in ('EMAIL-DO-ANTHONY', 'EMAIL-DO-DU')
--    on conflict (user_id) do nothing;
--
-- 3. Confira quem está liberado:
--
--    select email, created_at from public.administradores;
--
-- Para tirar o acesso de alguém:
--    delete from public.administradores where email = 'EMAIL';
-- ============================================================
