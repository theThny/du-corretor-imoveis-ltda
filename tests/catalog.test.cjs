"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const model = require("../assets/catalog.js");
const view = require("../assets/property-view.js");
const rows = require("./fixtures/catalog.json");
const ids = (params = "") => model.filter(model.visible(rows), new URLSearchParams(params)).map(im => im.id);

test("combina busca sem acentos, cidade, bairro, faixa de preço, área e características", () => {
  assert.deepEqual(ids("q=AGUA&cidade=Agua+Boa&categoria=lotes&min=90000&max=100000&area=270"), ["fixture-lote-santa-clara"]);
  assert.deepEqual(ids("q=franciscopolis+chacara"), ["fixture-chacara"]);
  assert.deepEqual(ids("bairro=Centro&quartos=3&banheiros=2&vagas=2"), ["fixture-casa-centro"]);
  assert.deepEqual(ids("q=casa&cidade=Agua+Boa"), []);
});
test("consulta, valores imprecisos e status indisponíveis não viram disponíveis", () => {
  assert.deepEqual(ids("ordem=menor"), ["fixture-lote-santa-clara", "fixture-casa-centro", "fixture-chacara"]);
  assert.deepEqual(ids("ordem=maior"), ["fixture-casa-centro", "fixture-lote-santa-clara", "fixture-chacara"]);
  assert.deepEqual(ids("ordem=novos"), ["fixture-lote-santa-clara", "fixture-chacara", "fixture-casa-centro"]);
  assert.equal(model.priceCents({ preco: "A partir de R$ 250.000" }), null);
  assert.equal(model.priceCents({ preco: "R$ 850.000,50" }), 85000050);
  assert.equal(model.measurement({ specs: { Área: "1,7 alqueire" } }), null);
  assert.equal(model.count({ specs: { Dormitórios: "3 por apartamento" } }, "dormitorios"), null);
});
test("mídia ausente, estoque e texto externo são tratados com segurança", () => {
  assert.equal(view.photos({ fotos: ["https://images.unsplash.com/test"], fotos_origem: ["real"] })[0].type, "ilustrativa");
  assert.equal(view.photos({ fotos: ["javascript:alert(1)", "http://fixture.invalid/photo.jpg"] }).length, 0);
  assert.equal(view.mediaUrl("du-media:casa/ea23-13.jpg"), "/media/casa/ea23-13.jpg");
  assert.match(view.card(rows[1]), /ilustrativa-lote\.webp/);
  assert.match(view.card(rows[1]), /Imagem ilustrativa · exemplo da categoria/);
  assert.doesNotMatch(view.card(rows[1], { preview: true }), /ilustrativa-lote\.webp/);
  assert.match(view.card(rows[0]), /src="assets\/ilustrativa-casa\.webp"/);
  assert.match(view.card({ ...rows[1], titulo: "<Teste>" }), /&lt;Teste&gt;/);
});
test("anúncio contextualiza cada mensagem e bloqueia visita para vendido", () => {
  const url = "https://example.org/imoveis/fixture-casa-centro";
  const detail = view.detail(rows[0], rows, url, true);
  assert.match(detail, /Solicitar visita/);
  assert.match(detail, /Pedir informações/);
  assert.equal(detail.split(encodeURIComponent(url)).length, 3);
  const sold = view.detail(rows[3], rows, url, true);
  assert.doesNotMatch(sold, /Solicitar visita|Pedir informações/);
  assert.match(sold, /indisponível/);
});
