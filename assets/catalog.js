/* Data contract shared by the browser, admin and public renderer. */
(function (root) {
  "use strict";
  const categories = Object.freeze({ casas: "Casas", lotes: "Lotes", chacaras: "Chácaras e sítios", comercial: "Comercial" });
  const statuses = Object.freeze({ publicado: "Disponível", reservado: "Reservado", vendido: "Vendido", locado: "Locado", rascunho: "Rascunho", arquivado: "Arquivado" });
  const publicStatuses = ["publicado", "reservado", "vendido", "locado"];
  const currency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 2 });
  const filterKeys = ["q", "cidade", "bairro", "categoria", "min", "max", "area", "quartos", "banheiros", "vagas", "finalidade", "ordem"];

  function fold(value) {
    return String(value ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
  }
  function number(value) {
    if (value == null || String(value).trim() === "") return null;
    const parsed = Number(value);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
  }
  function priceCents(im) {
    const stored = number(im.preco_centavos);
    if (Number.isSafeInteger(stored)) return stored;
    const match = String(im.preco ?? "").trim().match(/^R\$\s*(\d+|\d{1,3}(?:\.\d{3})+)(?:,(\d{2}))?$/);
    if (!match) return null;
    const cents = Number(match[1].replace(/\./g, "")) * 100 + Number(match[2] || 0);
    return Number.isSafeInteger(cents) ? cents : null;
  }
  function price(im) {
    const cents = priceCents(im);
    return cents === null ? (im.preco || "Sob consulta") : currency.format(cents / 100);
  }
  function measurement(im) {
    const area = number(im.area_m2);
    if (area !== null) return area;
    const specs = Object.entries(im.specs || {}).find(([key]) => ["area do terreno", "area", "terreno"].includes(fold(key)));
    const match = String(specs?.[1] ?? "").trim().match(/^(\d+|\d{1,3}(?:\.\d{3})+)(?:,(\d+))?\s*m[²2]$/i);
    return match ? number(match[1].replace(/\./g, "") + (match[2] ? "." + match[2] : "")) : null;
  }
  const countLabels = { dormitorios: ["dormitorios", "quartos"], banheiros: ["banheiros"], vagas: ["vagas", "garagem"] };
  function count(im, key) {
    const known = number(im[key]);
    if (Number.isSafeInteger(known)) return known;
    const row = Object.entries(im.specs || {}).find(([label]) => countLabels[key].includes(fold(label)));
    return /^\d+$/.test(String(row?.[1]).trim()) ? number(row[1]) : null;
  }
  function locationMatch(actual, query) {
    const expected = fold(query);
    const value = fold(actual);
    return value === expected || value.split("/")[0] === expected ||
      value.replace(/^bairro\s+/, "") === expected.replace(/^bairro\s+/, "");
  }
  function visible(rows) {
    return rows.filter(im => im && typeof im.id === "string" && im.id && im.titulo && publicStatuses.includes(im.status));
  }
  function filter(rows, params) {
    const q = fold(params.get("q")).split(/\s+/).filter(Boolean);
    const min = number(params.get("min"));
    const max = number(params.get("max"));
    const area = number(params.get("area"));
    const requirements = [["quartos", "dormitorios"], ["banheiros", "banheiros"], ["vagas", "vagas"]];
    const result = rows.filter(im => {
      if (im.status !== "publicado") return false;
      for (const field of ["cidade", "bairro"]) {
        if (params.get(field) && !locationMatch(im[field], params.get(field))) return false;
      }
      const category = params.get("categoria");
      if (category && category !== "todos" && im.categoria !== category) return false;
      if (params.get("finalidade") && im.finalidade !== params.get("finalidade")) return false;
      const content = fold([im.titulo, im.bairro, im.cidade, im.resumo, im.descricao, categories[im.categoria],
        ...Object.entries(im.specs || {}).flat()].join(" "));
      if (!q.every(term => content.includes(term))) return false;
      const cents = priceCents(im);
      if ((min !== null && (cents === null || cents < min * 100)) || (max !== null && (cents === null || cents > max * 100))) return false;
      const size = measurement(im);
      if (area !== null && (size === null || size < area)) return false;
      return requirements.every(([param, key]) => {
        const wanted = number(params.get(param));
        const actual = count(im, key);
        return wanted === null || (actual !== null && actual >= wanted);
      });
    });
    const order = params.get("ordem");
    if (order === "menor" || order === "maior") {
      const direction = order === "maior" ? -1 : 1;
      result.sort((a, b) => {
        const first = priceCents(a);
        const second = priceCents(b);
        if (first === null || second === null) return Number(first === null) - Number(second === null);
        return direction * (first - second);
      });
    } else if (order === "novos") {
      const date = im => Date.parse(im.publicado_em || im.created_at || "") || 0;
      result.sort((a, b) => date(b) - date(a));
    }
    return result;
  }
  function options(rows, key, city) {
    return [...new Set(rows.filter(im => !city || locationMatch(im.cidade, city))
      .map(im => im[key]?.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, "pt-BR"));
  }
  function similar(rows, im) {
    const score = row => Number(locationMatch(row.cidade, im.cidade)) * 3 + Number(row.categoria === im.categoria) * 2;
    return rows.filter(row => row.status === "publicado" && row.id !== im.id && score(row) > 0)
      .sort((a, b) => score(b) - score(a) ||
        Math.abs((priceCents(a) ?? Infinity) - (priceCents(im) ?? 0)) -
        Math.abs((priceCents(b) ?? Infinity) - (priceCents(im) ?? 0))).slice(0, 3);
  }
  const api = { categories, statuses, publicStatuses, filterKeys, fold, number, priceCents, price, measurement, count, visible, filter, options, similar };
  if (typeof module === "object") module.exports = api;
  else root.DuCatalog = api;
})(globalThis);
