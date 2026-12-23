/* Shared HTML presentation for cards, admin preview and indexable listing pages. */
(function (root) {
  "use strict";
  const model = typeof module === "object" ? require("./catalog.js") : root.DuCatalog;
  const illustrationFiles = new Map([
    ["casas", "casa"], ["lotes", "lote"], ["chacaras", "chacara"], ["comercial", "comercial"]
  ]);
  function esc(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
  }
  function mediaUrl(source, preview = false) {
    const value = String(source || "");
    if (/^du-media:[a-z0-9]+(?:-[a-z0-9]+)*\/[a-z0-9-]+\.jpg$/.test(value)) return "/media/" + value.slice("du-media:".length);
    if (/^(?:\.\.\/|\/)?assets\/[\w/-]+\.(?:jpg|jpeg|png|webp|avif|svg)$/i.test(value)) return value;
    if (preview && /^(?:blob:|data:image\/jpeg;base64,)/i.test(value)) return value;
    try {
      const url = new URL(value);
      return url.protocol === "https:" && !url.username && !url.password ? url.href : "";
    } catch {
      return "";
    }
  }
  function photos(im, preview = false) {
    return (Array.isArray(im.fotos) ? im.fotos : []).map((item, index) => {
      const url = mediaUrl(item, preview);
      if (!url) return null;
      const origin = im.fotos_origem?.[index];
      const stock = /(?:^|\.)unsplash\.com$/i.test(new URL(url, "https://local.invalid").hostname);
      const type = stock || origin === "ilustrativa" ? "ilustrativa" : origin === "real" ? "real" : "pendente";
      return { url, type, label: type === "ilustrativa" ? "Imagem ilustrativa" : type === "pendente" ? "Autenticidade a confirmar" : "" };
    }).filter(Boolean);
  }
  function illustration(im) {
    return {
      url: "assets/ilustrativa-" + (illustrationFiles.get(im.categoria) || "casa") + ".webp",
      type: "ilustrativa",
      label: "Imagem ilustrativa · exemplo da categoria",
      demo: true
    };
  }
  function displayPhotos(im, preview = false) {
    const stored = photos(im, preview);
    return stored.length || preview ? stored : [illustration(im)];
  }
  function image(photo, im, options = {}) {
    const kind = options.kind || "card";
    const alt = photo?.type === "real" ? "Foto de " + im.titulo : photo?.label;
    const fallback = photo && !photo.demo && !options.preview ? illustration(im).url : "";
    let responsive = "";
    if (photo && kind !== "zoom" && /^https:\/\/images\.unsplash\.com\//i.test(photo.url)) {
      const variants = [400, 800, 1200].map(width => {
        const url = new URL(photo.url);
        url.searchParams.set("w", width);
        url.searchParams.set("auto", "format");
        return url.href + " " + width + "w";
      });
      const sizes = kind === "card" ? "(max-width: 620px) 100vw, (max-width: 1050px) 50vw, 420px"
        : "(max-width: 849px) 100vw, 840px";
      responsive = ' srcset="' + esc(variants.join(", ")) + '" sizes="' + sizes + '"';
    }
    return '<div class="property-image property-image-' + kind + '">' +
      (photo ? '<img src="' + esc(photo.url) + '" alt="' + esc(alt) + '" width="800" height="600"' + responsive +
        (fallback ? ' data-fallback="' + esc(fallback) + '"' : '') +
        (options.eager ? ' fetchpriority="high"' : ' loading="lazy"') + ' decoding="async">' : "") +
      '<span class="media-empty"' + (photo ? " hidden" : "") + '>Foto indisponível</span>' +
      (photo?.label || fallback ? '<span class="media-note"' + (!photo?.label ? ' hidden' : '') + '>' + esc(photo?.label) + '</span>' : '') + '</div>';
  }
  function location(im) {
    return [im.bairro, im.cidade].filter(Boolean).join(" · ");
  }
  function detailLink(im, clean = false) {
    return clean ? "imoveis/" + encodeURIComponent(im.id) : "imovel.html?id=" + encodeURIComponent(im.id);
  }
  function card(im, options = {}) {
    const type = model.categories[im.categoria] || "";
    const labels = Object.entries(im.specs || {}).filter(([, value]) => String(value || "").trim()).slice(0, 3);
    const title = im.titulo || "Título do imóvel";
    const link = detailLink(im, options.clean);
    return '<article class="property-card listing">' + image(displayPhotos(im, options.preview)[0], im, options) +
      '<div class="property-card-body"><div class="property-card-top"><p>' + esc(type) + '</p>' +
      (im.status && im.status !== "publicado" ? '<span class="property-status">' + esc(model.statuses[im.status] || im.status) + '</span>' : '') +
      '</div><p class="property-price">' + esc(model.price(im)) + '</p><h3>' +
      (options.preview ? esc(title) : '<a class="property-link" href="' + esc(link) + '">' + esc(title) + '</a>') +
      '</h3><p class="property-location">' + esc(location(im) || "Localização") + '</p>' +
      (labels.length ? '<ul class="property-facts">' + labels.map(([key, value]) => '<li><strong>' + esc(value) + '</strong> ' + esc(key) + '</li>').join("") + '</ul>' : '') +
      (options.preview ? '' : '<span class="property-more" aria-hidden="true">Ver detalhes ↗</span>') +
      '</div></article>';
  }
  function whats(message) {
    return "https://wa.me/5533991927644?text=" + encodeURIComponent(message);
  }
  function detail(im, rows, url, clean = false) {
    const gallery = displayPhotos(im);
    const current = gallery[0];
    const available = im.status === "publicado";
    const place = location(im);
    const information = "Olá! Gostaria de mais informações sobre " + im.titulo + " (" + im.id + "), " + place + ". " + url;
    const visit = "Olá! Gostaria de solicitar uma visita a " + im.titulo + " (" + im.id + "), " + place + ". Quais horários vocês têm disponíveis? " + url;
    const related = model.similar(rows, im);
    const specs = Object.entries(im.specs || {});
    const typed = [
      ["Área", model.number(im.area_m2) === null ? null : Number(im.area_m2).toLocaleString("pt-BR") + " m²"],
      ["Dormitórios", model.number(im.dormitorios)], ["Banheiros", model.number(im.banheiros)], ["Vagas", model.number(im.vagas)]
    ];
    for (const [key, value] of typed) {
      if (value !== null && !specs.some(([label]) => model.fold(label) === model.fold(key))) specs.push([key, value]);
    }
    const map = im.localizacao_aproximada === true && place
      ? '<a class="text-link" href="https://www.google.com/maps/search/?api=1&amp;query=' + encodeURIComponent(place) + '" target="_blank" rel="noopener">Ver região aproximada no mapa ↗</a>' : '';
    return '<header class="listing-head"><div><p class="eyebrow">' + esc(model.categories[im.categoria] || "Imóvel") +
      '</p><h1>' + esc(im.titulo) + '</h1><p class="lede">' + esc(place) + '</p></div>' +
      '<button class="btn btn-outline" type="button" data-share>Compartilhar</button></header>' +
      '<div class="detail-layout"><div class="detail-content"><div class="gallery" data-gallery>' +
      '<div class="gallery-stage">' + image(current, im, { kind: "detail", eager: true }) +
      (current ? '<button class="gallery-zoom" type="button" data-zoom>Ampliar foto</button>' : '') +
      (gallery.length > 1 ? '<button class="gallery-prev" type="button" data-step="-1" aria-label="Foto anterior">‹</button><button class="gallery-next" type="button" data-step="1" aria-label="Próxima foto">›</button>' : '') + '</div>' +
      (gallery.length > 1 ? '<div class="gallery-thumbs" aria-label="Fotos do imóvel">' + gallery.map((photo, index) =>
        '<button type="button" data-index="' + index + '" aria-label="Ver foto ' + (index + 1) + '" aria-current="' + (index === 0) + '"><img src="' + esc(photo.url) + '" width="96" height="72" alt="" loading="lazy"></button>').join("") + '</div>' : '') +
      (current ? '<p class="gallery-count" aria-live="polite">1 de ' + gallery.length + '</p><dialog class="photo-dialog" aria-label="Galeria ampliada"><div class="dialog-toolbar">' +
        (gallery.length > 1 ? '<button type="button" data-step="-1">Anterior</button><button type="button" data-step="1">Próxima</button>' : '') +
        '<button type="button" data-close>Fechar</button></div><div data-dialog-image></div></dialog>' : '') +
      '</div>' +
      (im.resumo || im.descricao ? '<section class="detail-section"><h2>Sobre o imóvel</h2>' +
        (im.resumo ? '<p class="lede">' + esc(im.resumo) + '</p>' : '') +
        (im.descricao && im.descricao !== im.resumo ? '<p class="description">' + esc(im.descricao) + '</p>' : '') + '</section>' : '') +
      (specs.length ? '<section class="detail-section"><h2>Ficha do imóvel</h2><dl class="facts-table">' + specs.map(([key, value]) =>
        '<div><dt>' + esc(key) + '</dt><dd>' + esc(value) + '</dd></div>').join("") + '</dl></section>' : '') +
      (map ? '<section class="detail-section"><h2>Localização</h2>' + map + '</section>' : '') + '</div>' +
      '<aside class="detail-contact"><p class="property-status">' + esc(model.statuses[im.status] || "Indisponível") + '</p>' +
      '<p class="property-price">' + esc(model.price(im)) + '</p><p class="muted">Referência ' + esc(im.id) + '</p>' +
      (available ? '<div class="contact-actions"><a class="btn btn-red" href="' + esc(whats(visit)) + '" target="_blank" rel="noopener">Solicitar visita</a>' +
        '<a class="btn btn-outline" href="' + esc(whats(information)) + '" target="_blank" rel="noopener">Pedir informações</a></div>' :
        '<p>Este imóvel está indisponível.</p><a class="btn btn-outline" href="imoveis.html">Ver imóveis disponíveis</a>') +
      '<p class="muted">Du Corretor Imóveis Ltda · CRECI/MG 6799 J</p></aside></div>' +
      '<p data-share-status class="muted" role="status"></p>' +
      (related.length ? '<section class="detail-section"><h2>Imóveis semelhantes</h2><div class="property-grid">' +
        related.map(row => card(row, { clean })).join("") + '</div></section>' : '');
  }
  const api = { esc, photos, displayPhotos, mediaUrl, image, card, detail, detailLink, whats, location };
  if (typeof module === "object") module.exports = api;
  else root.DuProperty = api;
})(globalThis);
