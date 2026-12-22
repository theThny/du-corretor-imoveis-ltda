/* Du Corretor Imóveis Ltda — ícones SVG em linha (identidade do site).
   Uso: <span class="ic" data-icon="cama" aria-hidden="true"></span> no HTML,
   ou window.DuIcons.svg("cama") / DuIcons.specIcon("Dormitórios") no JS.
   Sem emoji, sem fonte externa: só traço, como nos grandes portais. */
(function () {
  "use strict";
  var P = {
    cama: '<path d="M3 18v-5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v5"/><path d="M3 18h18"/><path d="M5 21v-3M19 21v-3"/><rect x="5.5" y="7.5" width="5" height="3.5" rx="1"/><path d="M3 13V6"/>',
    banheiro: '<path d="M4 12h16v1.5A4.5 4.5 0 0 1 15.5 18h-7A4.5 4.5 0 0 1 4 13.5V12Z"/><path d="M6.5 18 5.5 21M17.5 18l1 3"/><path d="M7 12V5.5A2.5 2.5 0 0 1 9.5 3H11"/><path d="M8.5 7.5h.01M11 9.5h.01M8.5 10.5h.01"/>',
    carro: '<path d="M4 16 5.6 9.8A2 2 0 0 1 7.5 8.3h9a2 2 0 0 1 1.9 1.5L20 16"/><path d="M3.5 16h17v3.5h-2.3"/><path d="M3.5 19.5h2.3"/><path d="M8.2 19.5h7.6"/><circle cx="7" cy="17.8" r="1.7"/><circle cx="17" cy="17.8" r="1.7"/><path d="M7.5 12.5h9"/>',
    area: '<path d="M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5"/><rect x="9" y="9" width="6" height="6" stroke-dasharray="2.5 2.5"/>',
    arvore: '<circle cx="12" cy="8" r="4.5"/><path d="M12 12.5V21"/><path d="M12 16.5c-1.8 0-3-1.2-3.5-3M12 15c1.8 0 3-1.2 3.5-3"/><path d="M5 21h14"/>',
    banco: '<path d="M3.5 9.5 12 4l8.5 5.5"/><path d="M5 10v8M9.7 10v8M14.3 10v8M19 10v8"/><path d="M3.5 20.5h17"/><path d="M3.5 18h17"/>',
    documento: '<path d="M7 3h7l4 4v14H7Z"/><path d="M14 3v4h4"/><path d="m9.5 15 2 2 3.5-4"/>',
    permuta: '<path d="M4 7h13"/><path d="m14 4 3 3-3 3"/><path d="M20 17H7"/><path d="m10 14-3 3 3 3"/>',
    predio: '<rect x="6" y="3.5" width="12" height="17"/><path d="M10 20.5v-4h4v4"/><path d="M9.5 7h.01M12 7h.01M14.5 7h.01M9.5 10.5h.01M12 10.5h.01M14.5 10.5h.01M9.5 14h.01M14.5 14h.01"/>',
    dinheiro: '<rect x="3" y="6.5" width="18" height="11" rx="1.5"/><circle cx="12" cy="12" r="3"/><path d="M6.5 9.5h.01M17.5 14.5h.01"/>',
    raio: '<path d="M13 2.5 5 13.5h5L9.5 21.5 18 10h-5.5Z"/>',
    camadas: '<path d="m12 3.5 9 4.5-9 4.5-9-4.5Z"/><path d="m4.5 12.5 7.5 3.8 7.5-3.8"/><path d="m4.5 16.5 7.5 3.8 7.5-3.8"/>',
    loja: '<path d="M4.5 10 6 4.5h12L19.5 10"/><path d="M4.5 10a2.4 2.4 0 0 0 5 0 2.4 2.4 0 0 0 5 0 2.4 2.4 0 0 0 5 0"/><path d="M6 13.5V20h12v-6.5"/><path d="M10 20v-4h4v4"/>',
    lote: '<rect x="4" y="5" width="16" height="14" stroke-dasharray="3.5 3"/><path d="M12 15.5s-2.6-2.3-2.6-4.1a2.6 2.6 0 0 1 5.2 0c0 1.8-2.6 4.1-2.6 4.1Z"/><circle cx="12" cy="11.2" r=".9"/>',
    casa: '<path d="m4 11 8-7 8 7"/><path d="M6.5 9.5V20h11V9.5"/><path d="M10 20v-5h4v5"/>',
    sol: '<circle cx="12" cy="11" r="3.5"/><path d="M12 3.5v2M5 11H3M21 11h-2M6.8 5.8l1.4 1.4M17.2 5.8l-1.4 1.4"/><path d="M3.5 20.5h17"/><path d="M6 17.5h12"/>',
    bussola: '<circle cx="12" cy="12" r="8.5"/><path d="m15.5 8.5-2 5-5 2 2-5Z"/>',
    check: '<circle cx="12" cy="12" r="8.5"/><path d="m8.5 12.5 2.5 2.5 4.5-5.5"/>',
    escudo: '<path d="M12 3.5 5 6v5.5c0 4.5 3 7.6 7 9 4-1.4 7-4.5 7-9V6Z"/><path d="m9 11.8 2.2 2.2 4-4.5"/>',
    chave: '<circle cx="8" cy="15.5" r="4.5"/><path d="m11.3 12.2 8.2-8.2"/><path d="M16 7.5l3 3M13.5 10l2.5 2.5"/>',
    etiqueta: '<path d="M4 4h7l9 9-7 7-9-9Z"/><circle cx="8" cy="8" r="1.4"/>',
    pin: '<path d="M12 21s-6.5-5.6-6.5-10.5a6.5 6.5 0 0 1 13 0C18.5 15.4 12 21 12 21Z"/><circle cx="12" cy="10.3" r="2.4"/>',
    telefone: '<path d="M5.5 3.5h3l1.6 4.8-2.2 1.8a13.5 13.5 0 0 0 5.9 5.9l1.8-2.2 4.8 1.6v3a2 2 0 0 1-2.1 2A17.5 17.5 0 0 1 3.5 5.6a2 2 0 0 1 2-2.1Z"/>',
    whatsapp: '<path d="M20.5 11.8a8.5 8.5 0 0 1-12.6 7.5L3.5 20.5l1.3-4.3A8.5 8.5 0 1 1 20.5 11.8Z"/><path d="M9.2 8.6c.2-.5.5-.5.8-.5h.6c.2 0 .5 0 .6.4l.7 1.7c.1.2 0 .5-.2.7l-.6.7a6.8 6.8 0 0 0 2.6 2.6l.7-.6c.2-.2.5-.3.7-.2l1.7.7c.4.1.4.4.4.6v.6c0 .3 0 .6-.5.8-3.4 1-8.6-4.2-7.6-7.6Z"/>',
    instagram: '<rect x="4" y="4" width="16" height="16" rx="4.5"/><circle cx="12" cy="12" r="3.6"/><path d="M17.2 6.8h.01"/>',
    facebook: '<path d="M15.5 21v-7h2.6l.4-3h-3V9.1c0-.9.3-1.6 1.7-1.6h1.5V4.8c-.3 0-1.2-.1-2.3-.1-2.3 0-3.9 1.4-3.9 4V11H10v3h2.5v7Z"/>',
    relogio: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    estrela: '<path d="m12 3.8 2.6 5.3 5.9.8-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8L3.5 9.9l5.9-.8Z"/>',
    grade: '<rect x="4" y="4" width="7" height="7"/><rect x="13" y="4" width="7" height="7"/><rect x="4" y="13" width="7" height="7"/><rect x="13" y="13" width="7" height="7"/>',
    folha: '<path d="M5.5 19.5C5.5 11 11 5.5 19.5 4.5c-.8 8.5-6 14-14 15Z"/><path d="M5.5 19.5C8 14.5 12 10.5 17 7"/>',
    pessoas: '<circle cx="9" cy="8.5" r="3.5"/><path d="M3.5 20c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5"/><path d="M15.5 5.6a3.5 3.5 0 0 1 0 5.8M17.8 15.4c1.5.7 2.4 2.2 2.7 4.6"/>',
    balanca: '<path d="M12 4v13M8.5 20.5h7"/><path d="M5 7h14"/><circle cx="12" cy="5.2" r="1.2"/><path d="M5 7 2.8 12.5a3.4 3.4 0 0 0 4.4 0Z"/><path d="M19 7l-2.2 5.5a3.4 3.4 0 0 0 4.4 0Z"/>',
    prancheta: '<rect x="6" y="4.5" width="12" height="16.5" rx="1.5"/><path d="M9.5 4.5a2.5 2.5 0 0 1 5 0"/><path d="m9.3 14 2 2 3.6-4.2"/>',
    calendario: '<rect x="4" y="5.5" width="16" height="15"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/><path d="m9 15.5 2 2 4-4"/>',
    camera: '<path d="M4 8.5h3l1.8-2.5h6.4L17 8.5h3v11H4Z"/><circle cx="12" cy="13.5" r="3.4"/>',
    cadeado: '<rect x="5.5" y="10.5" width="13" height="9.5"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/><path d="M12 14.5v2"/>',
    sofa: '<path d="M6 11V8a3 3 0 0 1 3-3h6a3 3 0 0 1 3 3v3"/><path d="M4 13.5A1.8 1.8 0 0 1 7.6 13.5V15h8.8v-1.5A1.8 1.8 0 0 1 20 13.5V18H4Z"/><path d="M6 21v-3M18 21v-3"/>',
    cozinha: '<path d="M7 3.5v7M4.5 3.5v3.8a2.5 2.5 0 0 0 5 0V3.5M7 10.5v10"/><path d="M17.5 3.5c-1.8 1.6-2.6 4-2.6 6.4 0 2 .9 3.1 2.6 3.1v7.5"/>',
    piscina: '<path d="M3 15c2-1.8 4-1.8 6 0s4 1.8 6 0 4-1.8 6 0"/><path d="M3 19.5c2-1.8 4-1.8 6 0s4 1.8 6 0 4-1.8 6 0"/><path d="M8 12V5.5a2 2 0 0 1 4 0M14 12V5.5a2 2 0 0 1 4 0"/>',
    chama: '<path d="M12 3.5s5.5 4.6 5.5 9.5a5.5 5.5 0 0 1-11 0c0-2 1-3.8 2.3-5.4.4 1.2 1.1 2.1 2.2 2.7C10.7 7.8 11.2 5.4 12 3.5Z"/>',
    lavanderia: '<rect x="5.5" y="3.5" width="13" height="17" rx="1.5"/><circle cx="12" cy="13" r="4"/><path d="M8.5 6.5h.01M11 6.5h4.5"/>',
    porcentagem: '<path d="M18.5 5.5 5.5 18.5"/><circle cx="7.5" cy="7.5" r="2.6"/><circle cx="16.5" cy="16.5" r="2.6"/>',
    aperto: '<path d="m8.5 12.5 3 3a2.2 2.2 0 0 0 3.1 0l3.4-3.4"/><path d="M3.5 8.5 8 4l4.5 4.5L16 5l4.5 4.5-4 4"/><path d="m3.5 8.5 5 5"/>',
    lupa: '<circle cx="11" cy="11" r="6.5"/><path d="m20.5 20.5-4.6-4.6"/>'
  };

  function svg(nome, cls) {
    var inner = P[nome] || P.check;
    return '<svg class="' + (cls || "ic-svg") + '" viewBox="0 0 24 24" fill="none" ' +
      'stroke="currentColor" stroke-width="1.8" stroke-linecap="round" ' +
      'stroke-linejoin="round" aria-hidden="true" focusable="false">' + inner + "</svg>";
  }

  /* Chave de característica (specs) -> ícone, como nos grandes portais.
     Banheiro é só um exemplo: qualquer chave nova cai num ícone próprio
     ou no genérico elegante (check em círculo). */
  function specIcon(chave) {
    var k = String(chave || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
    var regras = [
      [/banheiro|suite|lavabo/, "banheiro"],
      [/dormitorio|quarto/, "cama"],
      [/vaga|garagem|estacionamento/, "carro"],
      [/financiamento|bancario|caixa/, "banco"],
      [/escritura|documento|registro|contrato/, "documento"],
      [/permuta|troca/, "permuta"],
      [/renda|aluguel|retorno/, "dinheiro"],
      [/parcelamento|parcela/, "porcentagem"],
      [/infraestrutura|luz|agua|esgoto|energia/, "raio"],
      [/comercia|loja/, "loja"],
      [/apartamento|unidade|predio|kitnet/, "predio"],
      [/lote|fundos/, "lote"],
      [/quintal|jardim|frutifera|arvore/, "arvore"],
      [/terraco|varanda|sacada|cobertura/, "sol"],
      [/cozinha|copa/, "cozinha"],
      [/sala|estar|tv/, "sofa"],
      [/piscina/, "piscina"],
      [/churrasqueira|fornalha/, "chama"],
      [/lavanderia|servico/, "lavanderia"],
      [/quantidade|andar|pavimento/, "camadas"],
      [/uso|finalidade|destino/, "bussola"],
      [/casa|morada|residencia/, "casa"],
      [/area|terreno|tamanho|alqueire|hectare|m2|metragem/, "area"]
    ];
    for (var i = 0; i < regras.length; i++) {
      if (regras[i][0].test(k)) return regras[i][1];
    }
    return "check";
  }

  function preencher(raiz) {
    (raiz || document).querySelectorAll("[data-icon]").forEach(function (el) {
      if (!el.firstChild) el.innerHTML = svg(el.getAttribute("data-icon"));
    });
  }

  window.DuIcons = { svg: svg, specIcon: specIcon, preencher: preencher, nomes: Object.keys(P) };
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function () { preencher(document); });
  } else {
    preencher(document);
  }
})();
