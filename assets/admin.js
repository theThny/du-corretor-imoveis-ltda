/* Painel de imóveis — Du Corretor Imóveis Ltda
   Publica direto no GitHub (theThny/du-corretor-imoveis-ltda, branch main)
   usando o token fine-grained do próprio administrador.
   O token vive só em sessionStorage: nunca no código, nunca em URL/log. */
(function () {
  "use strict";

  var OWNER = "theThny";
  var REPO = "du-corretor-imoveis-ltda";
  var BRANCH = "main";
  var API = "https://api.github.com/repos/" + OWNER + "/" + REPO;
  var TOKEN_KEY = "du_admin_token";
  var MAX_FOTOS = 10;
  var CATEGORIAS = { casas: "Casas", lotes: "Lotes", chacaras: "Chácaras", comercial: "Comercial" };
  var STATUS = { publicado: "Publicado", rascunho: "Rascunho", vendido: "Vendido" };
  var SPEC_SUGESTOES = ["Dormitórios", "Suíte", "Banheiros", "Vagas", "Área construída", "Área do terreno", "Sala", "Cozinha", "Área externa", "Documentação"];

  /* ---------- funções puras (testáveis) ---------- */
  function slugify(texto) {
    return String(texto || "")
      .normalize("NFD").replace(/[̀-ͯ]/g, "")
      .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "")
      .slice(0, 60).replace(/-+$/g, "");
  }
  function idUnico(base, existentes) {
    var slug = slugify(base) || "imovel";
    if (existentes.indexOf(slug) === -1) return slug;
    var n = 2;
    while (existentes.indexOf(slug + "-" + n) !== -1) n++;
    return slug + "-" + n;
  }
  function validarImovel(im, outrosIds) {
    var erros = [];
    if (!im.titulo || !im.titulo.trim()) erros.push("Informe o título.");
    if (!CATEGORIAS[im.categoria]) erros.push("Escolha a categoria.");
    if (!STATUS[im.status]) erros.push("Escolha a situação (publicado, rascunho ou vendido).");
    if (!im.bairro || !im.bairro.trim()) erros.push("Informe o bairro / local.");
    if (!im.cidade || !im.cidade.trim()) erros.push("Informe a cidade.");
    if (!im.resumo || !im.resumo.trim()) erros.push("Escreva um resumo curto.");
    if (!im.fotos || im.fotos.length === 0) erros.push("Adicione pelo menos 1 foto.");
    if (im.fotos && im.fotos.length > MAX_FOTOS) erros.push("O limite é de " + MAX_FOTOS + " fotos por imóvel.");
    if (!im.id || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(im.id)) erros.push("O endereço do imóvel só pode ter letras minúsculas, números e hífen.");
    if (outrosIds && outrosIds.indexOf(im.id) !== -1) erros.push("Já existe um imóvel com esse endereço. Mude o título ou o endereço.");
    return erros;
  }
  /* Monta as entradas da árvore do commit: JSON + fotos novas + exclusões.
     fotoBlobs: [{path, sha}] já enviados; deletedPaths: caminhos a remover. */
  function buildTreeEntries(jsonSha, fotoBlobs, deletedPaths) {
    var entries = [{ path: "assets/imoveis.json", mode: "100644", type: "blob", sha: jsonSha }];
    var vistos = { "assets/imoveis.json": true };
    (fotoBlobs || []).forEach(function (f) {
      if (!vistos[f.path]) { vistos[f.path] = true; entries.push({ path: f.path, mode: "100644", type: "blob", sha: f.sha }); }
    });
    (deletedPaths || []).forEach(function (p) {
      if (!vistos[p]) { vistos[p] = true; entries.push({ path: p, mode: "100644", type: "blob", sha: null }); }
    });
    return entries;
  }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>\"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function safeFoto(src) {
    var s = String(src || "");
    return (/^https?:\/\//i.test(s) || /^assets\//.test(s) || /^data:image\//.test(s) || /^blob:/.test(s)) ? s : "";
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { slugify: slugify, idUnico: idUnico, validarImovel: validarImovel, buildTreeEntries: buildTreeEntries, MAX_FOTOS: MAX_FOTOS };
  }
  if (typeof document === "undefined") return;

  /* ---------- estado ---------- */
  var demo = new URLSearchParams(location.search).get("demo") === "1";
  var token = null;
  var catalogo = [];          // estado atual no painel
  var catalogoBase = "[]";    // JSON como estava no site ao carregar/publicar
  var fotosPendentes = {};    // path -> base64 (fotos novas ainda não publicadas)
  var fotosRemovidas = [];    // paths locais a excluir no próximo commit
  var editandoId = null;      // id do imóvel aberto no editor (null = novo)
  var fotosEditor = [];       // [{src, path|null, base64|null, nova}]
  var idManual = false;

  function $(id) { return document.getElementById(id); }
  function aviso(msg, erro) {
    var el = $("aviso");
    el.innerHTML = msg;
    el.className = "aviso" + (erro ? " erro" : "");
    el.hidden = false;
    el.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
  function esconderAviso() { $("aviso").hidden = true; }

  /* ---------- GitHub API ---------- */
  function gh(path, opts) {
    opts = opts || {};
    return fetch(API + path, {
      method: opts.method || "GET",
      headers: {
        "Authorization": "Bearer " + token,
        "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "Content-Type": "application/json"
      },
      body: opts.body ? JSON.stringify(opts.body) : undefined
    }).then(function (r) {
      return r.text().then(function (txt) {
        var data = null;
        try { data = txt ? JSON.parse(txt) : null; } catch (e) { /* corpo não-JSON */ }
        if (!r.ok) {
          var err = new Error(mensagemErro(r.status, data));
          err.status = r.status;
          throw err;
        }
        return data;
      });
    }, function () {
      throw new Error("Sem conexão com o GitHub. Confira a internet e tente de novo.");
    });
  }
  function mensagemErro(status, data) {
    if (status === 401) return "Token inválido ou vencido. Crie um token novo e entre de novo.";
    if (status === 403) return "O GitHub recusou: o token não tem permissão de escrita neste repositório. Confira se ele foi criado só para theThny/du-corretor-imoveis-ltda com Contents: Read and write.";
    if (status === 404) return "Não encontrei o repositório com esse token. Confira se o token inclui theThny/du-corretor-imoveis-ltda.";
    if (status === 409 || status === 422) return "O site mudou enquanto você editava. Toque em “Recarregar do site”, confira os imóveis e publique de novo.";
    return "O GitHub respondeu com erro " + status + (data && data.message ? " (" + data.message + ")" : "") + ". Tente de novo em instantes.";
  }
  function b64decodeUtf8(b64) {
    var bin = atob(String(b64).replace(/\n/g, ""));
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder("utf-8").decode(bytes);
  }

  function carregarCatalogo() {
    if (demo) {
      return fetch("assets/imoveis.json", { cache: "no-cache" }).then(function (r) { return r.json(); });
    }
    return gh("/contents/assets/imoveis.json?ref=" + BRANCH).then(function (data) {
      return JSON.parse(b64decodeUtf8(data.content));
    });
  }

  /* ---------- login ---------- */
  function mostrarApp() {
    $("view-login").hidden = true;
    $("view-app").hidden = false;
    $("btn-sair").hidden = false;
  }
  function entrar(tok) {
    token = tok;
    return gh("").then(function (repo) {
      if (!repo.permissions || !repo.permissions.push) {
        throw new Error("Essa conta não tem permissão de escrita neste repositório. Peça acesso de colaborador ao dono do site.");
      }
      return carregarCatalogo();
    }).then(function (dados) {
      sessionStorage.setItem(TOKEN_KEY, token);
      catalogo = Array.isArray(dados) ? dados : [];
      catalogoBase = JSON.stringify(catalogo);
      fotosPendentes = {}; fotosRemovidas = [];
      mostrarApp();
      renderLista();
      novoImovel();
      atualizarBarraPublicacao();
      aviso("Você entrou. São <strong>" + catalogo.length + " imóveis</strong> no catálogo. Edite à esquerda ou crie um novo.");
    });
  }
  $("form-login").addEventListener("submit", function (e) {
    e.preventDefault();
    var tok = $("token").value.trim();
    if (!tok) return;
    $("btn-entrar").disabled = true;
    $("btn-entrar").textContent = "Conferindo o token…";
    $("login-erro").textContent = "";
    entrar(tok).catch(function (err) {
      token = null;
      sessionStorage.removeItem(TOKEN_KEY);
      $("login-erro").textContent = err.message;
    }).finally(function () {
      $("btn-entrar").disabled = false;
      $("btn-entrar").textContent = "Entrar no painel";
    });
  });
  $("btn-sair").addEventListener("click", function () {
    if (temPendencias() && !confirm("Há alterações ainda não publicadas. Sair mesmo assim e perder essas alterações?")) return;
    sessionStorage.removeItem(TOKEN_KEY);
    token = null; catalogo = []; fotosPendentes = {}; fotosRemovidas = [];
    $("token").value = "";
    $("view-app").hidden = true;
    $("view-login").hidden = false;
    $("btn-sair").hidden = true;
    aviso("Você saiu. O token foi apagado desta aba.");
  });

  /* ---------- lista ---------- */
  function renderLista() {
    var busca = $("busca").value.trim().toLowerCase();
    var filtro = $("filtro-status").value;
    var lista = catalogo.filter(function (im) {
      if (filtro !== "todos" && im.status !== filtro) return false;
      if (!busca) return true;
      return (im.titulo + " " + im.bairro + " " + im.cidade).toLowerCase().indexOf(busca) !== -1;
    });
    $("list-count").textContent = "· " + catalogo.length + " no total";
    $("lista").innerHTML = lista.length ? lista.map(function (im) {
      var foto = safeFoto((im.fotos || [])[0]);
      return '<button type="button" class="item-row" data-id="' + esc(im.id) + '" aria-current="' + (im.id === editandoId) + '">' +
        (foto ? '<img src="' + esc(foto) + '" alt="">' : "<span></span>") +
        '<span><span class="t">' + esc(im.titulo) + '</span>' +
        '<span class="m" style="display:block">' + esc(im.bairro) + " · " + esc(im.cidade) + " · " + esc(im.preco || "Consulte") + "</span>" +
        '<span class="tag tag-' + esc(im.status) + '">' + esc(STATUS[im.status] || im.status) + "</span>" +
        (im.destaque ? ' <span class="tag tag-destaque">Destaque</span>' : "") +
        "</span></button>";
    }).join("") : '<p class="empty">Nenhum imóvel encontrado com esse filtro.</p>';
    $("lista").querySelectorAll(".item-row").forEach(function (b) {
      b.addEventListener("click", function () { abrirImovel(b.dataset.id); });
    });
  }
  $("busca").addEventListener("input", renderLista);
  $("filtro-status").addEventListener("change", renderLista);

  /* ---------- editor ---------- */
  function specRow(rotulo, valor) {
    var div = document.createElement("div");
    div.className = "spec-row";
    div.innerHTML = '<input class="spec-k" placeholder="Característica (ex.: Dormitórios)" maxlength="40">' +
      '<input class="spec-v" placeholder="Valor (ex.: 3, sendo 1 suíte)" maxlength="60">' +
      '<button type="button" aria-label="Remover característica">×</button>';
    div.querySelector(".spec-k").value = rotulo || "";
    div.querySelector(".spec-v").value = valor || "";
    div.querySelector("button").addEventListener("click", function () { div.remove(); atualizarPreview(); });
    div.addEventListener("input", atualizarPreview);
    return div;
  }
  function renderChips() {
    $("spec-chips").innerHTML = SPEC_SUGESTOES.map(function (s) {
      return '<button type="button" data-spec="' + esc(s) + '">+ ' + esc(s) + "</button>";
    }).join("");
    $("spec-chips").querySelectorAll("button").forEach(function (b) {
      b.addEventListener("click", function () {
        var row = specRow(b.dataset.spec, "");
        $("spec-rows").appendChild(row);
        row.querySelector(".spec-v").focus();
      });
    });
  }
  $("btn-add-spec").addEventListener("click", function () {
    var row = specRow("", "");
    $("spec-rows").appendChild(row);
    row.querySelector(".spec-k").focus();
  });

  function preencherEditor(im, novo) {
    editandoId = novo ? null : im.id;
    idManual = !novo;
    $("editor-title").textContent = novo ? "Novo imóvel" : "Editar imóvel";
    $("editor-id").textContent = novo ? "" : "imovel.html?id=" + im.id;
    $("f-titulo").value = im.titulo || "";
    $("f-id").value = im.id || "";
    $("f-id").readOnly = !novo;
    $("id-preview").textContent = im.id || "…";
    $("f-categoria").value = im.categoria || "casas";
    $("f-status").value = im.status || "publicado";
    $("f-preco").value = im.preco || "";
    $("f-destaque").checked = !!im.destaque;
    $("f-bairro").value = im.bairro || "";
    $("f-cidade").value = im.cidade || "Malacacheta/MG";
    $("f-resumo").value = im.resumo || "";
    $("f-descricao").value = im.descricao || "";
    $("spec-rows").innerHTML = "";
    var specs = im.specs || {};
    Object.keys(specs).forEach(function (k) { $("spec-rows").appendChild(specRow(k, specs[k])); });
    fotosEditor = (im.fotos || []).map(function (src) {
      return { src: src, path: /^assets\//.test(src) ? src : null, base64: null, nova: false };
    });
    $("btn-duplicar").hidden = novo;
    $("btn-excluir").hidden = novo;
    $("form-erros").textContent = "";
    renderFotos();
    atualizarPreview();
    renderLista();
  }
  function novoImovel() {
    preencherEditor({ categoria: "casas", status: "publicado", cidade: "Malacacheta/MG", specs: {}, fotos: [] }, true);
  }
  function abrirImovel(id) {
    var im = catalogo.filter(function (x) { return x.id === id; })[0];
    if (!im) return;
    preencherEditor(JSON.parse(JSON.stringify(im)), false);
    if (window.innerWidth < 1024) $("form-imovel").scrollIntoView({ behavior: "smooth" });
  }
  $("btn-novo").addEventListener("click", function () {
    novoImovel();
    $("f-titulo").focus();
    if (window.innerWidth < 1024) $("form-imovel").scrollIntoView({ behavior: "smooth" });
  });

  function gerarId() {
    if (editandoId || idManual) return;
    var base = ($("f-titulo").value + " " + $("f-bairro").value).trim();
    var existentes = catalogo.map(function (x) { return x.id; });
    $("f-id").value = base ? idUnico(base, existentes) : "";
    $("id-preview").textContent = $("f-id").value || "…";
  }
  $("f-titulo").addEventListener("input", function () { gerarId(); atualizarPreview(); });
  $("f-bairro").addEventListener("input", function () { gerarId(); atualizarPreview(); });
  $("f-id").addEventListener("input", function () {
    idManual = true;
    $("id-preview").textContent = $("f-id").value || "…";
  });
  ["f-categoria", "f-status", "f-preco", "f-cidade", "f-resumo"].forEach(function (id) {
    $(id).addEventListener("input", atualizarPreview);
    $(id).addEventListener("change", atualizarPreview);
  });
  $("f-destaque").addEventListener("change", atualizarPreview);

  /* ---------- fotos ---------- */
  function renderFotos() {
    $("upload-count").textContent = fotosEditor.length
      ? fotosEditor.length + " de " + MAX_FOTOS + " fotos — a primeira é a capa"
      : "Nenhuma foto ainda";
    $("photo-grid").innerHTML = fotosEditor.map(function (f, i) {
      return '<div class="photo-cell"><div class="ph">' +
        '<img src="' + esc(safeFoto(f.src)) + '" alt="Foto ' + (i + 1) + '">' +
        (i === 0 ? '<span class="capa-tag">Capa</span>' : "") +
        (f.nova ? '<span class="nova-tag">Nova</span>' : "") +
        '</div><div class="photo-actions">' +
        '<button type="button" data-acao="capa" data-i="' + i + '"' + (i === 0 ? " disabled" : "") + ">Tornar capa</button>" +
        '<button type="button" data-acao="esq" data-i="' + i + '"' + (i === 0 ? " disabled" : "") + ' aria-label="Mover para antes">←</button>' +
        '<button type="button" data-acao="dir" data-i="' + i + '"' + (i === fotosEditor.length - 1 ? " disabled" : "") + ' aria-label="Mover para depois">→</button>' +
        '<button type="button" class="del" data-acao="remover" data-i="' + i + '">Remover</button>' +
        "</div></div>";
    }).join("");
    $("photo-grid").querySelectorAll("button").forEach(function (b) {
      b.addEventListener("click", function () {
        var i = Number(b.dataset.i);
        if (b.dataset.acao === "capa") fotosEditor.unshift(fotosEditor.splice(i, 1)[0]);
        if (b.dataset.acao === "esq") { var t = fotosEditor[i - 1]; fotosEditor[i - 1] = fotosEditor[i]; fotosEditor[i] = t; }
        if (b.dataset.acao === "dir") { var u = fotosEditor[i + 1]; fotosEditor[i + 1] = fotosEditor[i]; fotosEditor[i] = u; }
        if (b.dataset.acao === "remover") {
          var removida = fotosEditor.splice(i, 1)[0];
          if (removida.path && !removida.nova && fotosRemovidas.indexOf(removida.path) === -1) {
            fotosRemovidas.push(removida.path);
          }
        }
        renderFotos();
        atualizarPreview();
      });
    });
  }
  function comprimirFoto(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        URL.revokeObjectURL(url);
        var max = 1600;
        var escala = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
        var canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.naturalWidth * escala));
        canvas.height = Math.max(1, Math.round(img.naturalHeight * escala));
        canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
        var dataUrl = canvas.toDataURL("image/jpeg", 0.82);
        resolve({ src: dataUrl, base64: dataUrl.split(",")[1] });
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error("Não consegui ler a foto “" + file.name + "”. Use JPG ou PNG.")); };
      img.src = url;
    });
  }
  function adicionarFotos(files) {
    var lista = Array.prototype.slice.call(files || []);
    if (!lista.length) return;
    var espaco = MAX_FOTOS - fotosEditor.length;
    if (espaco <= 0) { aviso("Limite de " + MAX_FOTOS + " fotos atingido. Remova uma foto para adicionar outra.", true); return; }
    if (lista.length > espaco) {
      aviso("Você escolheu " + lista.length + " fotos, mas só cabem mais " + espaco + " (limite de " + MAX_FOTOS + " por imóvel). Adicionei as primeiras " + espaco + ".", true);
      lista = lista.slice(0, espaco);
    }
    $("upload-count").textContent = "Preparando fotos…";
    Promise.all(lista.map(comprimirFoto)).then(function (prontas) {
      prontas.forEach(function (p) { fotosEditor.push({ src: p.src, path: null, base64: p.base64, nova: true }); });
      renderFotos();
      atualizarPreview();
    }).catch(function (err) {
      aviso(esc(err.message), true);
      renderFotos();
    });
  }
  $("f-fotos").addEventListener("change", function () {
    adicionarFotos(this.files);
    this.value = "";
  });
  var zone = $("upload-zone");
  ["dragenter", "dragover"].forEach(function (ev) {
    zone.addEventListener(ev, function (e) { e.preventDefault(); zone.classList.add("drag"); });
  });
  ["dragleave", "drop"].forEach(function (ev) {
    zone.addEventListener(ev, function (e) { e.preventDefault(); zone.classList.remove("drag"); });
  });
  zone.addEventListener("drop", function (e) { adicionarFotos(e.dataTransfer.files); });

  /* ---------- prévia ---------- */
  function lerFormulario() {
    var specs = {};
    $("spec-rows").querySelectorAll(".spec-row").forEach(function (row) {
      var k = row.querySelector(".spec-k").value.trim();
      var v = row.querySelector(".spec-v").value.trim();
      if (k && v) specs[k] = v;
    });
    return {
      id: $("f-id").value.trim(),
      titulo: $("f-titulo").value.trim(),
      categoria: $("f-categoria").value,
      status: $("f-status").value,
      destaque: $("f-destaque").checked,
      bairro: $("f-bairro").value.trim(),
      cidade: $("f-cidade").value.trim(),
      preco: $("f-preco").value.trim() || "Consulte",
      resumo: $("f-resumo").value.trim(),
      descricao: $("f-descricao").value.trim(),
      specs: specs,
      fotos: fotosEditor.map(function (f) { return f.path || f.src; })
    };
  }
  function atualizarPreview() {
    var im = lerFormulario();
    var foto = safeFoto(fotosEditor.length ? fotosEditor[0].src : "");
    var specs = Object.keys(im.specs).slice(0, 3).map(function (k) {
      return esc(k) + ": " + esc(im.specs[k]);
    }).join(" · ");
    $("preview").innerHTML =
      '<article class="listing"><div class="num" aria-hidden="true">01</div>' +
      '<span class="listing-photo">' + (foto ? '<img src="' + esc(foto) + '" alt="">' : "") +
      (im.status === "vendido" ? '<span class="badge-sold">Vendido</span>' : "") + "</span>" +
      "<div><h3>" + esc(im.titulo || "Título do imóvel") + "</h3>" +
      '<p class="where">' + esc(im.bairro || "Bairro") + " · " + esc(im.cidade || "Cidade") + "</p>" +
      '<p class="specs">' + specs + "</p>" +
      (im.resumo ? '<p style="color:var(--ink-soft);margin-top:8px">' + esc(im.resumo) + "</p>" : "") +
      "</div>" +
      '<div class="price-col"><p class="price">' + esc(im.preco) + "</p>" +
      '<span class="link-arrow">Ver detalhes →</span></div></article>' +
      (im.status === "rascunho" ? '<p class="hint">Rascunho: este imóvel <strong>não aparece</strong> no site até você mudar a situação para Publicado.</p>' : "");
  }

  /* ---------- salvar / duplicar / excluir (no painel) ---------- */
  function temPendencias() {
    return JSON.stringify(catalogo) !== catalogoBase ||
      Object.keys(fotosPendentes).length > 0 || fotosRemovidas.length > 0;
  }
  function atualizarBarraPublicacao() {
    var pendente = temPendencias();
    $("publish-bar").className = "publish-bar" + (pendente ? " pendente" : "");
    $("btn-publicar").disabled = !pendente;
    $("btn-publicar").textContent = demo ? "Simular publicação" : "Publicar no site";
    $("publish-status").textContent = pendente
      ? "Há alterações salvas no painel, ainda não publicadas no site."
      : "Nenhuma alteração pendente. O painel está igual ao site.";
  }
  $("form-imovel").addEventListener("submit", function (e) {
    e.preventDefault();
    var im = lerFormulario();
    var outros = catalogo.filter(function (x) { return x.id !== editandoId; })
      .map(function (x) { return x.id; });
    var erros = validarImovel(im, outros);
    if (erros.length) {
      $("form-erros").textContent = erros.join("\n");
      $("form-erros").scrollIntoView({ behavior: "smooth", block: "nearest" });
      return;
    }
    $("form-erros").textContent = "";
    /* Fotos novas ganham caminho definitivo agora que o id está fechado. */
    var carimbo = Date.now().toString(36);
    im.fotos = fotosEditor.map(function (f, i) {
      if (f.nova && f.base64) {
        var path = "assets/fotos/" + im.id + "/" + carimbo + "-" + (i + 1) + ".jpg";
        fotosPendentes[path] = f.base64;
        f.path = path; f.nova = false; f.src = path;
        return path;
      }
      return f.path || f.src;
    });
    if (editandoId) {
      var idx = catalogo.findIndex(function (x) { return x.id === editandoId; });
      catalogo[idx] = im;
    } else {
      catalogo.unshift(im);
    }
    preencherEditor(JSON.parse(JSON.stringify(im)), false);
    atualizarBarraPublicacao();
    aviso("“<strong>" + esc(im.titulo) + "</strong>” salvo no painel. Toque em <strong>Publicar no site</strong> para valer para todo mundo.");
  });
  $("btn-duplicar").addEventListener("click", function () {
    var im = catalogo.filter(function (x) { return x.id === editandoId; })[0];
    if (!im) return;
    var copia = JSON.parse(JSON.stringify(im));
    copia.id = idUnico(im.id + "-copia", catalogo.map(function (x) { return x.id; }));
    copia.titulo = im.titulo + " (cópia)";
    copia.status = "rascunho";
    copia.destaque = false;
    catalogo.unshift(copia);
    preencherEditor(JSON.parse(JSON.stringify(copia)), false);
    atualizarBarraPublicacao();
    aviso("Cópia criada como <strong>rascunho</strong>. Ajuste título, preço e fotos, salve e publique quando estiver pronta.");
  });
  $("btn-excluir").addEventListener("click", function () {
    var im = catalogo.filter(function (x) { return x.id === editandoId; })[0];
    if (!im) return;
    if (!confirm("Excluir “" + im.titulo + "” do catálogo?\n\nEle some do site na próxima publicação. Essa ação não tem desfazer depois de publicada.")) return;
    catalogo = catalogo.filter(function (x) { return x.id !== im.id; });
    (im.fotos || []).forEach(function (src) {
      if (/^assets\/fotos\//.test(src) && fotosRemovidas.indexOf(src) === -1) fotosRemovidas.push(src);
      delete fotosPendentes[src];
    });
    novoImovel();
    atualizarBarraPublicacao();
    aviso("“<strong>" + esc(im.titulo) + "</strong>” excluído do painel. Publique para valer no site.");
  });
  $("btn-recarregar").addEventListener("click", function () {
    if (temPendencias() && !confirm("Recarregar descarta as alterações não publicadas. Continuar?")) return;
    carregarCatalogo().then(function (dados) {
      catalogo = Array.isArray(dados) ? dados : [];
      catalogoBase = JSON.stringify(catalogo);
      fotosPendentes = {}; fotosRemovidas = [];
      renderLista();
      novoImovel();
      atualizarBarraPublicacao();
      aviso("Catálogo recarregado do site: <strong>" + catalogo.length + " imóveis</strong>.");
    }).catch(function (err) { aviso(esc(err.message), true); });
  });

  /* ---------- publicar (commit atômico via Git Trees API) ---------- */
  function publicar() {
    /* Não excluir foto que outro imóvel ainda usa. */
    var emUso = {};
    catalogo.forEach(function (im) { (im.fotos || []).forEach(function (f) { emUso[f] = true; }); });
    var exclusoes = fotosRemovidas.filter(function (p) { return !emUso[p]; });
    var jsonTexto = JSON.stringify(catalogo, null, 2) + "\n";

    if (demo) {
      var entradas = buildTreeEntries("sha-simulado-json",
        Object.keys(fotosPendentes).map(function (p) { return { path: p, sha: "sha-simulado" }; }),
        exclusoes);
      return Promise.resolve({ demo: true, entradas: entradas });
    }

    var headSha;
    return gh("/git/ref/heads/" + BRANCH)
      .then(function (ref) {
        headSha = ref.object.sha;
        return gh("/git/commits/" + headSha);
      })
      .then(function (commit) {
        var baseTree = commit.tree.sha;
        var paths = Object.keys(fotosPendentes);
        var blobs = paths.map(function (path) {
          return gh("/git/blobs", { method: "POST", body: { content: fotosPendentes[path], encoding: "base64" } })
            .then(function (b) { return { path: path, sha: b.sha }; });
        });
        blobs.push(gh("/git/blobs", { method: "POST", body: { content: jsonTexto, encoding: "utf-8" } })
          .then(function (b) { return { path: "assets/imoveis.json", sha: b.sha }; }));
        return Promise.all(blobs).then(function (resultados) {
          var jsonBlob = resultados[resultados.length - 1];
          var fotoBlobs = resultados.slice(0, -1);
          return gh("/git/trees", {
            method: "POST",
            body: { base_tree: baseTree, tree: buildTreeEntries(jsonBlob.sha, fotoBlobs, exclusoes) }
          });
        });
      })
      .then(function (tree) {
        return gh("/git/commits", {
          method: "POST",
          body: { message: "Atualiza imóveis pelo painel administrativo", tree: tree.sha, parents: [headSha] }
        });
      })
      .then(function (commit) {
        return gh("/git/refs/heads/" + BRANCH, {
          method: "PATCH",
          body: { sha: commit.sha, force: false }
        }).then(function () { return commit; });
      });
  }
  $("btn-publicar").addEventListener("click", function () {
    var nFotos = Object.keys(fotosPendentes).length;
    var resumo = "Publicar as alterações no site agora?\n\n" +
      "• " + catalogo.length + " imóveis no catálogo\n" +
      (nFotos ? "• " + nFotos + " foto(s) nova(s) serão enviadas\n" : "") +
      "O site pode levar alguns minutos para atualizar.";
    if (!confirm(resumo)) return;
    var btn = $("btn-publicar");
    btn.disabled = true;
    btn.textContent = "Publicando…";
    publicar().then(function (resultado) {
      catalogoBase = JSON.stringify(catalogo);
      fotosPendentes = {}; fotosRemovidas = [];
      atualizarBarraPublicacao();
      if (resultado && resultado.demo) {
        aviso("<strong>Modo de teste:</strong> a publicação foi simulada (" + resultado.entradas.length +
          " arquivos no commit) e nada foi enviado ao GitHub. Entre com o token para publicar de verdade.");
      } else {
        aviso("<strong>Publicado!</strong> O GitHub Pages pode levar alguns minutos para atualizar. " +
          '<a href="imoveis.html" target="_blank" rel="noopener">Ver o catálogo no site</a>.');
      }
    }).catch(function (err) {
      atualizarBarraPublicacao();
      aviso("<strong>Não consegui publicar.</strong> " + esc(err.message) + " Suas alterações continuam salvas aqui no painel.", true);
    });
  });

  /* ---------- início ---------- */
  renderChips();
  if (demo) {
    carregarCatalogo().then(function (dados) {
      catalogo = Array.isArray(dados) ? dados : [];
      catalogoBase = JSON.stringify(catalogo);
      mostrarApp();
      renderLista();
      novoImovel();
      atualizarBarraPublicacao();
      aviso("<strong>Modo de teste</strong> (demo=1): você pode mexer em tudo, mas nada é enviado ao GitHub.");
    }).catch(function () {
      aviso("Não consegui carregar o catálogo de teste.", true);
    });
  } else {
    var salvo = sessionStorage.getItem(TOKEN_KEY);
    if (salvo) {
      entrar(salvo).catch(function () {
        sessionStorage.removeItem(TOKEN_KEY);
        token = null;
      });
    }
  }
})();
