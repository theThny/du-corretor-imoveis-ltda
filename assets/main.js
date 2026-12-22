/* Du Corretor Imóveis Ltda — interações do site
   Catálogo lido do Supabase (editável pelo painel /admin, login com
   e-mail e senha). Se o Supabase não estiver configurado em
   assets/config.js ou estiver indisponível, usa o catálogo de reserva
   assets/imoveis.json para o site nunca ficar vazio. */
(function () {
  "use strict";
  var WHATS = "5533991927644";

  var btn = document.querySelector(".menu-btn");
  var mobileNav = document.querySelector(".mobile-nav");
  if (btn && mobileNav) {
    btn.addEventListener("click", function () {
      var open = mobileNav.classList.toggle("open");
      btn.setAttribute("aria-expanded", open ? "true" : "false");
    });
  }
  var year = document.getElementById("ano");
  if (year) year.textContent = new Date().getFullYear();

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>\"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function safeFoto(src) {
    var s = String(src || "");
    return (/^https?:\/\//i.test(s) || /^assets\//.test(s)) ? s : "";
  }
  function icone(nome) {
    return window.DuIcons ? window.DuIcons.svg(nome) : "";
  }
  function iconeSpec(chave) {
    return window.DuIcons ? window.DuIcons.svg(window.DuIcons.specIcon(chave)) : "";
  }
  /* Características com ícone, como nos grandes portais:
     ícone + valor em destaque + rótulo (texto sempre junto). */
  function specsLine(im) {
    var specs = im.specs || {};
    return Object.keys(specs).slice(0, 4).map(function (k) {
      return '<li>' + iconeSpec(k) + '<span class="spec-txt"><strong>' + esc(specs[k]) +
        '</strong><span>' + esc(k) + "</span></span></li>";
    }).join("");
  }
  function listingHTML(im, i) {
    var num = ("0" + (i + 1)).slice(-2);
    var foto = safeFoto((im.fotos || [])[0]);
    var selo = im.status === "vendido" ? '<span class="badge-sold">Vendido</span>' : "";
    return '<article class="listing">' +
      '<div class="num" aria-hidden="true">' + num + "</div>" +
      '<a class="listing-photo" href="imovel.html?id=' + encodeURIComponent(im.id) + '">' +
        (foto ? '<img src="' + esc(foto) + '" alt="Foto de ' + esc(im.titulo) + ", " + esc(im.bairro) + '" loading="lazy">' : "") +
        selo + "</a>" +
      "<div><h3>" + esc(im.titulo) + "</h3>" +
      '<p class="where">' + icone("pin") + esc(im.bairro) + " · " + esc(im.cidade) + "</p>" +
      '<ul class="specs">' + specsLine(im) + "</ul></div>" +
      '<div class="price-col"><p class="price">' + esc(im.preco || "Consulte") + "</p>" +
      '<a class="link-arrow" href="imovel.html?id=' + encodeURIComponent(im.id) + '">Ver detalhes →</a></div>' +
      "</article>";
  }

  function normalizar(dados) {
    return (Array.isArray(dados) ? dados : []).filter(function (im) {
      return im && im.id && im.titulo;
    }).map(function (im) {
      im.specs = (im.specs && typeof im.specs === "object" && !Array.isArray(im.specs)) ? im.specs : {};
      im.fotos = Array.isArray(im.fotos) ? im.fotos : [];
      im.status = im.status || "publicado";
      return im;
    });
  }
  function carregarDoJson() {
    return fetch("assets/imoveis.json", { cache: "no-cache" })
      .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
      .then(normalizar);
  }
  function carregarImoveis() {
    var sb = window.DuSupabase;
    if (!sb || !sb.isConfigured()) return carregarDoJson();
    var ctrl = ("AbortController" in window) ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, 6000) : null;
    return sb.listPublic(ctrl ? ctrl.signal : undefined)
      .then(function (dados) {
        if (timer) clearTimeout(timer);
        var lista = normalizar(dados);
        /* Banco vazio (ex.: seed ainda não rodou): mantém o catálogo atual. */
        return lista.length ? lista : carregarDoJson();
      })
      .catch(function () {
        if (timer) clearTimeout(timer);
        return carregarDoJson();
      });
  }

  /* Cidades presentes nos imóveis visíveis, com contagem.
     Ordena por quantidade (maior primeiro) e depois pelo nome. */
  function cidadesDe(imoveis) {
    var mapa = {};
    imoveis.forEach(function (im) {
      var cidade = String(im.cidade || "").trim();
      if (!cidade) return;
      if (!mapa[cidade]) mapa[cidade] = { nome: cidade, total: 0 };
      mapa[cidade].total++;
    });
    return Object.keys(mapa).map(function (k) { return mapa[k]; })
      .sort(function (a, b) {
        return b.total - a.total || a.nome.localeCompare(b.nome, "pt-BR");
      });
  }
  function chaveCidade(texto) {
    return String(texto || "").normalize("NFD").replace(/[̀-ͯ]/g, "")
      .toLowerCase().trim();
  }
  /* Aceita ?cidade=Malacacheta casando com "Malacacheta/MG" cadastrado. */
  function cidadeDaUrl(cidades) {
    var pedida = new URLSearchParams(location.search).get("cidade");
    if (!pedida) return null;
    var chave = chaveCidade(pedida);
    var achada = cidades.filter(function (c) {
      return chaveCidade(c.nome) === chave ||
        chaveCidade(c.nome.split("/")[0]) === chave;
    })[0];
    return achada ? achada.nome : null;
  }

  var destaques = document.getElementById("destaques");
  var catalogo = document.getElementById("catalogo");
  var detalhe = document.getElementById("detalhe");
  var cidadesHome = document.getElementById("cidades-home");

  if (destaques || catalogo || detalhe || cidadesHome) {
    [destaques, catalogo, detalhe].forEach(function (el) {
      if (el) el.innerHTML = '<p class="empty" role="status">Carregando imóveis…</p>';
    });
    carregarImoveis()
      .then(function (dados) {
        var IMOVEIS = (Array.isArray(dados) ? dados : []).filter(function (im) {
          return im && im.status !== "rascunho";
        });
        if (destaques) {
          var listaD = IMOVEIS.filter(function (im) { return im.destaque; });
          destaques.innerHTML = listaD.length ? listaD.map(listingHTML).join("")
            : '<p class="empty">Novos imóveis em breve. Fale conosco no WhatsApp.</p>';
        }
        if (cidadesHome) {
          var cidadesHomeLista = cidadesDe(IMOVEIS);
          if (cidadesHomeLista.length >= 2) {
            document.getElementById("cidades-home-lista").innerHTML =
              cidadesHomeLista.map(function (c, i) {
                var num = ("0" + (i + 1)).slice(-2);
                return '<a class="bairro-row" href="imoveis.html?cidade=' +
                  encodeURIComponent(c.nome) + '"><span class="num">' + num +
                  '</span><span class="bairro-ic">' + icone("pin") + '</span><span class="name">' + esc(c.nome) + '</span>' +
                  '<span class="desc">' + c.total + (c.total === 1 ? " imóvel" : " imóveis") +
                  '</span><span class="arrow">→</span></a>';
              }).join("");
            cidadesHome.hidden = false;
          }
        }
        if (catalogo) {
          var cidades = cidadesDe(IMOVEIS);
          var filtroCat = "todos";
          var filtroCidade = cidadeDaUrl(cidades);
          var render = function () {
            var lista = IMOVEIS.filter(function (im) {
              if (filtroCat !== "todos" && im.categoria !== filtroCat) return false;
              if (filtroCidade && String(im.cidade || "").trim() !== filtroCidade) return false;
              return true;
            });
            catalogo.innerHTML = lista.length ? lista.map(listingHTML).join("")
              : '<p class="empty">Nenhum imóvel com esses filtros no momento. ' +
                'Troque a cidade ou o tipo, ou fale conosco no WhatsApp que procuramos para você.</p>';
            var count = document.getElementById("catalogo-count");
            if (count) count.textContent = lista.length + (lista.length === 1 ? " imóvel" : " imóveis") +
              (filtroCidade ? " em " + filtroCidade : "");
            var params = new URLSearchParams(location.search);
            if (filtroCidade) params.set("cidade", filtroCidade); else params.delete("cidade");
            if (filtroCat !== "todos") params.set("categoria", filtroCat); else params.delete("categoria");
            var qs = params.toString();
            history.replaceState(null, "", location.pathname + (qs ? "?" + qs : ""));
          };
          var boxCidade = document.getElementById("filtros-cidade");
          if (boxCidade && cidades.length >= 2) {
            boxCidade.innerHTML = '<span class="filters-label">' + icone("pin") + 'Cidade</span>' +
              '<button type="button" data-cidade="" aria-pressed="' + (!filtroCidade) + '">' + icone("grade") + 'Todas <span class="count">(' + IMOVEIS.length + ")</span></button>" +
              cidades.map(function (c) {
                return '<button type="button" data-cidade="' + esc(c.nome) +
                  '" aria-pressed="' + (filtroCidade === c.nome) + '">' + icone("pin") + esc(c.nome) +
                  ' <span class="count">(' + c.total + ")</span></button>";
              }).join("");
            boxCidade.hidden = false;
            boxCidade.querySelectorAll("button").forEach(function (b) {
              b.addEventListener("click", function () {
                filtroCidade = b.dataset.cidade || null;
                boxCidade.querySelectorAll("button").forEach(function (x) {
                  x.setAttribute("aria-pressed", x === b ? "true" : "false");
                });
                render();
              });
            });
          }
          var catUrl = new URLSearchParams(location.search).get("categoria");
          document.querySelectorAll(".filters:not(.filters-cidade) button").forEach(function (b) {
            if (catUrl && b.dataset.cat === catUrl) {
              filtroCat = catUrl;
              document.querySelectorAll(".filters:not(.filters-cidade) button").forEach(function (x) {
                x.setAttribute("aria-pressed", x === b ? "true" : "false");
              });
            }
            b.addEventListener("click", function () {
              filtroCat = b.dataset.cat;
              document.querySelectorAll(".filters:not(.filters-cidade) button").forEach(function (x) {
                x.setAttribute("aria-pressed", x === b ? "true" : "false");
              });
              render();
            });
          });
          render();
        }
        if (detalhe) {
          var id = new URLSearchParams(location.search).get("id");
          var im = IMOVEIS.filter(function (x) { return x.id === id; })[0];
          if (!im) {
            detalhe.innerHTML = '<div><h1 style="font-size:clamp(34px,6vw,52px)">Imóvel não encontrado</h1>' +
              '<p class="lede" style="margin:16px 0 24px">Ele pode ter sido vendido ou retirado do catálogo.</p>' +
              '<a class="btn btn-red" href="imoveis.html">Ver imóveis disponíveis</a></div>';
            return;
          }
          document.title = im.titulo + " — " + im.bairro + " | Du Corretor Imóveis Ltda";
          var msg = encodeURIComponent("Olá! Tenho interesse no imóvel \"" + im.titulo + "\" (" + im.bairro + ", " + im.cidade + ", " + (im.preco || "Consulte") + ") que vi no site da Du Corretor Imóveis Ltda. Pode me passar mais informações?");
          var specsObj = im.specs || {};
          var specs = Object.keys(specsObj).map(function (k) {
            return '<li><span class="spec-rotulo">' + iconeSpec(k) + esc(k) + "</span><strong>" + esc(specsObj[k]) + "</strong></li>";
          }).join("");
          var fotos = (im.fotos || []).map(safeFoto).filter(Boolean);
          var thumbs = fotos.map(function (f, i) {
            return '<button type="button" data-foto="' + esc(f) + '" aria-current="' + (i === 0) + '" aria-label="Ver foto ' + (i + 1) + '">' +
              '<img src="' + esc(f) + '" alt="" loading="lazy"></button>';
          }).join("");
          var selo = im.status === "vendido" ? '<span class="badge-sold badge-sold-detail">Vendido</span>' : "";
          detalhe.innerHTML =
            '<div><div class="gallery-wrap"><img class="gallery-main" id="foto-principal" src="' + esc(fotos[0] || "") + '" alt="Foto de ' + esc(im.titulo) + ", " + esc(im.bairro) + '">' + selo + "</div>" +
            '<p class="caption"><span class="com-icone">' + icone("pin") + esc(im.bairro) + " · " + esc(im.cidade) + '</span><span class="com-icone">' + icone("camera") + fotos.length + (fotos.length === 1 ? " foto" : " fotos") + "</span></p>" +
            '<div class="thumbs">' + thumbs + "</div></div>" +
            '<div class="detail-info"><p class="label">' + icone("pin") + esc(im.bairro) + " · " + esc(im.cidade) + "</p>" +
            "<h1>" + esc(im.titulo) + "</h1>" +
            '<p class="lede">' + esc(im.resumo) + "</p>" +
            '<p class="detail-price">' + esc(im.preco || "Consulte") + "</p>" +
            '<ul class="spec-list">' + specs + "</ul>" +
            '<div class="detail-cta">' +
            '<a class="btn btn-red" href="https://wa.me/' + WHATS + "?text=" + msg + '" target="_blank" rel="noopener">' + icone("calendario") + 'Agendar visita</a>' +
            '<a class="btn btn-outline" href="https://wa.me/' + WHATS + "?text=" + msg + '" target="_blank" rel="noopener">' + icone("whatsapp") + 'Falar no WhatsApp</a></div>' +
            '<p class="desc">' + esc(im.descricao) + "</p>" +
            '<p class="desc com-icone">' + icone("escudo") + '<span><strong>Du Corretor Imóveis Ltda</strong> · CRECI/MG - 6799 J</span></p></div>';
          detalhe.querySelectorAll(".thumbs button").forEach(function (b) {
            b.addEventListener("click", function () {
              document.getElementById("foto-principal").src = b.dataset.foto;
              detalhe.querySelectorAll(".thumbs button").forEach(function (x) {
                x.setAttribute("aria-current", x === b ? "true" : "false");
              });
            });
          });
        }
      })
      .catch(function () {
        var erro = '<p class="empty" role="alert">Não foi possível carregar os imóveis agora. ' +
          'Atualize a página ou fale conosco no <a class="link-arrow" href="https://wa.me/' + WHATS + '" target="_blank" rel="noopener">WhatsApp</a>.</p>';
        [destaques, catalogo, detalhe].forEach(function (el) { if (el) el.innerHTML = erro; });
      });
  }

  var form = document.getElementById("form-avaliacao");
  if (form) {
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var nome = document.getElementById("f-nome").value.trim();
      var fone = document.getElementById("f-whats").value.trim();
      var tipo = document.getElementById("f-tipo").value;
      var bairro = document.getElementById("f-bairro").value.trim();
      var texto = "Olá! Meu nome é " + nome + ". Quero uma avaliação do meu imóvel (" + tipo +
        (bairro ? ", no bairro " + bairro : "") + ") com a Du Corretor Imóveis Ltda." +
        (fone ? " Meu WhatsApp: " + fone + "." : "");
      window.open("https://wa.me/" + WHATS + "?text=" + encodeURIComponent(texto), "_blank", "noopener");
    });
  }
})();
