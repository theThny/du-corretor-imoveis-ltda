/* Painel de imóveis — Du Corretor Imóveis Ltda (/admin)
   Login com e-mail e senha (Supabase Auth). Imóveis na tabela `imoveis`
   e fotos no bucket `fotos-imoveis` do Supabase Storage.
   Configuração em assets/config.js; cliente em assets/supabase-client.js.
   Modo de teste: /admin/?demo=1 no servidor local de demonstração. */
(function () {
  "use strict";

  var MAX_FOTOS = 10;
  var CATEGORIAS = { casas: "Casas", lotes: "Lotes", chacaras: "Chácaras", comercial: "Comercial" };
  var STATUS = { publicado: "Publicado", rascunho: "Rascunho", vendido: "Vendido", reservado: "Reservado", locado: "Locado", arquivado: "Arquivado" };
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
  function validarImovel(im, outrosIds, v2) {
    var erros = [];
    if (!im.titulo || !im.titulo.trim()) erros.push("Informe o título.");
    if (!CATEGORIAS[im.categoria]) erros.push("Escolha a categoria.");
    if (!STATUS[im.status]) erros.push("Escolha a situação do imóvel.");
    if (!im.bairro || !im.bairro.trim()) erros.push("Informe o bairro / local.");
    if (!im.cidade || !im.cidade.trim()) erros.push("Informe a cidade.");
    if (!im.resumo || !im.resumo.trim()) erros.push("Escreva um resumo curto.");
    if (!v2 && !im.fotos?.length) erros.push("Adicione pelo menos 1 foto.");
    if (im.fotos && im.fotos.length > MAX_FOTOS) erros.push("O limite é de " + MAX_FOTOS + " fotos por imóvel.");
    if (!im.id || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(im.id)) erros.push("O endereço do imóvel só pode ter letras minúsculas, números e hífen.");
    if (outrosIds && outrosIds.indexOf(im.id) !== -1) erros.push("Já existe um imóvel com esse endereço. Mude o título ou o endereço.");
    return erros;
  }
  function fotoPath(imovelId, indice, carimbo) {
    return imovelId + "/" + carimbo + "-" + (indice + 1) + ".jpg";
  }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>\"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  if (typeof module !== "undefined" && module.exports) {
    module.exports = { slugify: slugify, idUnico: idUnico, validarImovel: validarImovel, fotoPath: fotoPath, MAX_FOTOS: MAX_FOTOS };
  }
  if (typeof document === "undefined") return;

  var sb = window.DuSupabase;
  var model = window.DuCatalog;
  var view = window.DuProperty;
  var demo = window.DU_CONFIG?.DEMO === true && new URLSearchParams(location.search).get("demo") === "1";
  var v2 = !!window.DU_CONFIG?.V2_SCHEMA;
  var typedFields = { area_m2: "f-area", dormitorios: "f-dormitorios", banheiros: "f-banheiros", vagas: "f-vagas" };
  document.querySelectorAll("[data-v2]").forEach(function (element) { element.hidden = !v2; });

  /* ---------- estado ---------- */
  var catalogo = [];
  var editandoId = null;        // id aberto no editor (null = novo)
  var fotosEditor = [];         // [{src, storagePath|null, blob|null, nova}]
  var dragIndex = null;
  var preparandoFotos = false;
  var historicoDemo = new Map();
  var idManual = false;
  var editorSujo = false;
  var salvando = false;
  var scrollBehavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";

  window.addEventListener("beforeunload", function (event) {
    if (!editorSujo && !salvando && !preparandoFotos) return;
    event.preventDefault();
    event.returnValue = "";
  });

  function $(id) { return document.getElementById(id); }
  function aviso(msg, erro) {
    var el = $("aviso");
    el.innerHTML = msg;
    el.className = "aviso" + (erro ? " erro" : "");
    el.hidden = false;
    el.scrollIntoView({ behavior: scrollBehavior, block: "nearest" });
  }

  /* ---------- telas ---------- */
  function mostrarLogin() {
    $("view-app").hidden = true;
    $("view-login").hidden = false;
    $("btn-sair").hidden = true;
    $("form-login").hidden = false;
    $("form-recuperar").hidden = true;
    $("form-nova-senha").hidden = true;
  }
  function mostrarApp(email) {
    $("view-login").hidden = true;
    $("view-app").hidden = false;
    $("btn-sair").hidden = false;
    $("sessao-info").textContent = demo ? "Modo de teste" : (email || "");
    $("publish-status").textContent = demo
      ? "Modo de teste: nada do que você fizer aqui vai para o site."
      : "Alterações salvas aqui aparecem no site na hora.";
  }
  function carregarCatalogo() {
    if (demo) {
      return fetch("../api/demo-admin", { cache: "no-cache" })
        .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); });
    }
    return sb.listAll();
  }
  function abrirPainel(email) {
    return carregarCatalogo().then(function (dados) {
      catalogo = (Array.isArray(dados) ? dados : []).map(function (im) {
        im.specs = (im.specs && typeof im.specs === "object" && !Array.isArray(im.specs)) ? im.specs : {};
        im.fotos = Array.isArray(im.fotos) ? im.fotos : [];
        im.status = im.status || "publicado";
        return im;
      });
      mostrarApp(email);
      atualizarSugestoesCidades();
      renderLista();
      novoImovel();
      aviso(demo
        ? "<strong>Modo de teste</strong> (demo=1): você pode mexer em tudo, mas nada é gravado no banco de dados."
        : "Você entrou. São <strong>" + catalogo.length + " imóveis</strong> no catálogo. Edite à esquerda ou crie um novo.");
    });
  }

  /* ---------- olhinho de mostrar/ocultar senha ---------- */
  document.querySelectorAll("[data-olho]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var campo = $(btn.getAttribute("data-olho"));
      if (!campo) return;
      var mostrar = campo.type === "password";
      campo.type = mostrar ? "text" : "password";
      btn.setAttribute("aria-pressed", String(mostrar));
      btn.setAttribute("aria-label", mostrar ? "Ocultar senha" : "Mostrar senha");
      btn.title = mostrar ? "Ocultar senha" : "Mostrar senha";
      campo.focus();
    });
  });

  /* ---------- login / recuperação / sair ---------- */
  $("form-login").addEventListener("submit", function (e) {
    e.preventDefault();
    var email = $("email").value.trim();
    var senha = $("senha").value;
    if (!email || !senha) return;
    var btn = $("btn-entrar");
    btn.disabled = true;
    btn.textContent = "Entrando…";
    $("login-erro").textContent = "";
    sb.login(email, senha)
      .then(function (sessao) {
        return sb.checkAdmin(sessao.user.id).then(function (ehAdmin) {
          if (!ehAdmin) {
            return sb.logout().then(function () {
              throw new Error("Este e-mail entrou, mas não está na lista de administradores do painel. Peça para o responsável liberar seu acesso.");
            });
          }
          return abrirPainel(sessao.user.email);
        });
      })
      .catch(function (err) { $("login-erro").textContent = err.message; })
      .finally(function () {
        btn.disabled = false;
        btn.textContent = "Entrar no painel";
        $("senha").value = "";
      });
  });
  $("btn-esqueci").addEventListener("click", function () {
    $("form-login").hidden = true;
    $("form-recuperar").hidden = false;
    $("email-recuperar").value = $("email").value;
    $("email-recuperar").focus();
  });
  $("btn-voltar-login").addEventListener("click", mostrarLogin);
  $("form-recuperar").addEventListener("submit", function (e) {
    e.preventDefault();
    var email = $("email-recuperar").value.trim();
    if (!email) return;
    var btn = $("btn-recuperar");
    btn.disabled = true;
    btn.textContent = "Enviando…";
    $("recuperar-msg").textContent = "";
    sb.recoverPassword(email, location.origin + location.pathname)
      .then(function () {
        $("recuperar-msg").textContent = "Se este e-mail tiver acesso ao painel, o link de recuperação chega em instantes. Confira também a caixa de spam.";
      })
      .catch(function (err) { $("recuperar-msg").textContent = err.message; })
      .finally(function () {
        btn.disabled = false;
        btn.textContent = "Enviar link de recuperação";
      });
  });
  var recoveryToken = null;
  $("form-nova-senha").addEventListener("submit", function (e) {
    e.preventDefault();
    var nova = $("nova-senha").value;
    if (!nova || nova.length < 8) {
      $("nova-senha-msg").textContent = "A senha precisa de pelo menos 8 caracteres.";
      return;
    }
    var btn = $("btn-nova-senha");
    var btnTexto = btn.textContent;
    btn.disabled = true;
    btn.textContent = "Salvando…";
    sb.updatePassword(nova, recoveryToken)
      .then(function () {
        recoveryToken = null;
        history.replaceState(null, "", location.pathname + location.search);
        mostrarLogin();
        $("login-erro").textContent = "Senha definida. Entre com seu e-mail e a senha nova.";
        $("email").focus();
      })
      .catch(function (err) {
        $("nova-senha-msg").textContent = "Não consegui salvar a senha: " + err.message + " Peça um link novo em “Esqueci minha senha”.";
      })
      .finally(function () {
        btn.disabled = false;
        btn.textContent = btnTexto;
      });
  });
  $("btn-sair").addEventListener("click", function () {
    if (salvando || preparandoFotos) return;
    if (editorSujo && !confirm("Há alterações no formulário ainda não salvas. Sair mesmo assim?")) return;
    sb.logout().then(function () {
      fotosEditor.forEach(function (photo) { if (photo.objectUrl) URL.revokeObjectURL(photo.objectUrl); });
      catalogo = [];
      fotosEditor = [];
      historicoDemo.clear();
      editorSujo = false;
      editandoId = null;
      mostrarLogin();
      aviso("Você saiu do painel.");
    });
  });

  /* Cidades já cadastradas como sugestão no formulário (datalist),
     sem impedir cidade nova: é só digitar. */
  function atualizarSugestoesCidades() {
    var vistas = {};
    ["Malacacheta/MG", "Água Boa/MG"].concat(catalogo.map(function (im) { return im.cidade; }))
      .forEach(function (c) {
        c = String(c || "").trim();
        if (c) vistas[c] = true;
      });
    $("cidades-sugeridas").innerHTML = Object.keys(vistas)
      .sort(function (a, b) { return a.localeCompare(b, "pt-BR"); })
      .map(function (c) { return '<option value="' + esc(c) + '"></option>'; }).join("");
  }

  /* ---------- lista ---------- */
  function renderLista() {
    atualizarSugestoesCidades();
    var busca = model.fold($("busca").value);
    renderDashboard();
    var filtro = $("filtro-status").value;
    var lista = catalogo.filter(function (im) {
      if (filtro !== "todos" && im.status !== filtro) return false;
      if (!busca) return true;
      return model.fold([im.titulo, im.bairro, im.cidade].join(" ")).includes(busca);
    });
    $("list-count").textContent = "· " + catalogo.length + " no total";
    $("lista").innerHTML = lista.length ? lista.map(function (im) {
      var foto = view.photos(im)[0]?.url;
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
  function renderDashboard() {
    var definitions = [["Publicado", "publicado"], ["Rascunho", "rascunho"], ["Reservado", "reservado"], ["Vendido", "vendido"], ["Arquivado", "arquivado"]];
    $("admin-dashboard").innerHTML = definitions.filter(function (entry) { return v2 || !["reservado", "arquivado"].includes(entry[1]); })
      .map(function (entry) {
        var total = catalogo.filter(function (im) { return im.status === entry[1]; }).length;
        return '<button class="dashboard-stat" type="button" data-status="' + entry[1] + '"><strong>' + total + "</strong><span>" + entry[0] + "</span></button>";
      }).join("");
  }
  $("admin-dashboard").addEventListener("click", function (event) {
    var button = event.target.closest("[data-status]");
    if (!button) return;
    var filter = $("filtro-status");
    filter.value = filter.value === button.dataset.status ? "todos" : button.dataset.status;
    renderLista();
    filter.focus();
  });
  $("busca").addEventListener("input", renderLista);
  $("filtro-status").addEventListener("change", renderLista);

  /* ---------- editor ---------- */
  function specRow(rotulo, valor) {
    var div = document.createElement("div");
    div.className = "spec-row";
    div.innerHTML = '<input class="spec-k" placeholder="Característica (ex.: Dormitórios)" maxlength="40">' +
      '<input class="spec-v" placeholder="Valor (ex.: 3, sendo 1 suíte)" maxlength="60">' +
      '<button type="button" aria-label="Remover característica">×</button>';
    div.querySelector(".spec-k").setAttribute("aria-label", "Característica");
    div.querySelector(".spec-v").setAttribute("aria-label", "Valor da característica");
    div.querySelector(".spec-k").value = rotulo || "";
    div.querySelector(".spec-v").value = valor || "";
    div.querySelector("button").addEventListener("click", function () {
      div.remove(); editorSujo = true; atualizarPreview();
    });
    div.addEventListener("input", function () { editorSujo = true; atualizarPreview(); });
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
        editorSujo = true;
        row.querySelector(".spec-v").focus();
      });
    });
  }
  $("btn-add-spec").addEventListener("click", function () {
    var row = specRow("", "");
    $("spec-rows").appendChild(row);
    editorSujo = true;
    row.querySelector(".spec-k").focus();
  });

  function preencherEditor(im, novo) {
    editandoId = novo ? null : im.id;
    idManual = !novo;
    editorSujo = false;
    fotosEditor.forEach(function (photo) { if (photo.objectUrl) URL.revokeObjectURL(photo.objectUrl); });
    $("editor-title").textContent = novo ? "Novo imóvel" : "Editar imóvel";
    $("editor-id").textContent = novo ? "" : "imovel.html?id=" + im.id;
    $("f-titulo").value = im.titulo || "";
    $("f-id").value = im.id || "";
    $("f-id").readOnly = !novo;
    $("id-preview").textContent = im.id || "…";
    $("f-categoria").value = im.categoria || "casas";
    $("f-status").value = im.status || "rascunho";
    $("f-preco").value = im.preco || "";
    $("f-preco-numerico").value = im.preco_centavos == null ? "" : im.preco_centavos / 100;
    for (var key of Object.keys(typedFields)) $(typedFields[key]).value = im[key] ?? "";
    $("f-finalidade").value = im.finalidade || "";
    $("f-mapa").checked = im.localizacao_aproximada === true;
    atualizarCamposCategoria();
    $("f-destaque").checked = !!im.destaque;
    $("f-bairro").value = im.bairro || "";
    $("f-cidade").value = im.cidade || "Malacacheta/MG";
    $("f-resumo").value = im.resumo || "";
    $("f-descricao").value = im.descricao || "";
    $("spec-rows").innerHTML = "";
    var specs = im.specs || {};
    Object.keys(specs).forEach(function (k) { $("spec-rows").appendChild(specRow(k, specs[k])); });
    fotosEditor = (im.fotos || []).map(function (src, index) {
      return { src: src, ref: src, origem: im.fotos_origem?.[index] || "pendente", nova: false };
    });
    fotosEditor.filter(function (photo) { return photo.ref.startsWith("du-media:"); }).forEach(function (photo) {
      sb.previewFoto(photo.ref).then(function (url) {
        if (!fotosEditor.includes(photo)) { URL.revokeObjectURL(url); return; }
        photo.objectUrl = url;
        photo.src = url;
        renderFotos();
        atualizarPreview();
      }).catch(function () { /* mantém o registro editável se a prévia falhar */ });
    });
    $("btn-duplicar").hidden = novo;
    $("btn-arquivar").hidden = novo || !v2;
    $("btn-arquivar").textContent = im.status === "arquivado" ? "Recuperar como rascunho" : "Arquivar";
    $("btn-publicar").hidden = im.status === "publicado" || im.status === "arquivado";
    $("btn-rascunho").hidden = im.status === "rascunho" || im.status === "arquivado";
    $("history-section").hidden = novo || !v2;
    $("history-section").open = false;
    $("imovel-history").replaceChildren();
    $("form-erros").textContent = "";
    renderFotos();
    atualizarPreview();
    renderLista();
  }
  function novoImovel() {
    preencherEditor({ categoria: "casas", status: "rascunho", cidade: "Malacacheta/MG", specs: {}, fotos: [] }, true);
  }
  function abrirImovel(id) {
    var im = catalogo.filter(function (x) { return x.id === id; })[0];
    if (!im || salvando || preparandoFotos) return;
    if (editorSujo && !confirm("Há alterações no formulário ainda não salvas. Trocar de imóvel e perder essas alterações?")) return;
    preencherEditor(JSON.parse(JSON.stringify(im)), false);
    if (window.innerWidth < 1024) $("form-imovel").scrollIntoView({ behavior: scrollBehavior });
  }
  $("btn-novo").addEventListener("click", function () {
    if (salvando || preparandoFotos) return;
    if (editorSujo && !confirm("Há alterações no formulário ainda não salvas. Começar um imóvel novo e perder essas alterações?")) return;
    novoImovel();
    $("f-titulo").focus();
    if (window.innerWidth < 1024) $("form-imovel").scrollIntoView({ behavior: scrollBehavior });
  });

  function gerarId() {
    if (editandoId || idManual) return;
    var base = ($("f-titulo").value + " " + $("f-bairro").value).trim();
    var existentes = catalogo.map(function (x) { return x.id; });
    $("f-id").value = base ? idUnico(base, existentes) : "";
    $("id-preview").textContent = $("f-id").value || "…";
  }
  $("f-titulo").addEventListener("input", function () { editorSujo = true; gerarId(); atualizarPreview(); });
  $("f-bairro").addEventListener("input", function () { editorSujo = true; gerarId(); atualizarPreview(); });
  $("f-id").addEventListener("input", function () {
    editorSujo = true;
    idManual = true;
    $("id-preview").textContent = $("f-id").value || "…";
  });
  ["f-categoria", "f-status", "f-preco", "f-cidade", "f-resumo", "f-descricao"].forEach(function (id) {
    $(id).addEventListener("input", function () { editorSujo = true; atualizarPreview(); });
    $(id).addEventListener("change", function () { editorSujo = true; atualizarPreview(); });
  });
  $("f-destaque").addEventListener("change", function () { editorSujo = true; atualizarPreview(); });

  function atualizarCamposCategoria() {
    var lote = $("f-categoria").value === "lotes";
    document.querySelectorAll("[data-residencial]").forEach(function (label) { label.hidden = lote; });
  }
  $("f-categoria").addEventListener("change", atualizarCamposCategoria);
  $("form-imovel").addEventListener("input", function (event) {
    if (!event.target.closest("[data-v2]")) return;
    editorSujo = true;
    atualizarPreview();
  });
  $("history-section").addEventListener("toggle", async function () {
    if (!$("history-section").open || !editandoId) return;
    var id = editandoId;
    var list = $("imovel-history");
    list.innerHTML = "<li>Carregando…</li>";
    try {
      var records = demo ? historicoDemo.get(id) || [] : await sb.historyFor(id);
      if (id !== editandoId) return;
      list.innerHTML = records.length ? records.map(function (record) {
        var when = new Date(record.criado_em).toLocaleString("pt-BR");
        var status = STATUS[record.estado_novo] || record.estado_novo;
        return "<li>" + esc(when) + " · " + esc(record.acao) + " · " + esc(status) + "</li>";
      }).join("") : "<li>Nenhuma alteração registrada desde a migração.</li>";
    } catch (error) {
      if (id === editandoId) list.innerHTML = "<li>Não foi possível carregar o histórico agora.</li>";
    }
  });

  /* ---------- fotos ---------- */
  function moverFoto(from, to) {
    if (from === to || salvando || preparandoFotos) return;
    fotosEditor.splice(to, 0, fotosEditor.splice(from, 1)[0]);
    editorSujo = true;
    renderFotos();
    atualizarPreview();
    $("photo-grid").querySelector('[data-acao="remover"][data-i="' + to + '"]')?.focus();
  }
  function renderFotos() {
    var grid = $("photo-grid");
    $("upload-count").textContent = fotosEditor.length ? fotosEditor.length + " de " + MAX_FOTOS + " fotos" : "Nenhuma foto ainda";
    grid.innerHTML = fotosEditor.map(function (f, i) {
      var src = view.mediaUrl(f.src, true);
      var origin = [["pendente", "A confirmar"], ["real", "Foto real autorizada"], ["ilustrativa", "Imagem ilustrativa"]];
      return '<div class="photo-cell" draggable="true" data-photo="' + i + '"><div class="ph">' +
        (src ? '<img src="' + esc(src) + '" alt="Foto ' + (i + 1) + '">' : "") +
        (i === 0 ? '<span class="capa-tag">Capa</span>' : "") +
        (f.nova ? '<span class="nova-tag">Nova</span>' : "") + "</div>" +
        (v2 ? '<label class="photo-origin">Origem da foto <select data-origin="' + i + '">' + origin.map(function (entry) {
          return '<option value="' + entry[0] + '"' + (entry[0] === f.origem ? " selected" : "") + ">" + entry[1] + "</option>";
        }).join("") + "</select></label>" : "") +
        '<div class="photo-actions"><button type="button" data-acao="capa" data-i="' + i + '"' + (i === 0 ? " disabled" : "") + ">Tornar capa</button>" +
        '<button type="button" data-acao="esq" data-i="' + i + '"' + (i === 0 ? " disabled" : "") + ' aria-label="Mover foto para antes">←</button>' +
        '<button type="button" data-acao="dir" data-i="' + i + '"' + (i === fotosEditor.length - 1 ? " disabled" : "") + ' aria-label="Mover foto para depois">→</button>' +
        '<button type="button" class="del" data-acao="remover" data-i="' + i + '">Remover</button></div></div>';
    }).join("");
  }
  $("photo-grid").addEventListener("click", function (event) {
    var button = event.target.closest("[data-acao]");
    if (!button || salvando || preparandoFotos) return;
    var index = Number(button.dataset.i);
    if (button.dataset.acao === "capa") return moverFoto(index, 0);
    if (button.dataset.acao === "esq") return moverFoto(index, index - 1);
    if (button.dataset.acao === "dir") return moverFoto(index, index + 1);
    var removed = fotosEditor.splice(index, 1)[0];
    if (removed.objectUrl) URL.revokeObjectURL(removed.objectUrl);
    editorSujo = true;
    renderFotos();
    atualizarPreview();
    ($("photo-grid").querySelector('[data-acao="remover"]') || $("f-fotos")).focus();
  });
  $("photo-grid").addEventListener("change", function (event) {
    if (!event.target.matches("[data-origin]")) return;
    fotosEditor[Number(event.target.dataset.origin)].origem = event.target.value;
    editorSujo = true;
    atualizarPreview();
  });
  $("photo-grid").addEventListener("dragstart", function (event) {
    var cell = event.target.closest("[data-photo]");
    if (!cell || salvando || preparandoFotos) return;
    dragIndex = Number(cell.dataset.photo);
    event.dataTransfer.setData("text/plain", String(dragIndex));
  });
  $("photo-grid").addEventListener("dragover", function (event) { if (dragIndex !== null) event.preventDefault(); });
  $("photo-grid").addEventListener("drop", function (event) {
    var cell = event.target.closest("[data-photo]");
    if (dragIndex === null || !cell) return;
    event.preventDefault();
    moverFoto(dragIndex, Number(cell.dataset.photo));
    dragIndex = null;
  });
  $("photo-grid").addEventListener("dragend", function () { dragIndex = null; });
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
        var preview = canvas.toDataURL("image/jpeg", 0.82);
        if (canvas.toBlob) {
          canvas.toBlob(function (blob) {
            if (blob) resolve({ src: preview, blob: blob });
            else reject(new Error("Não consegui preparar a foto “" + file.name + "”."));
          }, "image/jpeg", 0.82);
        } else {
          reject(new Error("Este navegador não suporta o preparo das fotos."));
        }
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error("Não consegui ler a foto “" + file.name + "”. Use JPG ou PNG.")); };
      img.src = url;
    });
  }
  function adicionarFotos(files) {
    var lista = Array.prototype.slice.call(files || []);
    if (!lista.length || salvando || preparandoFotos) return;
    if (lista.some(function (file) { return !["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 20 * 1024 * 1024; })) {
      aviso("Use fotos JPEG, PNG ou WebP de até 20 MB por arquivo.", true); return;
    }
    var espaco = MAX_FOTOS - fotosEditor.length;
    if (espaco <= 0) { aviso("Limite de " + MAX_FOTOS + " fotos atingido. Remova uma foto para adicionar outra.", true); return; }
    if (lista.length > espaco) {
      aviso("Você escolheu " + lista.length + " fotos, mas só cabem mais " + espaco + " (limite de " + MAX_FOTOS + " por imóvel). Adicionei as primeiras " + espaco + ".", true);
      lista = lista.slice(0, espaco);
    }
    preparandoFotos = true;
    $("upload-count").textContent = "Preparando fotos…";
    Promise.all(lista.map(comprimirFoto)).then(function (prontas) {
      prontas.forEach(function (p) {
        fotosEditor.push({ src: p.src, blob: p.blob, origem: "pendente", nova: true });
      });
      editorSujo = true;
      renderFotos();
      atualizarPreview();
    }).catch(function (err) {
      aviso(esc(err.message), true);
      renderFotos();
    }).finally(function () { preparandoFotos = false; });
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

  /* ---------- prévia / leitura do formulário ---------- */
  function lerFormulario() {
    var specs = Object.create(null);
    $("spec-rows").querySelectorAll(".spec-row").forEach(function (row) {
      var k = row.querySelector(".spec-k").value.trim();
      var v = row.querySelector(".spec-v").value.trim();
      if (k && v) specs[k] = v;
    });
    var im = {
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
      fotos: fotosEditor.map(function (f) { return f.ref || f.src; })
    };
    if (v2) {
      var numeric = model.number($("f-preco-numerico").value);
      im.preco_centavos = numeric === null ? null : Math.round(numeric * 100);
      Object.keys(typedFields).forEach(function (key) { im[key] = model.number($(typedFields[key]).value); });
      im.finalidade = $("f-finalidade").value || null;
      im.localizacao_aproximada = $("f-mapa").checked;
      im.fotos_origem = fotosEditor.map(function (f) { return f.origem; });
    }
    return im;
  }
  function atualizarPreview() {
    var im = lerFormulario();
    im.fotos = fotosEditor.map(function (foto) { return foto.src; });
    $("preview").innerHTML = view.card(im, { preview: true });
  }

  /* ---------- salvar / duplicar / excluir / recarregar ---------- */
  function proximaOrdem() {
    if (!catalogo.length) return 1;
    return Math.min.apply(null, catalogo.map(function (x) { return x.ordem || 0; })) - 1;
  }
  async function enviarFotosNovas(imovelId) {
    var batch = fotosEditor.filter(function (photo) { return photo.nova; });
    for (var index = 0; index < batch.length; index++) {
      var photo = batch[index];
      $("upload-count").textContent = "Enviando " + (index + 1) + " de " + batch.length + " fotos…";
      photo.path ||= fotoPath(imovelId, index, crypto.randomUUID());
      photo.ref = await sb.uploadFoto(photo.path, photo.blob);
      photo.nova = false;
      photo.blob = null;
    }
  }
  async function runMutation(work) {
    salvando = true;
    var paused = [...$("form-imovel").querySelectorAll("button, input, select, textarea")].filter(function (control) { return !control.disabled; });
    paused.forEach(function (control) { control.disabled = true; });
    try { await work(); }
    catch (err) { renderFotos(); aviso(esc(err.message) + " As edições continuam no formulário.", true); }
    finally { salvando = false; paused.forEach(function (control) { control.disabled = false; }); }
  }
  function remember(saved, previous) {
    if (demo) {
      var records = historicoDemo.get(saved.id) || [];
      records.unshift({ criado_em: new Date().toISOString(), acao: previous ? "Atualização" : "Cadastro", estado_novo: saved.status });
      historicoDemo.set(saved.id, records);
    }
    var index = catalogo.findIndex(function (row) { return row.id === saved.id; });
    if (index < 0) catalogo.unshift(saved); else catalogo[index] = saved;
    preencherEditor(saved, false);
  }
  $("form-imovel").addEventListener("submit", function (event) {
    event.preventDefault();
    if (salvando || preparandoFotos) return;
    var im = lerFormulario();
    if (event.submitter?.value) im.status = event.submitter.value;
    var current = catalogo.find(function (row) { return row.id === editandoId; });
    var errors = validarImovel(im, catalogo.filter(function (row) { return row.id !== editandoId; })
      .map(function (row) { return row.id; }), v2);
    if (im.status === "publicado" && current?.status !== "publicado" && event.submitter?.value !== "publicado") {
      errors.push("Use o botão Publicar para colocar o anúncio no catálogo.");
    }
    if (!demo && !window.DU_CONFIG?.PRIVATE_MEDIA && im.status === "rascunho" && fotosEditor.some(function (photo) { return photo.nova; })) {
      errors.push("Configure o armazenamento privado antes de enviar novas fotos de rascunho.");
    }
    if (v2) {
      var numericFields = ["f-preco-numerico", ...Object.values(typedFields)];
      if (numericFields.some(function (name) { return !$(name).validity.valid; })) errors.push("Confira os valores numéricos dos filtros.");
      if (im.status === "publicado" && im.fotos_origem.some(function (origin, index) {
        return origin === "real" && view.photos({ fotos: [im.fotos[index]], fotos_origem: ["real"] }, true)[0]?.type !== "real";
      })) errors.push("Corrija a origem das fotos antes de publicar.");
    }
    $("form-erros").textContent = errors.join("\n");
    if (errors.length) { $("form-erros").focus(); return; }
    im.ordem = current?.ordem ?? proximaOrdem();
    runMutation(async function () {
      if (!demo) {
        await enviarFotosNovas(im.id);
        im.fotos = fotosEditor.map(function (photo) { return photo.ref || photo.src; });
      }
      var saved = demo ? im : await sb.saveImovel(im, current);
      remember(saved, current);
      aviso((demo ? "<strong>Demonstração:</strong> " : "") + "“" + esc(saved.titulo) + "” salvo como " + esc(STATUS[saved.status].toLowerCase()) + ".");
    });
  });
  $("btn-duplicar").addEventListener("click", function () {
    var current = catalogo.find(function (row) { return row.id === editandoId; });
    if (!current || salvando || preparandoFotos) return;
    if (editorSujo && !confirm("Há alterações não salvas. Duplicar a versão salva?")) return;
    var { created_at, updated_at, publicado_em, ...copy } = current;
    copy.id = idUnico(current.id + "-copia", catalogo.map(function (row) { return row.id; }));
    copy.titulo = current.titulo.slice(0, 82) + " (cópia)";
    copy.status = "rascunho";
    copy.destaque = false;
    copy.ordem = proximaOrdem();
    runMutation(async function () {
      var saved = demo ? copy : await sb.saveImovel(copy);
      remember(saved);
      aviso("Cópia criada como rascunho.");
    });
  });
  $("btn-arquivar").addEventListener("click", function () {
    var current = catalogo.find(function (row) { return row.id === editandoId; });
    if (!v2 || !current || salvando || preparandoFotos) return;
    var restoring = current.status === "arquivado";
    if (!confirm((restoring ? "Recuperar como rascunho" : "Arquivar e retirar do catálogo") + " “" + current.titulo + "”?" +
      (editorSujo ? " As edições ainda não salvas serão descartadas." : ""))) return;
    var status = restoring ? "rascunho" : "arquivado";
    runMutation(async function () {
      var saved = demo ? { ...current, status } : await sb.saveImovel({ status: status }, current);
      remember(saved, current);
      aviso(restoring ? "Imóvel recuperado como rascunho." : "Imóvel arquivado. Você pode recuperá-lo como rascunho.");
    });
  });
  $("btn-recarregar").addEventListener("click", function () {
    if (salvando || preparandoFotos) return;
    if (editorSujo && !confirm("Recarregar descarta as alterações não salvas do formulário. Continuar?")) return;
    carregarCatalogo().then(function (dados) {
      catalogo = Array.isArray(dados) ? dados : [];
      renderLista();
      novoImovel();
      aviso("Catálogo recarregado: <strong>" + catalogo.length + " imóveis</strong>.");
    }).catch(function (err) { aviso(esc(err.message), true); });
  });

  /* ---------- início ---------- */
  renderChips();
  /* Links do Supabase chegam no hash: convite (type=invite), cadastro
     (type=signup) e recuperação (type=recovery) trazem access_token e
     pedem para definir a senha; link expirado traz error/error_description. */
  var hash = new URLSearchParams(location.hash.replace(/^#/, ""));
  var hashTipo = hash.get("type");
  if ((hashTipo === "invite" || hashTipo === "signup" || hashTipo === "recovery") && hash.get("access_token")) {
    recoveryToken = hash.get("access_token");
    history.replaceState(null, "", location.pathname + location.search);
    if (hashTipo !== "recovery") {
      $("nova-senha-intro").textContent = "Bem-vindo ao painel. Defina sua senha para concluir o acesso de administrador.";
      $("btn-nova-senha").textContent = "Salvar senha e concluir";
    }
    $("view-login").hidden = false;
    $("form-login").hidden = true;
    $("form-recuperar").hidden = true;
    $("form-nova-senha").hidden = false;
    $("nova-senha").focus();
  } else if (hash.get("error") || hash.get("error_description")) {
    history.replaceState(null, "", location.pathname + location.search);
    mostrarLogin();
    $("login-erro").textContent = "Este link de acesso expirou ou já foi usado. Peça um link novo em “Esqueci minha senha”, aqui embaixo.";
    $("email").focus();
  } else if (demo) {
    abrirPainel(null).catch(function () {
      aviso("Não consegui carregar o catálogo de teste.", true);
    });
  } else if (!sb || !sb.isConfigured()) {
    $("setup-aviso").hidden = false;
    ["email", "senha", "btn-entrar", "btn-esqueci"].forEach(function (id) { $(id).disabled = true; });
  } else {
    sb.ensureSession().then(function (sessao) {
      if (!sessao) return;
      return sb.checkAdmin(sessao.user.id).then(function (ehAdmin) {
        if (!ehAdmin) return sb.logout();
        return abrirPainel(sessao.user.email);
      });
    }).catch(function () {
      mostrarLogin();
      $("login-erro").textContent = "Sua sessão anterior expirou. Entre de novo.";
    });
  }
})();
