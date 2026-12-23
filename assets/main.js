/* Public routes. The Supabase catalogue is the only production data source. */
(() => {
  "use strict";
  const model = window.DuCatalog;
  const view = window.DuProperty;
  const byId = id => document.getElementById(id);
  const clean = document.body.dataset.routes === "clean";
  const catalogUrl = clean ? "imoveis" : "imoveis.html";
  const menu = document.querySelector(".menu-btn");
  const mobileNav = byId("menu-mobile");
  if (menu && mobileNav) {
    const label = menu.querySelector(".menu-label");
    const toggle = open => {
      menu.setAttribute("aria-expanded", String(open));
      mobileNav.hidden = !open;
      label.textContent = open ? "Fechar" : "Menu";
    };
    menu.addEventListener("click", () => toggle(mobileNav.hidden));
    document.addEventListener("pointerdown", event => {
      if (!mobileNav.hidden && !menu.contains(event.target) && !mobileNav.contains(event.target)) toggle(false);
    });
    mobileNav.addEventListener("focusout", event => {
      if (event.relatedTarget && !mobileNav.contains(event.relatedTarget) && event.relatedTarget !== menu) toggle(false);
    });
    window.matchMedia("(min-width: 850px)").addEventListener("change", event => {
      if (event.matches) toggle(false);
    });
    document.addEventListener("keydown", event => {
      if (event.key === "Escape" && !mobileNav.hidden) {
        toggle(false);
        menu.focus();
      }
    });
  }
  if (byId("ano")) byId("ano").textContent = new Date().getFullYear();
  document.addEventListener("error", event => {
    const img = event.target;
    const media = img instanceof HTMLImageElement && img.closest(".property-image");
    if (!media) return;
    if (img.dataset.fallback) {
      const replacement = img.dataset.fallback;
      delete img.dataset.fallback;
      img.removeAttribute("srcset");
      img.removeAttribute("sizes");
      img.alt = "Exemplo ilustrativo da categoria do imóvel";
      media.querySelector(".media-note").hidden = false;
      media.querySelector(".media-note").textContent = "Imagem ilustrativa · exemplo da categoria";
      img.src = replacement;
      return;
    }
    img.hidden = true;
    media.querySelector(".media-empty").hidden = false;
    const label = media.querySelector(".media-note");
    if (label) label.hidden = true;
  }, true);

  function catalogLink(params = {}) {
    const query = new URLSearchParams(params).toString();
    return catalogUrl + (query ? "?" + query : "");
  }
  function cards(rows, eager = false) {
    return rows.map((im, index) => view.card(im, { clean, eager: index === 0 && eager })).join("");
  }
  function state(message, role = "status", action = "") {
    return '<div class="empty-state" role="' + role + '"><p>' + view.esc(message) + '</p>' + action + '</div>';
  }
  async function getListings() {
    const abort = new AbortController();
    const timeout = setTimeout(() => abort.abort(), 6000);
    try {
      const endpoint = window.DU_CONFIG?.PUBLIC_ENDPOINT;
      let rows;
      if (endpoint) {
        const response = await fetch(endpoint, { signal: abort.signal, cache: "no-store" });
        if (!response.ok) throw new Error("Catálogo indisponível.");
        rows = await response.json();
      } else {
        if (!window.DuSupabase?.isConfigured()) throw new Error("Catálogo sem configuração.");
        rows = await window.DuSupabase.listPublic(abort.signal);
      }
      if (!Array.isArray(rows)) throw new Error("Resposta de catálogo inválida.");
      return model.visible(rows);
    } finally {
      clearTimeout(timeout);
    }
  }
  function fillSelect(select, labels, active, empty) {
    const choices = Array.isArray(labels) ? labels.map(label => [label, label]) : Object.entries(labels);
    const values = [["", empty], ...choices];
    if (active && !values.some(([key]) => key === active)) values.push([active, active]);
    select.replaceChildren(...values.map(([value, text]) => new Option(text, value)));
    select.value = active || "";
  }
  function bindHomePrice(rows) {
    const topPrice = rows.reduce((highest, im) => Math.max(highest, model.priceCents(im) ?? 0), 0) / 100;
    if (topPrice <= 0) return;
    const desired = Math.max(1000, topPrice / 60);
    const magnitude = 10 ** Math.floor(Math.log10(desired));
    const step = magnitude * [1, 2, 5, 10].find(unit => unit * magnitude >= desired);
    const ceiling = Math.ceil(topPrice / step) * step + step;
    const slider = byId("home-price-range");
    const field = byId("home-max");
    const output = byId("home-price-value");
    const currency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
    slider.step = String(step);
    slider.max = String(ceiling);
    slider.value = slider.max;
    slider.disabled = false;
    byId("home-price").hidden = false;
    function sync() {
      const unlimited = slider.valueAsNumber === ceiling;
      field.disabled = unlimited;
      field.value = unlimited ? "" : slider.value;
      output.value = unlimited ? "Sem limite" : currency.format(slider.valueAsNumber);
      slider.setAttribute("aria-valuetext", output.value);
      slider.style.setProperty("--price-progress", (100 * slider.valueAsNumber / ceiling) + "%");
    }
    slider.addEventListener("input", sync);
    window.addEventListener("pageshow", sync);
    sync();
  }
  function mountHome(rows) {
    const active = rows.filter(im => im.status === "publicado");
    const featured = active.filter(im => im.destaque).slice(0, 6);
    const chosen = featured.length ? featured : active.slice(0, 3);
    byId("destaques").innerHTML = chosen.length ? cards(chosen) : state("Ainda não há imóveis disponíveis no catálogo.");
    if (!featured.length && chosen.length) byId("home-results-title").textContent = "Imóveis disponíveis";
    const cities = model.options(active, "cidade");
    const districts = model.options(active, "bairro");
    fillSelect(byId("home-cidade"), cities, "", "Todas as cidades");
    for (const [id, values, key] of [["cidades-home-lista", cities, "cidade"], ["bairros-home-lista", districts, "bairro"]]) {
      byId(id).innerHTML = values.slice(0, 8).map(value =>
        '<a class="region-link" href="' + view.esc(catalogLink({ [key]: value })) + '">' +
        '<span>' + view.esc(value) + '</span><span aria-hidden="true">↗</span></a>').join("");
      byId(id).parentElement.hidden = !values.length;
    }
    bindHomePrice(active);
  }
  function mountCatalog(rows) {
    const active = rows.filter(im => im.status === "publicado");
    const form = byId("catalog-form");
    const catalog = byId("catalogo");
    const selected = byId("active-filters");
    const controls = Object.fromEntries(model.filterKeys.map(key => [key, form.elements.namedItem(key)]));
    const labels = { q: "Busca", cidade: "Cidade", bairro: "Bairro", categoria: "Tipo", min: "Preço mínimo", max: "Preço máximo",
      area: "Área mínima (m²)", quartos: "Dormitórios", banheiros: "Banheiros", vagas: "Vagas", finalidade: "Finalidade", ordem: "Ordem" };
    const purposes = { venda: "Venda", locacao: "Locação" };
    const orders = { novos: "Mais recentes", menor: "Menor preço", maior: "Maior preço" };
    let params;
    let limit;
    function render() {
      const results = model.filter(active, params);
      byId("catalogo-count").textContent = results.length + (results.length === 1 ? " imóvel encontrado" : " imóveis encontrados");
      const hasFilters = [...params.keys()].some(key => model.filterKeys.includes(key) && key !== "ordem");
      catalog.innerHTML = results.length ? cards(results.slice(0, limit), true) :
        state(active.length ? "Nenhum imóvel corresponde a esses filtros." : "Ainda não há imóveis disponíveis no catálogo.",
          "status", hasFilters ? '<button type="button" class="btn btn-outline" data-clear>Limpar filtros</button>' : "");
      const more = byId("more-results");
      more.hidden = results.length <= limit;
      selected.innerHTML = model.filterKeys.filter(key => params.has(key)).map(key => {
        const value = params.get(key);
        const text = key === "categoria" ? model.categories[value] : key === "ordem" ? orders[value] : key === "finalidade" ? purposes[value] : value;
        return '<button type="button" class="filter-chip" data-remove="' + key + '">' + view.esc(labels[key] + " · " + (text || value)) +
          '<span aria-hidden="true">×</span><span class="sr-only"> Remover filtro</span></button>';
      }).join("");
      byId("clear-filters").hidden = !params.size;
    }
    function syncForm() {
      const city = params.get("cidade") || "";
      fillSelect(controls.cidade, model.options(active, "cidade"), city, "Todas");
      fillSelect(controls.bairro, model.options(active, "bairro", city), params.get("bairro"), "Todos");
      fillSelect(controls.categoria, model.categories, params.get("categoria"), "Todos");
      fillSelect(controls.finalidade, purposes, params.get("finalidade"), "Todas");
      fillSelect(controls.ordem, orders, params.get("ordem"), "Destaques");
      for (const key of ["q", "min", "max", "area", "quartos", "banheiros", "vagas"]) controls[key].value = params.get(key) || "";
      const category = params.get("categoria");
      const categoryRows = category ? active.filter(im => im.categoria === category) : active;
      for (const [key, exists] of [
        ["min", categoryRows.some(im => model.priceCents(im) !== null)],
        ["max", categoryRows.some(im => model.priceCents(im) !== null)],
        ["area", categoryRows.some(im => model.measurement(im) !== null)],
        ["quartos", category !== "lotes" && categoryRows.some(im => model.count(im, "dormitorios") !== null)],
        ["banheiros", category !== "lotes" && categoryRows.some(im => model.count(im, "banheiros") !== null)],
        ["vagas", category !== "lotes" && categoryRows.some(im => model.count(im, "vagas") !== null)],
        ["finalidade", categoryRows.some(im => im.finalidade)]
      ]) {
        const hidden = !exists && !params.has(key);
        controls[key].closest("label").hidden = hidden;
        controls[key].disabled = hidden;
      }
      byId("advanced-filters").hidden = ![...byId("advanced-filters").querySelectorAll("label")].some(label => !label.hidden);
    }
    function readUrl() {
      const current = new URLSearchParams(location.search);
      params = new URLSearchParams(model.filterKeys.flatMap(key => current.get(key)?.trim()
        && !(key === "categoria" && current.get(key) === "todos") ? [[key, current.get(key).trim()]] : []));
      limit = 12;
      syncForm();
      render();
    }
    function apply(next) {
      const query = next.toString();
      const target = location.pathname + (query ? "?" + query : "");
      if (target !== location.pathname + location.search) history.pushState(null, "", target);
      readUrl();
    }
    form.addEventListener("submit", event => {
      event.preventDefault();
      const min = model.number(controls.min.value);
      const max = model.number(controls.max.value);
      const invalid = min !== null && max !== null && max < min;
      controls.max.setCustomValidity(invalid ? "O preço máximo deve ser maior ou igual ao mínimo." : "");
      if (invalid) return controls.max.reportValidity();
      apply(new URLSearchParams([...new FormData(form)].filter(([, value]) => value.trim())));
    });
    controls.max.addEventListener("input", () => controls.max.setCustomValidity(""));
    controls.min.addEventListener("input", () => controls.max.setCustomValidity(""));
    controls.cidade.addEventListener("change", () => fillSelect(controls.bairro, model.options(active, "bairro", controls.cidade.value), "", "Todos"));
    form.addEventListener("reset", event => {
      event.preventDefault();
      apply(new URLSearchParams());
      controls.q.focus();
    });
    catalog.addEventListener("click", event => {
      if (event.target.closest("[data-clear]")) {
        apply(new URLSearchParams());
        controls.q.focus();
      }
    });
    selected.addEventListener("click", event => {
      const chip = event.target.closest("[data-remove]");
      if (!chip) return;
      const next = new URLSearchParams(params);
      next.delete(chip.dataset.remove);
      if (chip.dataset.remove === "cidade") next.delete("bairro");
      apply(next);
      (controls[chip.dataset.remove].disabled ? controls.q : controls[chip.dataset.remove]).focus();
    });
    byId("more-results").addEventListener("click", () => {
      const previous = limit;
      limit += 12;
      render();
      catalog.querySelectorAll(".property-link")[previous]?.focus();
    });
    window.addEventListener("popstate", readUrl);
    form.hidden = false;
    readUrl();
  }
  function bindDetail(detail, im, url) {
    const gallery = detail.querySelector("[data-gallery]");
    const photos = view.displayPhotos(im);
    if (photos.length) {
      let index = 0;
      let startX;
      const stage = gallery.querySelector(".gallery-stage");
      const dialog = gallery.querySelector("dialog");
      const zoom = gallery.querySelector("[data-zoom]");
      const update = next => {
        index = (next + photos.length) % photos.length;
        stage.querySelector(".property-image").outerHTML = view.image(photos[index], im, { kind: "detail", eager: true });
        dialog.querySelector("[data-dialog-image]").innerHTML = view.image(photos[index], im, { kind: "zoom", eager: true });
        gallery.querySelector(".gallery-count").textContent = (index + 1) + " de " + photos.length;
        gallery.querySelectorAll("[data-index]").forEach(button => button.setAttribute("aria-current", String(Number(button.dataset.index) === index)));
      };
      gallery.addEventListener("click", event => {
        const button = event.target.closest("button");
        if (!button) return;
        if (button.hasAttribute("data-index")) update(Number(button.dataset.index));
        if (button.hasAttribute("data-step")) update(index + Number(button.dataset.step));
        if (button === zoom) {
          update(index);
          dialog.showModal();
          dialog.querySelector("[data-close]").focus();
        }
        if (button.hasAttribute("data-close")) dialog.close();
      });
      dialog.addEventListener("close", () => zoom.focus());
      gallery.addEventListener("keydown", event => {
        if (photos.length < 2 || !["ArrowLeft", "ArrowRight"].includes(event.key)) return;
        event.preventDefault();
        update(index + (event.key === "ArrowRight" ? 1 : -1));
      });
      for (const element of [stage, dialog.querySelector("[data-dialog-image]")]) {
        element.addEventListener("touchstart", event => { startX = event.changedTouches[0].clientX; }, { passive: true });
        element.addEventListener("touchend", event => {
          const distance = event.changedTouches[0].clientX - startX;
          if (photos.length > 1 && Math.abs(distance) > 50) update(index + (distance < 0 ? 1 : -1));
        }, { passive: true });
      }
    }
    detail.querySelector("[data-share]").addEventListener("click", async () => {
      const output = detail.querySelector("[data-share-status]");
      try {
        if (navigator.share) await navigator.share({ title: im.titulo, url });
        else {
          await navigator.clipboard.writeText(url);
          output.textContent = "Link copiado.";
        }
      } catch (error) {
        if (error.name !== "AbortError") output.textContent = "Use o endereço desta página para compartilhar.";
      }
    });
    const previous = document.referrer ? new URL(document.referrer) : null;
    if (previous?.origin === location.origin && /\/imoveis(?:\.html)?$/.test(previous.pathname)) {
      byId("back-catalog").href = previous.href;
    }
  }
  function mountDetail(rows) {
    const detail = byId("detalhe");
    const id = detail.dataset.id || new URLSearchParams(location.search).get("id");
    const im = rows.find(row => row.id === id);
    if (!im) {
      detail.innerHTML = '<h1>Imóvel não encontrado</h1>' + state("O anúncio pode ter saído do catálogo.",
        "status", '<a class="btn btn-outline" href="' + catalogUrl + '">Ver imóveis disponíveis</a>');
      return;
    }
    const url = new URL(view.detailLink(im, clean), document.baseURI).href;
    document.title = im.titulo + " | Du Corretor Imóveis";
    detail.innerHTML = view.detail(im, rows, url, clean);
    bindDetail(detail, im, url);
  }
  const target = byId("destaques") || byId("catalogo") || byId("detalhe");
  if (target) {
    const snapshot = byId("catalog-data");
    async function load() {
      target.innerHTML = state("Carregando imóveis…");
      try {
        const rows = await getListings();
        if (byId("destaques")) mountHome(rows);
        if (byId("catalogo")) mountCatalog(rows);
        if (byId("detalhe")) mountDetail(rows);
      } catch {
        target.innerHTML = state("Não foi possível carregar os imóveis agora.", "alert",
          '<button type="button" class="btn btn-outline" data-retry>Tentar novamente</button>');
        target.querySelector("[data-retry]").addEventListener("click", load, { once: true });
      }
    }
    if (snapshot) {
      const data = JSON.parse(snapshot.textContent);
      if (byId("destaques")) mountHome(data);
      if (byId("catalogo")) mountCatalog(data);
      if (byId("detalhe")) bindDetail(target, data, new URL(view.detailLink(data, clean), document.baseURI).href);
    } else if (!target.dataset.unavailable) load();
  }
  const assessment = byId("form-avaliacao");
  if (assessment) {
    assessment.addEventListener("submit", event => {
      event.preventDefault();
      const values = Object.fromEntries(new FormData(assessment));
      const digits = values.whatsapp.replace(/\D/g, "");
      const tel = byId("f-whats");
      if (!values.nome.trim() || !values.cidade.trim()) {
        const field = !values.nome.trim() ? byId("f-nome") : assessment.elements.cidade;
        field.setCustomValidity("Preencha este campo.");
        field.reportValidity();
        return;
      }
      if (values.whatsapp.trim() && (!/^[\d+\s().-]+$/.test(values.whatsapp) || !/^(?:55)?\d{10,11}$/.test(digits))) {
        tel.setCustomValidity("Informe um telefone com DDD.");
        tel.reportValidity();
        return;
      }
      const message = "Olá! Meu nome é " + values.nome.trim() + ". Gostaria de solicitar uma avaliação de " +
        values.tipo + " em " + values.cidade.trim() + (values.bairro.trim() ? ", bairro " + values.bairro.trim() : "") +
        (digits ? ". Meu WhatsApp: " + values.whatsapp.trim() : "") + ".";
      const url = view.whats(message);
      const fallback = byId("assessment-link");
      fallback.href = url;
      fallback.hidden = false;
      window.open(url, "_blank", "noopener");
    });
    assessment.addEventListener("input", event => event.target.setCustomValidity?.(""));
  }
})();
