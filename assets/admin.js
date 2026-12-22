/* Painel de imóveis — Du Corretor Imóveis Ltda (/admin)
   Login com e-mail e senha (Supabase Auth). Imóveis na tabela `imoveis`
   e fotos no bucket `fotos-imoveis` do Supabase Storage.
   Configuração em assets/config.js; cliente em assets/supabase-client.js.
   Modo de teste: /admin/?demo=1 simula tudo com o catálogo JSON local. */
(function () {
  "use strict";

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
  function fotoPath(imovelId, indice, carimbo) {
    return imovelId + "/" + carimbo + "-" + (indice + 1) + ".jpg";
  }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>\"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function safeFoto(src) {
    var s = String(src || "");
    return (/^https?:\/\//i.test(s) || /^assets\//.test(s) || /^\.\.\/assets\//.test(s) ||
      /^data:image\//.test(s) || /^blob:/.test(s)) ? s : "";
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { slugify: slugify, idUnico: idUnico, validarImovel: validarImovel, fotoPath: fotoPath, MAX_FOTOS: MAX_FOTOS };
  }
  if (typeof document === "undefined") return;

  var sb = window.DuSupabase;
  var demo = new URLSearchParams(location.search).get("demo") === "1";

  /* ---------- estado ---------- */
  var catalogo = [];
  var editandoId = null;        // id aberto no editor (null = novo)
  var fotosEditor = [];         // [{src, storagePath|null, blob|null, nova}]
  var fotosRemovidasEditor = [];// storagePaths removidos nesta edição
  var idManual = false;
  var editorSujo = false;
  var salvando = false;

  function $(id) { return document.getElementById(id); }
  function aviso(msg, erro) {
    var el = $("aviso");
    el.innerHTML = msg;
    el.className = "aviso" + (erro ? " erro" : "");
    el.hidden = false;
    el.scrollIntoView({ behavior: "smooth", block: "nearest" });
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
      return fetch("../assets/imoveis.json", { cache: "no-cache" })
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
    if (editorSujo && !confirm("Há alterações no formulário ainda não salvas. Sair mesmo assim?")) return;
    sb.logout().then(function () {
      catalogo = []; fotosEditor = []; fotosRemovidasEditor = []; editorSujo = false;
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
    fotosRemovidasEditor = [];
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
      return { src: src, storagePath: sb ? sb.storagePathFromUrl(src) : null, blob: null, nova: false };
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
    if (editorSujo && !confirm("Há alterações no formulário ainda não salvas. Trocar de imóvel e perder essas alterações?")) return;
    preencherEditor(JSON.parse(JSON.stringify(im)), false);
    if (window.innerWidth < 1024) $("form-imovel").scrollIntoView({ behavior: "smooth" });
  }
  $("btn-novo").addEventListener("click", function () {
    if (editorSujo && !confirm("Há alterações no formulário ainda não salvas. Começar um imóvel novo e perder essas alterações?")) return;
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
          if (removida.storagePath && !removida.nova &&
              fotosRemovidasEditor.indexOf(removida.storagePath) === -1) {
            fotosRemovidasEditor.push(removida.storagePath);
          }
        }
        editorSujo = true;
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
        var preview = canvas.toDataURL("image/jpeg", 0.82);
        if (canvas.toBlob) {
          canvas.toBlob(function (blob) {
            if (blob) resolve({ src: preview, blob: blob });
            else reject(new Error("Não consegui preparar a foto “" + file.name + "”."));
          }, "image/jpeg", 0.82);
        } else {
          resolve({ src: preview, blob: null });
        }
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
      prontas.forEach(function (p) {
        fotosEditor.push({ src: p.src, storagePath: null, blob: p.blob, nova: true });
      });
      editorSujo = true;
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

  /* ---------- prévia / leitura do formulário ---------- */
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
      fotos: fotosEditor.map(function (f) { return f.src; })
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

  /* ---------- salvar / duplicar / excluir / recarregar ---------- */
  function proximaOrdem() {
    if (!catalogo.length) return 1;
    return Math.min.apply(null, catalogo.map(function (x) { return x.ordem || 0; })) - 1;
  }
  function limparFotosOrfas(paths) {
    /* Não apagar foto que outro imóvel ainda usa (ex.: cópia duplicada). */
    var emUso = {};
    catalogo.forEach(function (im) {
      (im.fotos || []).forEach(function (f) {
        var p = sb.storagePathFromUrl(f);
        if (p) emUso[p] = true;
      });
    });
    var orfas = (paths || []).filter(function (p) { return p && !emUso[p]; });
    if (demo || !orfas.length) return Promise.resolve();
    return sb.deleteFotos(orfas).catch(function () {
      aviso("O imóvel foi salvo, mas não consegui apagar " + orfas.length +
        " foto(s) antiga(s) do armazenamento. Elas não aparecem no site.", true);
    });
  }
  function enviarFotosNovas(imovelId) {
    var carimbo = Date.now().toString(36);
    var fila = fotosEditor.map(function (f, i) { return { f: f, i: i }; })
      .filter(function (x) { return x.f.nova; });
    return fila.reduce(function (cadeia, x) {
      return cadeia.then(function () {
        var path = fotoPath(imovelId, x.i, carimbo);
        return sb.uploadFoto(path, x.f.blob).then(function (urlPublica) {
          x.f.src = urlPublica;
          x.f.storagePath = path;
          x.f.blob = null;
          x.f.nova = false;
        });
      });
    }, Promise.resolve());
  }
  $("form-imovel").addEventListener("submit", function (e) {
    e.preventDefault();
    if (salvando) return;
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
    var existente = catalogo.filter(function (x) { return x.id === editandoId; })[0];
    im.ordem = existente && typeof existente.ordem === "number" ? existente.ordem : proximaOrdem();
    var removidas = fotosRemovidasEditor.slice();
    var btn = $("btn-salvar");
    salvando = true;
    btn.disabled = true;
    btn.textContent = demo ? "Salvando (teste)…" : "Enviando fotos e salvando…";

    var gravar = demo
      ? Promise.resolve(im)
      : enviarFotosNovas(im.id).then(function () {
          im.fotos = fotosEditor.map(function (f) { return f.src; });
          return sb.upsertImovel(im);
        }).then(function () { return im; });

    gravar.then(function (salvo) {
      if (editandoId) {
        var idx = catalogo.findIndex(function (x) { return x.id === editandoId; });
        catalogo[idx] = salvo;
      } else {
        catalogo.unshift(salvo);
      }
      return limparFotosOrfas(removidas).then(function () { return salvo; });
    }).then(function (salvo) {
      preencherEditor(JSON.parse(JSON.stringify(salvo)), false);
      aviso(demo
        ? "<strong>Modo de teste:</strong> “" + esc(salvo.titulo) + "” foi salvo só aqui na tela. Nada foi gravado no banco de dados."
        : "“<strong>" + esc(salvo.titulo) + "</strong>” salvo" +
          (salvo.status === "rascunho" ? " como rascunho (escondido do site)." :
            ' e já está no site. <a href="../imovel.html?id=' + encodeURIComponent(salvo.id) +
            '" target="_blank" rel="noopener">Ver o imóvel</a>.'));
    }).catch(function (err) {
      aviso("<strong>Não consegui salvar.</strong> " + esc(err.message) +
        " Suas alterações continuam no formulário — confira e toque em Salvar de novo.", true);
    }).finally(function () {
      salvando = false;
      btn.disabled = false;
      btn.textContent = "Salvar imóvel";
    });
  });
  $("btn-duplicar").addEventListener("click", function () {
    var im = catalogo.filter(function (x) { return x.id === editandoId; })[0];
    if (!im || salvando) return;
    if (editorSujo && !confirm("Há alterações não salvas neste imóvel. Duplicar a versão já salva mesmo assim?")) return;
    var copia = JSON.parse(JSON.stringify(im));
    copia.id = idUnico(im.id + "-copia", catalogo.map(function (x) { return x.id; }));
    copia.titulo = im.titulo + " (cópia)";
    copia.status = "rascunho";
    copia.destaque = false;
    copia.ordem = proximaOrdem();
    var gravar = demo ? Promise.resolve(copia)
      : sb.upsertImovel(copia).then(function () { return copia; });
    gravar.then(function (salva) {
      catalogo.unshift(salva);
      preencherEditor(JSON.parse(JSON.stringify(salva)), false);
      aviso("Cópia criada como <strong>rascunho</strong>. Ajuste título, preço e fotos e salve quando estiver pronta.");
    }).catch(function (err) {
      aviso("<strong>Não consegui duplicar.</strong> " + esc(err.message), true);
    });
  });
  $("btn-excluir").addEventListener("click", function () {
    var im = catalogo.filter(function (x) { return x.id === editandoId; })[0];
    if (!im || salvando) return;
    if (!confirm("Excluir “" + im.titulo + "” do catálogo?\n\nEle some do site na hora. Essa ação não tem desfazer.")) return;
    var paths = (im.fotos || []).map(function (f) { return sb.storagePathFromUrl(f); }).filter(Boolean);
    var apagar = demo ? Promise.resolve() : sb.deleteImovel(im.id);
    apagar.then(function () {
      catalogo = catalogo.filter(function (x) { return x.id !== im.id; });
      return limparFotosOrfas(paths);
    }).then(function () {
      novoImovel();
      aviso("“<strong>" + esc(im.titulo) + "</strong>” excluído" + (demo ? " (só no modo de teste)." : " e já saiu do site."));
    }).catch(function (err) {
      aviso("<strong>Não consegui excluir.</strong> " + esc(err.message), true);
    });
  });
  $("btn-recarregar").addEventListener("click", function () {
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
