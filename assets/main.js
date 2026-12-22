/* Du Corretor Imóveis Ltda — interações do site
   Catálogo carregado de assets/imoveis.json (editável pelo painel admin.html). */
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
  function specsLine(im) {
    var specs = im.specs || {};
    return Object.keys(specs).slice(0, 3).map(function (k) {
      return esc(k) + ": " + esc(specs[k]);
    }).join(" · ");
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
      '<p class="where">' + esc(im.bairro) + " · " + esc(im.cidade) + "</p>" +
      '<p class="specs">' + specsLine(im) + "</p></div>" +
      '<div class="price-col"><p class="price">' + esc(im.preco || "Consulte") + "</p>" +
      '<a class="link-arrow" href="imovel.html?id=' + encodeURIComponent(im.id) + '">Ver detalhes →</a></div>' +
      "</article>";
  }

  var destaques = document.getElementById("destaques");
  var catalogo = document.getElementById("catalogo");
  var detalhe = document.getElementById("detalhe");

  if (destaques || catalogo || detalhe) {
    [destaques, catalogo, detalhe].forEach(function (el) {
      if (el) el.innerHTML = '<p class="empty" role="status">Carregando imóveis…</p>';
    });
    fetch("assets/imoveis.json", { cache: "no-cache" })
      .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
      .then(function (dados) {
        var IMOVEIS = (Array.isArray(dados) ? dados : []).filter(function (im) {
          return im && im.status !== "rascunho";
        });
        if (destaques) {
          var listaD = IMOVEIS.filter(function (im) { return im.destaque; });
          destaques.innerHTML = listaD.length ? listaD.map(listingHTML).join("")
            : '<p class="empty">Novos imóveis em breve. Fale conosco no WhatsApp.</p>';
        }
        if (catalogo) {
          var render = function (cat) {
            var lista = cat === "todos" ? IMOVEIS : IMOVEIS.filter(function (im) { return im.categoria === cat; });
            catalogo.innerHTML = lista.length ? lista.map(listingHTML).join("")
              : '<p class="empty">Nenhum imóvel nesta categoria no momento. Fale conosco no WhatsApp que procuramos para você.</p>';
            var count = document.getElementById("catalogo-count");
            if (count) count.textContent = lista.length + (lista.length === 1 ? " imóvel" : " imóveis");
          };
          document.querySelectorAll(".filters button").forEach(function (b) {
            b.addEventListener("click", function () {
              document.querySelectorAll(".filters button").forEach(function (x) {
                x.setAttribute("aria-pressed", x === b ? "true" : "false");
              });
              render(b.dataset.cat);
            });
          });
          render("todos");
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
            return "<li><span>" + esc(k) + "</span><strong>" + esc(specsObj[k]) + "</strong></li>";
          }).join("");
          var fotos = (im.fotos || []).map(safeFoto).filter(Boolean);
          var thumbs = fotos.map(function (f, i) {
            return '<button type="button" data-foto="' + esc(f) + '" aria-current="' + (i === 0) + '" aria-label="Ver foto ' + (i + 1) + '">' +
              '<img src="' + esc(f) + '" alt="" loading="lazy"></button>';
          }).join("");
          var selo = im.status === "vendido" ? '<span class="badge-sold badge-sold-detail">Vendido</span>' : "";
          detalhe.innerHTML =
            '<div><div class="gallery-wrap"><img class="gallery-main" id="foto-principal" src="' + esc(fotos[0] || "") + '" alt="Foto de ' + esc(im.titulo) + ", " + esc(im.bairro) + '">' + selo + "</div>" +
            '<p class="caption"><span>' + esc(im.bairro) + " · " + esc(im.cidade) + "</span><span>" + fotos.length + (fotos.length === 1 ? " foto" : " fotos") + "</span></p>" +
            '<div class="thumbs">' + thumbs + "</div></div>" +
            '<div class="detail-info"><p class="label">' + esc(im.bairro) + " · " + esc(im.cidade) + "</p>" +
            "<h1>" + esc(im.titulo) + "</h1>" +
            '<p class="lede">' + esc(im.resumo) + "</p>" +
            '<p class="detail-price">' + esc(im.preco || "Consulte") + "</p>" +
            '<ul class="spec-list">' + specs + "</ul>" +
            '<div class="detail-cta">' +
            '<a class="btn btn-red" href="https://wa.me/' + WHATS + "?text=" + msg + '" target="_blank" rel="noopener">Agendar visita</a>' +
            '<a class="btn btn-outline" href="https://wa.me/' + WHATS + "?text=" + msg + '" target="_blank" rel="noopener">Falar no WhatsApp</a></div>' +
            '<p class="desc">' + esc(im.descricao) + "</p>" +
            '<p class="desc"><strong>Du Corretor Imóveis Ltda</strong> · CRECI/MG - 6799 J</p></div>';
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
