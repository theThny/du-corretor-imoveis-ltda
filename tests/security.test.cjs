"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFile } = require("node:fs/promises");
const { PGlite } = require("@electric-sql/pglite");

test("políticas V2 delimitam a leitura, autoria administrativa, histórico e mídia", async () => {
  const db = new PGlite();
  const adminId = "10000000-0000-4000-8000-000000000001";
  const viewerId = "10000000-0000-4000-8000-000000000002";
  const setup = await readFile("supabase-setup.sql", "utf8");
  const migration = await readFile("migrations/001_portal_v2.sql", "utf8");
  const subject = async (role, id = "") => {
    await db.exec("reset role; set role " + role);
    await db.query("select set_config('request.jwt.claim.sub', $1, false)", [id]);
  };
  try {
    await db.exec([
      "create role anon; create role authenticated;",
      "create schema auth; create schema storage;",
      "create table auth.users (id uuid primary key);",
      "create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;",
      "create table storage.buckets (id text primary key, name text, public boolean, file_size_limit integer, allowed_mime_types text[]);",
      "create table storage.objects (id bigint generated always as identity, bucket_id text references storage.buckets (id), name text);",
      "alter table storage.objects enable row level security;",
      "grant usage on schema auth, storage to anon, authenticated;",
      "grant select, insert, update, delete on storage.objects to anon, authenticated;"
    ].join("\n"));
    const legacySchema = setup.split("-- ---------- 5.")[0].replace(/^create extension if not exists pgcrypto;[\r\n]*/m, "");
    await db.exec(legacySchema);
    await db.exec("insert into public.imoveis (id,titulo,categoria,bairro,status,fotos) values ('legado-teste','Legado sintético','casas','Centro','publicado','[\"https://example.invalid/fixture.jpg\"]')");
    await db.query("insert into auth.users values ($1), ($2)", [adminId, viewerId]);
    await db.query("insert into public.administradores (user_id,email) values ($1,'admin@example.invalid')", [adminId]);
    await db.exec(migration);
    await db.exec(migration);
    const newListing = "insert into public.imoveis (id,titulo,categoria,bairro,status) values ('teste-v2','Registro sintético','casas','Centro','rascunho')";
    await subject("anon");
    await assert.rejects(db.exec(newListing));
    await assert.rejects(db.query("select user_id from public.administradores"));
    assert.deepEqual((await db.query("select id from public.imoveis where status='publicado'")).rows, [{ id: "legado-teste" }]);
    await subject("authenticated", viewerId);
    await assert.rejects(db.exec(newListing));
    assert.equal((await db.query("select user_id from public.administradores")).rows.length, 0);
    assert.equal((await db.query("select imovel_id from public.imovel_historico")).rows.length, 0);
    await assert.rejects(db.exec("insert into storage.objects (bucket_id,name) values ('fotos-imoveis-v2','teste/foto.jpg')"));
    await subject("authenticated", adminId);
    await db.exec(newListing);
    await db.exec("insert into storage.objects (bucket_id,name) values ('fotos-imoveis-v2','teste/foto.jpg')");
    assert.equal((await db.query("select name from storage.objects")).rows.length, 1);
    await assert.rejects(db.exec("delete from public.imoveis where id='teste-v2'"));
    await assert.rejects(db.exec("insert into public.imovel_historico (imovel_id,acao,estado_novo) values ('teste-v2','Cadastro','vendido')"));
    assert.equal((await db.query("select status from public.imoveis where id='teste-v2'")).rows[0].status, "rascunho");
    await subject("anon");
    assert.equal((await db.query("select id from public.imoveis where id='teste-v2'")).rows.length, 0);
    assert.equal((await db.query("select name from storage.objects")).rows.length, 0);
    await subject("authenticated", viewerId);
    const edit = await db.query("update public.imoveis set status='publicado' where id='teste-v2' returning id");
    assert.equal(edit.rows.length, 0);
    await subject("authenticated", adminId);
    await db.exec("update public.imoveis set status='publicado' where id='teste-v2'");
    const originalDate = (await db.query("select publicado_em from public.imoveis where id='teste-v2'")).rows[0].publicado_em;
    assert.ok(originalDate);
    await subject("anon");
    assert.equal((await db.query("select id from public.imoveis where id='teste-v2'")).rows.length, 1);
    await subject("authenticated", adminId);
    await db.exec("update public.imoveis set status='arquivado' where id='teste-v2'");
    await subject("anon");
    assert.equal((await db.query("select id from public.imoveis where id='teste-v2'")).rows.length, 0);
    await subject("authenticated", adminId);
    await db.exec("update public.imoveis set status='rascunho' where id='teste-v2'");
    assert.deepEqual((await db.query("select publicado_em from public.imoveis where id='teste-v2'")).rows[0].publicado_em, originalDate);
    const history = (await db.query("select acao, estado_novo from public.imovel_historico where imovel_id='teste-v2' order by criado_em")).rows;
    assert.deepEqual(history.map(row => row.estado_novo), ["rascunho", "publicado", "arquivado", "rascunho"]);
  } finally {
    await db.close();
  }
});
