-- Apply in an isolated Supabase project first. This migration does not seed or delete records.
begin;

alter table public.imoveis
  add column if not exists preco_centavos bigint check (preco_centavos between 0 and 999999999999),
  add column if not exists area_m2 numeric(12,2) check (area_m2 >= 0),
  add column if not exists dormitorios smallint check (dormitorios >= 0),
  add column if not exists banheiros smallint check (banheiros >= 0),
  add column if not exists vagas smallint check (vagas >= 0),
  add column if not exists finalidade text check (finalidade in ('venda', 'locacao')),
  add column if not exists publicado_em timestamptz,
  add column if not exists fotos_origem text[],
  add column if not exists localizacao_aproximada boolean not null default false;

alter table public.imoveis alter column status set default 'rascunho';
alter table public.imoveis drop constraint if exists imoveis_status_check;
alter table public.imoveis add constraint imoveis_status_check
  check (status in ('rascunho', 'publicado', 'reservado', 'vendido', 'locado', 'arquivado'));
alter table public.imoveis drop constraint if exists imoveis_fotos_check;
alter table public.imoveis add constraint imoveis_fotos_check
  check (jsonb_typeof(fotos) = 'array' and jsonb_array_length(fotos) <= 10);
alter table public.imoveis drop constraint if exists imoveis_fotos_origem_check;
alter table public.imoveis add constraint imoveis_fotos_origem_check check (
  fotos_origem is null or (
    cardinality(fotos_origem) = jsonb_array_length(fotos)
    and array_position(fotos_origem, null) is null
    and fotos_origem <@ array['pendente','real','ilustrativa']::text[]
  )
);

create index if not exists imoveis_v2_status_ordem_idx on public.imoveis (status, ordem, created_at);
create index if not exists imoveis_v2_fotos_idx on public.imoveis using gin (fotos jsonb_path_ops);

create table if not exists public.imovel_historico (
  id bigint generated always as identity primary key,
  imovel_id text not null references public.imoveis(id),
  administrador uuid,
  acao text not null check (acao in ('Cadastro', 'Atualização')),
  estado_anterior text,
  estado_novo text not null,
  campos_alterados text[] not null default '{}',
  criado_em timestamptz not null default now()
);
create index if not exists imovel_historico_id_data_idx
  on public.imovel_historico (imovel_id, criado_em desc, id desc);

create or replace function public.preservar_publicacao_v2()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    new.publicado_em := old.publicado_em;
  end if;
  if new.status = 'publicado' and new.publicado_em is null
    and (tg_op = 'INSERT' or old.status <> 'publicado') then
    new.publicado_em := statement_timestamp();
  end if;
  return new;
end;
$$;

create or replace function public.registrar_imovel_v2()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  previous_status text;
  changed text[] := '{}';
begin
  if tg_op = 'UPDATE' then
    previous_status := old.status;
    select coalesce(array_agg(field.key order by field.key), '{}')
      into changed
      from jsonb_each(to_jsonb(new)) as field
      where field.key not in ('created_at', 'updated_at', 'publicado_em')
        and field.value is distinct from (to_jsonb(old) -> field.key);
    if cardinality(changed) = 0 then return new; end if;
  end if;
  insert into public.imovel_historico
    (imovel_id, administrador, acao, estado_anterior, estado_novo, campos_alterados)
  values (new.id, auth.uid(), case when tg_op = 'INSERT' then 'Cadastro' else 'Atualização' end,
    previous_status, new.status, changed);
  return new;
end;
$$;

drop trigger if exists imoveis_publicacao_v2 on public.imoveis;
create trigger imoveis_publicacao_v2 before insert or update on public.imoveis
  for each row execute function public.preservar_publicacao_v2();

drop trigger if exists imoveis_historico_v2 on public.imoveis;
create trigger imoveis_historico_v2 after insert or update on public.imoveis
  for each row execute function public.registrar_imovel_v2();

alter table public.imoveis enable row level security;
alter table public.administradores enable row level security;
alter table public.imovel_historico enable row level security;

revoke all on function public.eh_admin() from public, anon, authenticated;
grant execute on function public.eh_admin() to authenticated;
revoke all on function public.registrar_imovel_v2() from public, anon, authenticated;
revoke all on function public.preservar_publicacao_v2() from public, anon, authenticated;

revoke all on public.imoveis, public.administradores, public.imovel_historico from public, anon, authenticated;
grant select (
  id, titulo, categoria, status, destaque, bairro, cidade, preco, resumo, descricao, specs, fotos,
  ordem, created_at, updated_at, preco_centavos, area_m2, dormitorios, banheiros, vagas, finalidade,
  publicado_em, fotos_origem, localizacao_aproximada
) on public.imoveis to anon, authenticated;
grant insert (
  id, titulo, categoria, status, destaque, bairro, cidade, preco, resumo, descricao, specs, fotos,
  ordem, preco_centavos, area_m2, dormitorios, banheiros, vagas, finalidade, fotos_origem, localizacao_aproximada
) on public.imoveis to authenticated;
grant update (
  titulo, categoria, status, destaque, bairro, cidade, preco, resumo, descricao, specs, fotos,
  ordem, preco_centavos, area_m2, dormitorios, banheiros, vagas, finalidade, fotos_origem, localizacao_aproximada
) on public.imoveis to authenticated;
grant select (user_id) on public.administradores to authenticated;
grant select (imovel_id, acao, estado_anterior, estado_novo, campos_alterados, criado_em)
  on public.imovel_historico to authenticated;

drop policy if exists "imoveis leitura publica" on public.imoveis;
create policy "imoveis leitura publica" on public.imoveis for select to anon, authenticated
  using (status in ('publicado','reservado','vendido','locado'));

drop policy if exists "imoveis exclusao admin" on public.imoveis;
drop policy if exists "historico leitura admin" on public.imovel_historico;
create policy "historico leitura admin" on public.imovel_historico for select to authenticated
  using (public.eh_admin());

-- Existing public objects stay addressable until their references are migrated individually.
-- The public-download behavior of a public bucket is independent of SELECT policies.
drop policy if exists "fotos leitura publica" on storage.objects;
drop policy if exists "fotos envio admin" on storage.objects;
drop policy if exists "fotos edicao admin" on storage.objects;
drop policy if exists "fotos exclusao admin" on storage.objects;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos-imoveis-v2', 'fotos-imoveis-v2', false, 5242880, array['image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "fotos v2 leitura admin" on storage.objects;
create policy "fotos v2 leitura admin" on storage.objects for select to authenticated
  using (bucket_id in ('fotos-imoveis','fotos-imoveis-v2') and public.eh_admin());

drop policy if exists "fotos v2 envio admin" on storage.objects;
create policy "fotos v2 envio admin" on storage.objects for insert to authenticated
  with check (bucket_id = 'fotos-imoveis-v2' and public.eh_admin());

commit;
