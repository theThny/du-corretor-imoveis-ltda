-- ============================================================
-- Du Corretor Imóveis Ltda — setup do Supabase (rodar uma vez)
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
--   5. Os 8 imóveis atuais do site (seed, fotos de estoque)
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

-- ---------- 5. Imóveis atuais do site (seed) ----------
-- Fotos ainda são de estoque (Unsplash), iguais às do site hoje.
-- Troque pelas fotos reais pelo painel /admin.
insert into public.imoveis
  (id, titulo, categoria, status, destaque, bairro, cidade, preco, resumo, descricao, specs, fotos, ordem)
values
  ('predio-progresso','Prédio residencial','casas','publicado',true,'Bairro Progresso','Malacacheta/MG','R$ 850.000','Dois apartamentos e terraço preparado para ampliar, no coração do Bairro Progresso.','Prédio residencial composto por dois apartamentos, térreo e sobrado, cada um com 3 dormitórios sendo uma suíte, sala, cozinha, banheiro social, área de serviço e 2 vagas de garagem. O terraço está preparado para uma nova construção. Localização privilegiada no Bairro Progresso, em Malacacheta/MG. Analisa proposta.','{"Dormitórios": "3 por apartamento", "Suíte": "Sim", "Vagas": "2 (carro e moto)", "Terraço": "Preparado p/ ampliar"}'::jsonb,'["https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?auto=format&fit=crop&w=1200&q=80", "https://images.unsplash.com/photo-1493809842364-78817add7ffb?auto=format&fit=crop&w=1200&q=80", "https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1200&q=80"]'::jsonb,1),
  ('casa-tancredo-neves','Casa de morada','casas','publicado',true,'Bairro Tancredo Neves','Malacacheta/MG','Consulte','Casa para morar ou investir no Bairro Tancredo Neves.','Casa de morada no Bairro Tancredo Neves, em Malacacheta/MG, ideal para quem quer morar bem ou investir com segurança. Entre em contato para conhecer os detalhes, condições e agendar uma visita.','{"Dormitórios": "3", "Sala": "Sim", "Cozinha": "Sim", "Área externa": "Sim"}'::jsonb,'["https://images.unsplash.com/photo-1570129477492-45c003edd2be?auto=format&fit=crop&w=1200&q=80", "https://images.unsplash.com/photo-1600566753086-00f18fb6b3ea?auto=format&fit=crop&w=1200&q=80", "https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=1200&q=80"]'::jsonb,2),
  ('chacaras-1700','Chácaras 1.700 m²','chacaras','publicado',true,'Zona rural','Malacacheta/MG','R$ 120.000','Duas chácaras de 1.700 m² cada, para morar, investir e descansar.','Excelente oportunidade para quem é exigente e visionário: chácaras de 1.700 metros quadrados cada, em Malacacheta/MG, com acesso fácil e vista para a serra. Perfeitas para construir sua casa de campo ou investir.','{"Área": "1.700 m² cada", "Quantidade": "2 chácaras", "Acesso": "Fácil", "Vista": "Para a serra"}'::jsonb,'["https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=1200&q=80", "https://images.unsplash.com/photo-1500076656116-558758c991c1?auto=format&fit=crop&w=1200&q=80", "https://images.unsplash.com/photo-1449844908441-8829872d2607?auto=format&fit=crop&w=1200&q=80"]'::jsonb,3),
  ('casa-centro','Casa no Centro','casas','publicado',false,'Centro','Malacacheta/MG','Consulte','Para morar ou investir no centro de Malacacheta.','Casa de morada no centro de Malacacheta/MG, perto de comércio, escola e serviços. Boa opção para moradia ou investimento. Fale conosco para mais informações e visita.','{"Dormitórios": "2", "Sala": "Sim", "Cozinha": "Sim", "Banheiro": "Sim"}'::jsonb,'["https://images.unsplash.com/photo-1580587771525-78b9dba3b914?auto=format&fit=crop&w=1200&q=80", "https://images.unsplash.com/photo-1600607687920-4e2a09cf159d?auto=format&fit=crop&w=1200&q=80", "https://images.unsplash.com/photo-1600566753190-17f0baa2a6c3?auto=format&fit=crop&w=1200&q=80"]'::jsonb,4),
  ('lote-santa-clara','Lote no Residencial Santa Clara','lotes','publicado',false,'Residencial Santa Clara','Água Boa/MG','Consulte','Loteamento totalmente regularizado, com excelente localização e infraestrutura.','Lote no Residencial Santa Clara, em Água Boa/MG. Loteamento totalmente regularizado, com excelente localização e infraestrutura, escolha certa para quem busca segurança e tranquilidade para construir o futuro da família.','{"Tipo": "Lote urbano", "Regularização": "Totalmente regularizado", "Infraestrutura": "Completa", "Cidade": "Água Boa/MG"}'::jsonb,'["https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=1200&q=80", "https://images.unsplash.com/photo-1564013799919-ab600027ffc6?auto=format&fit=crop&w=1200&q=80", "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1200&q=80"]'::jsonb,5),
  ('casa-progresso','Casa ampla no Progresso','casas','publicado',false,'Bairro Progresso','Malacacheta/MG','Consulte','Casa espaçosa para família grande, em bairro tranquilo.','Casa de morada ampla no Bairro Progresso, com ambientes bem distribuídos e área externa para o dia a dia da família. Agende uma visita e conheça de perto.','{"Dormitórios": "4", "Sala": "Sim", "Cozinha": "Sim", "Área externa": "Sim"}'::jsonb,'["https://images.unsplash.com/photo-1568605114967-8130f3a36994?auto=format&fit=crop&w=1200&q=80", "https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1200&q=80", "https://images.unsplash.com/photo-1600210491892-03d54c0aaf87?auto=format&fit=crop&w=1200&q=80"]'::jsonb,6),
  ('sitio-regiao','Sítio na região','chacaras','publicado',false,'Zona rural','Malacacheta/MG','Consulte','Área rural ampla, absorve várias atividades do campo.','Área rural de aproximadamente três alqueires e meio na região de Malacacheta/MG, que absorve várias atividades como bovinocultura e agricultura. Oportunidade para quem quer produzir e investir na terra.','{"Área": "± 3,5 alqueires", "Uso": "Pecuária e agricultura", "Cidade": "Malacacheta/MG", "Visita": "Agendada"}'::jsonb,'["https://images.unsplash.com/photo-1500076656116-558758c991c1?auto=format&fit=crop&w=1200&q=80", "https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=1200&q=80", "https://images.unsplash.com/photo-1449844908441-8829872d2607?auto=format&fit=crop&w=1200&q=80"]'::jsonb,7),
  ('ponto-comercial-centro','Ponto comercial','comercial','publicado',false,'Centro','Malacacheta/MG','Consulte','Imóvel residencial e comercial para morar e empreender no mesmo lugar.','Imóvel residencial e comercial em Malacacheta/MG, com apartamentos e ponto comercial. Seja qual for o seu propósito no segmento imobiliário, aqui tem solução: morar, investir ou abrir seu negócio.','{"Tipo": "Residencial/comercial", "Apartamentos": "2", "Ponto comercial": "1", "Cidade": "Malacacheta/MG"}'::jsonb,'["https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=1200&q=80", "https://images.unsplash.com/photo-1448630360428-65456885c650?auto=format&fit=crop&w=1200&q=80", "https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=1200&q=80"]'::jsonb,8)
on conflict (id) do update set
  titulo = excluded.titulo,
  categoria = excluded.categoria,
  status = excluded.status,
  destaque = excluded.destaque,
  bairro = excluded.bairro,
  cidade = excluded.cidade,
  preco = excluded.preco,
  resumo = excluded.resumo,
  descricao = excluded.descricao,
  specs = excluded.specs,
  fotos = excluded.fotos,
  ordem = excluded.ordem;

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
