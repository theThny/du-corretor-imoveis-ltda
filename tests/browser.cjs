"use strict";
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const { mkdir, writeFile } = require("node:fs/promises");
const { existsSync } = require("node:fs");
const { once } = require("node:events");
const { chromium } = require("playwright");
const { AxeBuilder } = require("@axe-core/playwright");
const port = Number(process.env.DU_TEST_PORT || 4274);
const origin = "http://127.0.0.1:" + port;
const localChrome = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const executablePath = process.env.CHROME_PATH || (existsSync(localChrome) ? localChrome : undefined);
const widths = [320, 375, 390, 768, 1024, 1366, 1920];
const pages = {
  home: ["/", "#destaques .property-card"],
  catalogo: ["/imoveis", "#catalogo .property-card"],
  anuncio: ["/imoveis/fixture-casa-centro", "#detalhe h1"],
  avaliacao: ["/sobre", "#form-avaliacao"],
  contato: ["/contato", ".contact-list"],
  painel: ["/admin/?demo=1", "#lista .item-row"],
};
const report = { screens: [], accessibility: {}, flows: [], exceptions: [] };
const artifacts = "artifacts/v2";
let child;
let browser;

async function waitForStart() {
  for (let attempts = 0; attempts < 80; attempts++) {
    if (child.exitCode !== null) throw new Error("Servidor de teste terminou antes de iniciar.");
    try {
      const response = await fetch(origin + "/robots.txt");
      if ((await response.text()).includes("Disallow: /")) return;
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error("O servidor de teste não respondeu.");
}
async function open(width = 390, options = {}) {
  const context = await browser.newContext({ viewport: { width, height: 900 }, reducedMotion: "reduce", ...options });
  const page = await context.newPage();
  page.on("pageerror", error => report.exceptions.push({ url: page.url(), message: error.message }));
  return { context, page };
}
async function go(page, path, ready) {
  const response = await page.goto(origin + path, { waitUntil: "domcontentloaded" });
  assert.ok(response.ok(), response.status() + " " + path);
  if (ready) await page.locator(ready).first().waitFor();
}
async function expectCount(page, n) {
  assert.equal(await page.locator("#catalogo .property-card").count(), n);
}
async function screenshots() {
  for (const width of widths) {
    const { context, page } = await open(width);
    try {
      for (const [name, [path, ready]] of Object.entries(pages)) {
        await go(page, path, ready);
        if (name === "painel") await page.locator("#lista .item-row").first().click();
        const size = await page.evaluate(() => ({ viewport: innerWidth, scroll: document.documentElement.scrollWidth }));
        assert.ok(size.scroll <= width, name + " " + width + " overflow " + size.scroll);
        const clipped = await page.locator(".region-link, .property-card, .filter-panel, .gallery-stage, .detail-contact, .home-search")
          .evaluateAll(elements => elements.filter(element => {
            const rect = element.getBoundingClientRect();
            return rect.width > 0 && (rect.left < -1 || rect.right > innerWidth + 1);
          }).map(element => element.className));
        assert.deepEqual(clipped, [], name + " " + width + " clipped controls");
        await page.evaluate(async () => {
          document.querySelectorAll('img[loading="lazy"]').forEach(img => { img.loading = "eager"; });
          await Promise.allSettled([...document.images].map(img => img.decode()));
        });
        const filename = artifacts + "/" + name + "-" + width + ".jpg";
        await page.screenshot({ path: filename, fullPage: true, quality: 75, animations: "disabled" });
        report.screens.push(filename);
        if (width === 390) {
          const result = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
          report.accessibility[name] = result.violations.map(v => ({ id: v.id, impact: v.impact, targets: v.nodes.map(node => node.target) }));
        }
      }
    } finally {
      await context.close();
    }
  }
}
async function publicFlows() {
  const { page, context } = await open();
  await page.addInitScript(() => { window.open = url => { window.testWhatsApp = url; }; });
  try {
    await go(page, "/", "#destaques .property-card");
    await page.getByRole("button", { name: "Menu" }).focus();
    await page.keyboard.press("Enter");
    assert.equal(await page.locator(".menu-btn").getAttribute("aria-expanded"), "true");
    await page.keyboard.press("Escape");
    assert.equal(await page.locator(".menu-btn").getAttribute("aria-expanded"), "false");
    await page.locator(".hero-property img").evaluate(img => img.decode());
    assert.match(await page.locator(".hero-property figcaption").textContent(), /Imagem ilustrativa/);
    const range = page.getByRole("slider", { name: "Preço máximo" });
    assert.equal(await range.getAttribute("aria-valuetext"), "Sem limite");
    assert.equal(await page.locator("#home-max").isDisabled(), true);
    await range.press("Home");
    for (let tick = 0; tick < 10; tick++) await range.press("ArrowRight");
    assert.equal(await page.locator("#home-max").inputValue(), "100000");
    await page.getByRole("button", { name: "Buscar imóveis" }).click();
    await page.waitForURL(/max=100000/);
    await page.locator("#catalogo .property-card").waitFor();
    await expectCount(page, 1);
    assert.match(await page.locator("#catalogo .media-note").textContent(), /Imagem ilustrativa/);
    await page.locator("#catalogo .property-image img").evaluate(img => img.decode());
    const filters = page.locator("#advanced-filters");
    await filters.locator("summary").press("Enter");
    assert.equal(await filters.evaluate(details => details.open), true);
    await go(page, "/", "#destaques .property-card");
    await page.locator("#home-cidade").selectOption("Água Boa/MG");
    await page.locator('.home-search select[name="categoria"]').selectOption("lotes");
    await page.getByRole("button", { name: "Buscar imóveis" }).click();
    await page.waitForURL(/\/imoveis\?.*categoria=lotes/);
    await page.locator("#catalogo .property-card").waitFor();
    await expectCount(page, 1);
    await page.getByRole("link", { name: "Lote de teste em Santa Clara" }).click();
    await page.getByRole("heading", { name: "Lote de teste em Santa Clara", exact: true }).waitFor();
    assert.match(await page.locator("#back-catalog").getAttribute("href"), /categoria=lotes/);
    await page.locator("#back-catalog").click();
    await page.locator("#catalogo .property-card").waitFor();
    await expectCount(page, 1);
    await page.locator('button[data-remove="categoria"]').click();
    await expectCount(page, 1);
    await page.goBack();
    assert.match(page.url(), /categoria=lotes/);
    await go(page, "/imoveis?cidade=Agua+Boa&categoria=casas", ".empty-state");
    await expectCount(page, 0);
    await page.getByRole("button", { name: "Limpar filtros" }).click();
    await expectCount(page, 3);
    await go(page, "/imoveis?ordem=menor", "#catalogo .property-card");
    assert.match(await page.locator("#catalogo .property-card").first().textContent(), /Lote de teste/);
    await go(page, "/imoveis/fixture-casa-centro", "#detalhe h1");
    const visit = await page.getByRole("link", { name: "Solicitar visita" }).getAttribute("href");
    const info = await page.getByRole("link", { name: "Pedir informações" }).getAttribute("href");
    assert.notEqual(visit, info);
    assert.match(decodeURIComponent(visit), /fixture-casa-centro/);
    await page.getByRole("button", { name: "Ampliar foto" }).click();
    await page.locator("dialog[open]").waitFor();
    await page.keyboard.press("ArrowRight");
    assert.match(await page.locator("[data-dialog-image] img").getAttribute("src"), /fixture-ilustrativa-b/);
    await page.keyboard.press("Escape");
    assert.equal(await page.locator("dialog").evaluate(dialog => dialog.open), false);
    assert.equal(await page.getByRole("button", { name: "Ampliar foto" }).evaluate(el => el === document.activeElement), true);
    await go(page, "/imoveis/fixture-casa-vendida", "#detalhe h1");
    assert.equal(await page.getByRole("link", { name: "Solicitar visita" }).count(), 0);
    assert.match(await page.locator(".detail-contact").textContent(), /indisponível/);
    await go(page, "/sobre#avaliacao", "#form-avaliacao");
    await page.locator("#f-nome").fill("Pessoa de teste");
    await page.locator("#f-whats").fill("abc");
    await page.locator('input[name="cidade"]').fill("Malacacheta");
    await page.getByRole("button", { name: "Continuar no WhatsApp" }).click();
    assert.equal(await page.locator("#f-whats").evaluate(input => input.validity.valid), false);
    await page.locator("#f-whats").fill("(33) 99999-1234");
    await page.getByRole("button", { name: "Continuar no WhatsApp" }).click();
    assert.match(await page.evaluate(() => window.testWhatsApp), /^https:\/\/wa.me\//);
    report.flows.push("Menu por teclado, pesquisa na home, filtros em URL, retorno ao catálogo, estado vazio, ordenação, galeria, ações distintas, vendido e avaliação sem envio.");
  } finally { await context.close(); }
}
async function withoutJsAndErrors() {
  const noJs = await open(1366, { javaScriptEnabled: false });
  try {
    const { page } = noJs;
    await go(page, "/imovel.html?id=fixture-casa-centro", "#detalhe h1");
    assert.equal(new URL(page.url()).pathname, "/imoveis/fixture-casa-centro");
    assert.equal(await page.locator("link[rel=canonical]").getAttribute("href"), origin + "/imoveis/fixture-casa-centro");
    assert.match(await page.locator('meta[property="og:title"]').getAttribute("content"), /Casa de teste no Centro/);
    assert.equal((await page.request.get(origin + "/imoveis/fixture-rascunho")).status(), 404);
    assert.equal((await page.request.get(origin + "/imoveis/fixture-arquivado")).status(), 404);
    assert.equal((await page.request.get(origin + "/assets/imoveis.json")).status(), 404);
    const response = await page.request.get(origin + "/admin/");
    assert.equal(response.headers()["x-frame-options"], "DENY");
    assert.equal(response.headers()["x-robots-tag"], "noindex, nofollow");
  } finally { await noJs.context.close(); }
  const { page, context } = await open();
  try {
    let response = 503;
    await page.route("**/imoveis", async route => {
      const original = await route.fetch();
      const html = (await original.text()).replace(/<script id="catalog-data" type="application\/json">.*?<\/script>/s, "");
      await route.fulfill({ response: original, body: html });
    });
    await page.route("**/api/catalog", route => route.fulfill({ status: response, contentType: "application/json", body: "[]" }));
    await go(page, "/imoveis", '[data-retry]');
    await expectCount(page, 0);
    response = 200;
    await page.getByRole("button", { name: "Tentar novamente" }).click();
    await page.getByText("Ainda não há imóveis disponíveis no catálogo.").waitFor();
    await expectCount(page, 0);
    report.flows.push("HTML sem JavaScript, canonical e OG, redirect legado, 404 para privado, 503 com retry e 200 vazio sem catálogo antigo.");
  } finally { await context.close(); }
}
const tinyPng = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jfS0AAAAASUVORK5CYII=", "base64");
async function demoAdmin() {
  const { page, context } = await open(1024);
  page.on("dialog", dialog => dialog.accept());
  try {
    await go(page, "/admin/?demo=1", "#lista .item-row");
    await page.locator("#f-titulo").fill("Cadastro de teste");
    await page.locator("#f-bairro").fill("Centro");
    await page.locator("#f-resumo").fill("Cadastro para teste do painel.");
    await page.locator("#f-preco-numerico").fill("185000");
    await page.locator("#f-fotos").setInputFiles([
      { name: "a.png", mimeType: "image/png", buffer: tinyPng }, { name: "b.png", mimeType: "image/png", buffer: tinyPng }
    ]);
    await page.locator("#photo-grid .photo-cell").nth(1).waitFor();
    await page.locator('[data-acao="capa"][data-i="1"]').click();
    assert.equal(await page.locator("#preview .property-card").count(), 1);
    await page.getByRole("button", { name: "Salvar alterações" }).click();
    await page.locator("#aviso").getByText(/salvo como rascunho/).waitFor();
    await page.getByRole("button", { name: "Publicar", exact: true }).click();
    await page.locator("#aviso").getByText(/salvo como publicado/).waitFor();
    await page.getByRole("button", { name: "Arquivar", exact: true }).click();
    await page.getByRole("button", { name: "Recuperar como rascunho" }).waitFor();
    await page.getByRole("button", { name: "Recuperar como rascunho" }).click();
    await page.locator("#aviso").getByText(/recuperado como rascunho/).waitFor();
    await page.locator("#history-section summary").click();
    await page.locator("#imovel-history li").nth(3).waitFor();
    await page.getByRole("button", { name: "Duplicar", exact: true }).click();
    await page.locator("#aviso").getByText("Cópia criada como rascunho.").waitFor();
    report.flows.push("Painel demo: cadastro, campos tipados, duas fotos, capa, prévia, rascunho, publicação, arquivo, restauração, histórico e duplicação.");
  } finally { await context.close(); }
}
async function authAndUpload() {
  const { page, context } = await open(1024, { bypassCSP: true });
  const remote = "https://fixture.supabase.co";
  let allowed = false;
  let uploadCount = 0;
  let saved;
  page.on("dialog", dialog => dialog.accept());
  try {
    await page.route("**/assets/config.js*", route => route.fulfill({
      contentType: "text/javascript",
      body: 'window.DU_CONFIG={SUPABASE_URL:"https://fixture.supabase.co",SUPABASE_ANON_KEY:"sb_publishable_fixture_local_key",V2_SCHEMA:true,PRIVATE_MEDIA:true};'
    }));
    await page.route(remote + "/**", async route => {
      const request = route.request();
      const path = new URL(request.url()).pathname;
      const method = request.method();
      let body = [];
      if (path === "/auth/v1/token") body = { access_token: "fixture_access", refresh_token: "fixture_refresh", user: { id: "fixture-user", email: "pessoa@example.invalid" } };
      if (path === "/rest/v1/administradores" && allowed) body = [{ user_id: "fixture-user" }];
      if (path.startsWith("/storage/v1/object/fotos-imoveis-v2/") && method === "POST") {
        assert.equal(request.headers().authorization, "Bearer fixture_access");
        uploadCount++;
        body = {};
      }
      if (path.startsWith("/storage/v1/object/authenticated/")) return route.fulfill({ body: tinyPng, contentType: "image/png" });
      if (path === "/rest/v1/imoveis" && method === "POST") {
        saved = request.postDataJSON();
        body = [{ ...saved, updated_at: "2026-12-20T10:00:00Z" }];
      }
      return route.fulfill({ contentType: "application/json", body: JSON.stringify(body), headers: { "access-control-allow-origin": origin } });
    });
    await go(page, "/admin/", "#form-login");
    async function login() {
      await page.locator("#email").fill("pessoa@example.invalid");
      await page.locator("#senha").fill("SenhaDeTeste-123");
      await page.locator("#btn-entrar").click();
    }
    await login();
    await page.locator("#login-erro").getByText(/lista de administradores/i).waitFor();
    assert.equal(await page.locator("#view-app").isVisible(), false);
    allowed = true;
    await login();
    await page.locator("#view-app").waitFor();
    await page.locator("#f-titulo").fill("Cadastro privado de teste");
    await page.locator("#f-bairro").fill("Centro");
    await page.locator("#f-resumo").fill("Registro simulado para teste de upload.");
    await page.locator("#f-fotos").setInputFiles({ name: "teste.png", mimeType: "image/png", buffer: tinyPng });
    await page.locator("#photo-grid .photo-cell").waitFor();
    await page.getByRole("button", { name: "Salvar alterações" }).click();
    await page.locator("#aviso").getByText(/salvo como rascunho/).waitFor();
    assert.equal(uploadCount, 1);
    assert.equal(saved.status, "rascunho");
    assert.match(saved.fotos[0], /^du-media:/);
    assert.equal(await page.evaluate(() => localStorage.getItem("du_admin_session")), null);
    await page.locator("#btn-sair").click();
    await page.locator("#form-login").waitFor();
    assert.equal(await page.evaluate(() => sessionStorage.getItem("du_admin_session")), null);
    report.flows.push("Auth simulado: não administrador bloqueado, login e saída de administrador, foto enviada ao bucket privado e referência persistida no rascunho.");
  } finally { await context.close(); }
}
async function run() {
  await mkdir(artifacts, { recursive: true });
  child = spawn(process.execPath, ["server.cjs", "--demo"], {
    env: { ...process.env, PORT: String(port), PUBLIC_ORIGIN: origin, SUPABASE_URL: "", SUPABASE_ANON_KEY: "", SUPABASE_SERVICE_ROLE_KEY: "" },
    stdio: ["ignore", "pipe", "inherit"]
  });
  child.stdout.resume();
  await waitForStart();
  browser = await chromium.launch({ executablePath, headless: true });
  await publicFlows();
  await withoutJsAndErrors();
  await demoAdmin();
  await authAndUpload();
  await screenshots();
  assert.deepEqual(report.exceptions, []);
  const issues = Object.entries(report.accessibility).filter(([, violations]) => violations.length);
  assert.deepEqual(issues, [], JSON.stringify(issues));
}
run().catch(error => {
  console.error(error);
  process.exitCode = 1;
}).finally(async () => {
  await writeFile(artifacts + "/playwright.json", JSON.stringify(report, null, 2));
  await browser?.close();
  if (child && child.exitCode === null) {
    const exit = once(child, "exit");
    child.kill();
    await exit;
  }
  console.log(report.flows.length + " grupos de fluxo, " + report.screens.length + " capturas.");
});
