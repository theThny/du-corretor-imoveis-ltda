"use strict";
const http = require("node:http");
const { readFile } = require("node:fs/promises");
const { join, extname } = require("node:path");
const model = require("./assets/catalog.js");
const view = require("./assets/property-view.js");

const project = __dirname;
const demo = process.argv.includes("--demo");
const port = Number(process.env.PORT || 4173);
const host = demo ? "127.0.0.1" : process.env.APP_HOST || "127.0.0.1";
const origin = new URL(process.env.PUBLIC_ORIGIN || "http://127.0.0.1:" + port).origin;
const schema = demo || process.env.DU_V2_SCHEMA === "1";
const supabase = (process.env.SUPABASE_URL || "").replace(/\/$/, "");
const anon = process.env.SUPABASE_ANON_KEY || "";
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
const privateMedia = !demo && schema && Boolean(serviceKey);
const configured = /^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(supabase) && anon.length > 20;
if (anon && !/^sb_publishable_/.test(anon)) {
  let role;
  try { role = JSON.parse(Buffer.from(anon.split(".")[1], "base64url")).role; } catch {}
  if (role !== "anon") throw new Error("SUPABASE_ANON_KEY deve ser uma chave pública.");
}
const safe = value => JSON.stringify(value).replace(/</g, "\\u003c");
const types = {
  ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml", ".webp": "image/webp", ".jpg": "image/jpeg", ".png": "image/png", ".avif": "image/avif",
};
const cleanRoutes = { "/": "index.html", "/imoveis": "imoveis.html", "/sobre": "sobre.html", "/contato": "contato.html" };
const legacy = { "/index.html": "/", "/imoveis.html": "/imoveis", "/sobre.html": "/sobre", "/contato.html": "/contato", "/admin.html": "/admin/", "/admin": "/admin/" };
const statuses = model.publicStatuses.join(",");
const baseFields = "id,titulo,categoria,status,destaque,bairro,cidade,preco,resumo,descricao,specs,fotos,ordem,created_at,updated_at";
const fieldsV2 = ",preco_centavos,area_m2,dormitorios,banheiros,vagas,finalidade,publicado_em,fotos_origem,localizacao_aproximada";
const mediaPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*\/[a-z0-9-]+\.jpg$/;
let fixture;

function respond(res, status, type, body, headers = {}) {
  res.writeHead(status, { "Content-Type": type, "Cache-Control": "no-store", ...headers });
  res.end(res.req.method === "HEAD" ? undefined : body);
}
function redirect(res, target) {
  res.writeHead(301, { Location: target, "Cache-Control": "public, max-age=300" });
  res.end();
}
function authHeaders(key) {
  return key.startsWith("sb_") ? { apikey: key } : { apikey: key, Authorization: "Bearer " + key };
}
async function rows() {
  if (demo) {
    fixture ||= readFile(join(project, "tests", "fixtures", "catalog.json"), "utf8").then(JSON.parse);
    return model.visible(await fixture);
  }
  if (!configured) throw new Error("Catálogo sem configuração.");
  const rows = [];
  const signal = AbortSignal.timeout(6000);
  for (let offset = 0; ; offset += 200) {
    const query = new URLSearchParams({
      select: baseFields + (schema ? fieldsV2 : ""), status: "in.(" + statuses + ")",
      order: "ordem.asc,created_at.asc,id.asc", limit: "200", offset: String(offset)
    });
    const response = await fetch(supabase + "/rest/v1/imoveis?" + query, { headers: authHeaders(anon), signal });
    if (!response.ok) throw new Error("Catálogo indisponível.");
    const page = await response.json();
    if (!Array.isArray(page)) throw new Error("Formato de catálogo inválido.");
    rows.push(...page);
    if (page.length < 200) return model.visible(rows);
  }
}
function rewriteLinks(html) {
  return html.replace(/href="index\.html"/g, 'href="./"')
    .replace(/href="(imoveis|sobre|contato)\.html([?#"])/g, 'href="$1$2')
    .replace(/action="imoveis\.html"/g, 'action="imoveis"')
    .replace("<body>", '<body data-routes="clean">')
    .replace("<head>", '<head>\n  <base href="/">');
}
function seo(html, url, title, description, image) {
  return html.replace(/<title>[^<]*<\/title>/, () => "<title>" + view.esc(title) + "</title>")
    .replace(/(<link rel="canonical" href=")[^"]+/, (_, opening) => opening + view.esc(url))
    .replace(/(<meta (?:name="description"|property="og:description") content=")[^"]+/, (_, opening) => opening + view.esc(description))
    .replace(/(<meta property="og:description" content=")[^"]+/, (_, opening) => opening + view.esc(description))
    .replace(/(<meta property="og:title" content=")[^"]+/, (_, opening) => opening + view.esc(title))
    .replace(/(<meta property="og:url" content=")[^"]+/, (_, opening) => opening + view.esc(url))
    .replace(/(<meta property="og:image" content=")[^"]+/, (_, opening) => opening + view.esc(image || origin + "/assets/compartilhar.jpg"));
}
function brokerData() {
  return {
    "@context": "https://schema.org", "@type": "RealEstateAgent", name: "Du Corretor Imóveis Ltda", url: origin,
    telephone: "+55 33 99999-4632", address: {
      "@type": "PostalAddress", streetAddress: "Av. Pedro Abrantes, 431", addressLocality: "Malacacheta",
      addressRegion: "MG", addressCountry: "BR"
    }
  };
}
function documentData(html, entries, listing = false) {
  const id = listing ? ' id="catalog-data"' : "";
  return html.replace("</main>", () => '<script' + id + ' type="application/json">' + safe(entries) + "</script></main>");
}
function structured(html, data) {
  return html.replace("</head>", () => '<script type="application/ld+json">' + safe(data) + "</script></head>");
}
async function page(path, url) {
  const isDetail = path.startsWith("/imoveis/");
  const filename = isDetail ? "imovel.html" : cleanRoutes[path];
  let html = rewriteLinks(await readFile(join(project, filename), "utf8"));
  const canonical = origin + path;
  const title = html.match(/<title>([^<]*)<\/title>/)?.[1] || "Du Corretor Imóveis";
  const description = html.match(/<meta name="description" content="([^"]*)"/)?.[1] || "";
  html = seo(html, canonical, title, description);
  if (path === "/") html = structured(html, brokerData());
  if (!isDetail && path !== "/" && path !== "/imoveis") return { html, status: 200 };
  let catalog;
  try {
    catalog = await rows();
  } catch {
    if (!isDetail) return { html, status: 503 };
    return { status: 503, html: html.replace('id="detalhe"></div>', 'id="detalhe" data-unavailable="true"><h1>Imóvel temporariamente indisponível</h1><p>O catálogo está fora do ar. Tente novamente em instantes.</p><a class="btn btn-outline" href="imoveis">Ver catálogo</a></div>') };
  }
  if (isDetail) {
    const id = path.slice("/imoveis/".length);
    const listing = catalog.find(row => row.id === id);
    if (!listing) {
      return { status: 404, html: html.replace('id="detalhe"></div>', 'id="detalhe" data-unavailable="true"><h1>Imóvel não encontrado</h1><p>O anúncio pode ter saído do catálogo.</p><a class="btn btn-outline" href="imoveis">Ver imóveis disponíveis</a></div>') };
    }
    const realImage = view.photos(listing).find(photo => photo.type === "real");
    const description = String(listing.resumo || listing.descricao || view.location(listing)).replace(/\s+/g, " ").trim().slice(0, 160);
    html = seo(html, canonical, listing.titulo + " | Du Corretor Imóveis", description,
      realImage && new URL(realImage.url, origin).href);
    html = structured(html, {
      "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [
        { "@type": "ListItem", position: 1, name: "Início", item: origin + "/" },
        { "@type": "ListItem", position: 2, name: "Imóveis", item: origin + "/imoveis" },
        { "@type": "ListItem", position: 3, name: listing.titulo, item: canonical }
      ]
    });
    html = html.replace('id="detalhe"></div>', () => 'id="detalhe">' + view.detail(listing, catalog, canonical, true) + "</div>");
    return { status: 200, html: documentData(html, listing, true), noindex: listing.status !== "publicado" };
  }
  const selected = path === "/imoveis" ? model.filter(catalog, url.searchParams) : catalog.filter(im => im.status === "publicado" && im.destaque).slice(0, 6);
  const rendered = selected.slice(0, 12).map(im => view.card(im, { clean: true })).join("");
  const id = path === "/" ? "destaques" : "catalogo";
  html = html.replace('id="' + id + '"></div>', () => 'id="' + id + '">' + rendered + '</div>');
  return { status: 200, html: documentData(html, catalog, true) };
}
async function media(res, path) {
  const key = path.slice("/media/".length);
  if (!privateMedia || !mediaPattern.test(key)) return respond(res, 404, "text/plain", "Foto não encontrada.");
  const search = new URLSearchParams({
    select: "id", status: "in.(" + statuses + ")", fotos: "cs." + JSON.stringify(["du-media:" + key]), limit: "1"
  });
  const signal = AbortSignal.timeout(6000);
  const lookup = await fetch(supabase + "/rest/v1/imoveis?" + search, { headers: authHeaders(anon), signal });
  if (!lookup.ok) return respond(res, 503, "text/plain", "Foto temporariamente indisponível.");
  if (!(await lookup.json()).length) return respond(res, 404, "text/plain", "Foto não encontrada.");
  const response = await fetch(supabase + "/storage/v1/object/authenticated/fotos-imoveis-v2/" + key,
    { headers: authHeaders(serviceKey), signal });
  if (!response.ok) return respond(res, response.status === 404 ? 404 : 503, "text/plain", "Foto indisponível.");
  return respond(res, 200, "image/jpeg", Buffer.from(await response.arrayBuffer()), { "Cache-Control": "private, no-store" });
}
function headers(res) {
  const connect = configured ? " " + supabase : "";
  res.setHeader("Content-Security-Policy", "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' https: data: blob:; connect-src 'self'" + connect + "; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self' https://wa.me");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  if (origin.startsWith("https:")) res.setHeader("Strict-Transport-Security", "max-age=31536000");
  if (demo) res.setHeader("X-Robots-Tag", "noindex, nofollow");
}
const server = http.createServer(async (req, res) => {
  headers(res);
  if (!["GET", "HEAD"].includes(req.method)) return respond(res, 405, "text/plain", "Método indisponível.", { Allow: "GET, HEAD" });
  try {
    const url = new URL(req.url, origin);
    const path = url.pathname.replace(/^\/du-corretor-imoveis-ltda(?=\/|$)/, "") || "/";
    if (path === "/imovel.html") {
      const id = url.searchParams.get("id") || "";
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) return respond(res, 404, "text/plain; charset=utf-8", "Imóvel não encontrado.");
      return redirect(res, "/imoveis/" + encodeURIComponent(id));
    }
    if (Object.hasOwn(legacy, path)) return redirect(res, legacy[path] + url.search);
    if (path === "/admin/" || path === "/admin/index.html") {
      res.setHeader("X-Robots-Tag", "noindex, nofollow");
      return respond(res, 200, types[".html"], await readFile(join(project, "admin", "index.html")));
    }
    if (path === "/assets/config.js") {
      const config = { SUPABASE_URL: supabase, SUPABASE_ANON_KEY: anon, PUBLIC_ENDPOINT: "/api/catalog",
        V2_SCHEMA: schema, PRIVATE_MEDIA: privateMedia, DEMO: demo };
      return respond(res, 200, types[".js"], "window.DU_CONFIG=" + safe(config) + ";");
    }
    if (path === "/api/catalog") {
      try { return respond(res, 200, "application/json; charset=utf-8", JSON.stringify(await rows())); }
      catch { return respond(res, 503, "application/json", '{"erro":"catalogo_indisponivel"}', { "Retry-After": "30" }); }
    }
    if (path === "/api/demo-admin" && demo) {
      await rows();
      return respond(res, 200, "application/json; charset=utf-8", JSON.stringify(await fixture));
    }
    if (demo && /^\/assets\/fixture-ilustrativa-[ab]\.svg$/.test(path)) {
      return respond(res, 200, types[".svg"], await readFile(join(project, "tests", "fixtures", path.split("/").pop())));
    }
    if (path.startsWith("/media/")) return await media(res, path);
    if (path === "/sitemap.xml") {
      if (demo) return respond(res, 404, "text/plain", "Sitemap indisponível na demonstração.");
      const listings = (await rows()).filter(im => im.status === "publicado");
      const urls = [...Object.keys(cleanRoutes), ...listings.map(im => "/imoveis/" + encodeURIComponent(im.id))];
      const xml = '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
        urls.map(item => "<url><loc>" + view.esc(origin + item) + "</loc></url>").join("") + "</urlset>";
      return respond(res, 200, "application/xml; charset=utf-8", xml);
    }
    if (path === "/robots.txt") return respond(res, 200, "text/plain", demo ? "User-agent: *\nDisallow: /" :
      "User-agent: *\nDisallow: /admin/\nSitemap: " + origin + "/sitemap.xml\n");
    if (/^\/assets\/[a-z0-9-]+\.(?:js|css|svg|jpg|webp|avif|png)$/i.test(path)) {
      const body = await readFile(join(project, path.slice(1)));
      return respond(res, 200, types[extname(path)], body, { "Cache-Control": "public, max-age=3600" });
    }
    if (Object.hasOwn(cleanRoutes, path) || /^\/imoveis\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(path)) {
      const result = await page(path, url);
      const extra = result.status === 503 ? { "Retry-After": "30" } : {};
      if (result.noindex) extra["X-Robots-Tag"] = "noindex, follow";
      return respond(res, result.status, types[".html"], result.html, extra);
    }
    return respond(res, 404, "text/plain; charset=utf-8", "Página não encontrada.");
  } catch (error) {
    if (error.code === "ENOENT") return respond(res, 404, "text/plain; charset=utf-8", "Arquivo não encontrado.");
    return respond(res, 503, "text/plain; charset=utf-8", "Serviço temporariamente indisponível.", { "Retry-After": "30" });
  }
});
server.listen(port, host, () => process.stdout.write("Du Corretor em http://" + host + ":" + server.address().port + "\n"));
