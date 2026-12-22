/* Du Corretor Imóveis Ltda — interações do site */
(function () {
  "use strict";
  var WHATS = "5533991927644";

  /* Menu mobile */
  var btn = document.querySelector(".menu-btn");
  var mobileNav = document.querySelector(".mobile-nav");
  if (btn && mobileNav) {
    btn.addEventListener("click", function () {
      var open = mobileNav.classList.toggle("open");
      btn.setAttribute("aria-expanded", open ? "true" : "false");
    });
  }

  /* Ano no rodapé */
  var year = document.getElementById("ano");
  if (year) year.textContent = new Date().getFullYear();

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function specsLine(im) {
    return Object.keys(im.specs).slice(0, 3).map(function (k) {
      return esc(k) + ": " + esc(im.specs[k]);
    }).join(" · ");
  }
  function listingHTML(im, i) {
    var num = ("0" + (i + 1)).slice(-2);
    return '<article class="listing">' +
      '<div class="num" aria-hidden="true">' + num + "</div>" +
      '<a href="imovel.html?id=' + encodeURIComponent(im.id) + '">' +
        '<img src="' + esc(im.fotos[0]) + '" alt="Foto ilustrativa de ' + esc(im.titulo) + ", " + esc(im.bairro) + '" loading="lazy"></a>' +
      "<div><h3>" + esc(im.titulo) + "</h3>" +
      '<p class="where">' + esc(im.bairro) + " · " + esc(im.cidade) + "</p>" +
      '<p class="specs">' + specsLine(im) + "</p></div>" +
      '<div class="price-col"><p class="price">' + esc(im.preco) + "</p>" +
      '<a class="link-arrow" href="imovel.html?id=' + encodeURIComponent(im.id) + '">Ver detalhes →</a></div>' +
      "</article>";
  }

  /* Destaques na página inicial */
  var destaques = document.getElementById("destaques");
  if (destaques && typeof IMOVEIS !== "undefined") {
    destaques.innerHTML = IMOVEIS.filter(function (im) { return im.destaque; })
      .map(listingHTML).join("");
  }

  /* Catálogo com filtros */
  var catalogo = document.getElementById("catalogo");
  if (catalogo && typeof IMOVEIS !== "undefined") {
    var render = function (cat) {
      var lista = cat === "todos" ? IMOVEIS : IMOVEIS.filter(function (im) { return im.categoria === cat; });
      catalogo.innerHTML = lista.length
        ? lista.map(listingHTML).join("")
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

  /* Página de detalhe (?id=) */
  var detalhe = document.getElementById("detalhe");
  if (detalhe && typeof IMOVEIS !== "undefined") {
    var id = new URLSearchParams(location.search).get("id");
    var im = IMOVEIS.filter(function (x) { return x.id === id; })[0] || IMOVEIS[0];
    document.title = im.titulo + " — " + im.bairro + " | Du Corretor Imóveis Ltda";
    var msg = encodeURIComponent("Olá! Tenho interesse no imóvel \"" + im.titulo + "\" (" + im.bairro + ", " + im.cidade + ", " + im.preco + ") que vi no site da Du Corretor Imóveis Ltda. Pode me passar mais informações?");
    var specs = Object.keys(im.specs).map(function (k) {
      return "<li><span>" + esc(k) + "</span><strong>" + esc(im.specs[k]) + "</strong></li>";
    }).join("");
    var thumbs = im.fotos.map(function (f, i) {
      return '<button type="button" data-foto="' + esc(f) + '" aria-current="' + (i === 0) + '" aria-label="Ver foto ' + (i + 1) + '">' +
        '<img src="' + esc(f) + '" alt="" loading="lazy"></button>';
    }).join("");
    detalhe.innerHTML =
      '<div><img class="gallery-main" id="foto-principal" src="' + esc(im.fotos[0]) + '" alt="Foto ilustrativa de ' + esc(im.titulo) + ", " + esc(im.bairro) + '">' +
      '<p class="caption"><span>Foto ilustrativa</span><span>' + esc(im.bairro) + " · " + esc(im.cidade) + "</span></p>" +
      '<div class="thumbs">' + thumbs + "</div></div>" +
      '<div class="detail-info"><p class="label">' + esc(im.bairro) + " · " + esc(im.cidade) + "</p>" +
      "<h1>" + esc(im.titulo) + "</h1>" +
      '<p class="lede">' + esc(im.resumo) + "</p>" +
      '<p class="detail-price">' + esc(im.preco) + "</p>" +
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

  /* Formulário de avaliação → WhatsApp */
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
