/* Cliente Supabase enxuto (Auth + REST + Storage via fetch, sem SDK)
   Du Corretor Imóveis Ltda — usado pelo site público e pelo painel /admin.
   Configuração em assets/config.js. Nenhum segredo aqui: só a chave anon. */
(function (global) {
  "use strict";

  var SESSION_KEY = "du_admin_session";
  var BUCKET = "fotos-imoveis";
  var PRIVATE_BUCKET = "fotos-imoveis-v2";
  var refreshPending = null;

  function config() {
    var c = global.DU_CONFIG || {};
    return {
      url: String(c.SUPABASE_URL || "").replace(/\/+$/, ""),
      anonKey: String(c.SUPABASE_ANON_KEY || "")
    };
  }
  function isConfigured() {
    var c = config();
    return /^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(c.url) &&
      c.anonKey.length > 20 && c.anonKey.indexOf("COLE") === -1;
  }

  /* ---------- sessão isolada por aba, com renovação automática ---------- */
  function getSession() {
    try {
      var raw = global.sessionStorage && global.sessionStorage.getItem(SESSION_KEY);
      var s = raw ? JSON.parse(raw) : null;
      return (s && s.access_token && s.refresh_token) ? s : null;
    } catch (e) { return null; }
  }
  function setSession(s) {
    try {
      if (s) global.sessionStorage.setItem(SESSION_KEY, JSON.stringify(s));
      else global.sessionStorage.removeItem(SESSION_KEY);
    } catch (e) { /* navegador sem storage: sessão dura só a aba */ }
  }
  try { global.localStorage?.removeItem(SESSION_KEY); } catch (e) { /* armazenamento indisponível */ }
  function sessionFromAuth(data) {
    return {
      access_token: data.access_token,
      refresh_token: data.refresh_token,
      expires_at: Math.floor(Date.now() / 1000) + (data.expires_in || 3600),
      user: data.user ? { id: data.user.id, email: data.user.email } : null
    };
  }

  function parseBody(r) {
    return r.text().then(function (txt) {
      var data = null;
      try { data = txt ? JSON.parse(txt) : null; } catch (e) { /* não-JSON */ }
      return { ok: r.ok, status: r.status, data: data };
    });
  }
  function networkError() {
    var err = new Error("Sem conexão com o servidor. Confira a internet e tente de novo.");
    err.network = true;
    return err;
  }
  function apiError(status, data, contexto) {
    var msg = (data && (data.message || data.error_description || data.msg || data.error)) || "";
    var err;
    if (status === 400 && /invalid login credentials/i.test(msg)) {
      err = new Error("E-mail ou senha incorretos. Confira e tente de novo.");
    } else if (status === 400 && /email not confirmed/i.test(msg)) {
      err = new Error("Este e-mail ainda não foi confirmado. Peça para o responsável confirmar o usuário no Supabase.");
    } else if (status === 401 || status === 403) {
      err = new Error(contexto === "login"
        ? "E-mail ou senha incorretos. Confira e tente de novo."
        : "Sua sessão expirou ou você não tem permissão de administrador. Saia e entre de novo; se continuar, peça para conferirem seu acesso.");
    } else if (status === 409 || /duplicate key|already exists/i.test(msg)) {
      err = new Error("Já existe um imóvel com esse endereço no site. Mude o título ou o endereço.");
    } else if (status === 429) {
      err = new Error("Muitas tentativas em pouco tempo. Aguarde um minuto e tente de novo.");
    } else {
      err = new Error("O servidor respondeu com erro " + status + ". Confira os dados e tente novamente.");
    }
    err.status = status;
    err.data = data;
    return err;
  }

  function request(path, opts) {
    opts = opts || {};
    var c = config();
    var headers = { "apikey": c.anonKey };
    if (opts.auth !== false) {
      var s = getSession();
      var token = opts.token || (s && s.access_token) || c.anonKey;
      if (!token.startsWith("sb_publishable_")) headers["Authorization"] = "Bearer " + token;
    }
    if (opts.json !== undefined) headers["Content-Type"] = "application/json";
    if (opts.contentType) headers["Content-Type"] = opts.contentType;
    if (opts.prefer) headers["Prefer"] = opts.prefer;
    if (opts.upsert) headers["x-upsert"] = "true";
    var fetchOpts = {
      method: opts.method || "GET",
      headers: headers,
      body: opts.json !== undefined ? JSON.stringify(opts.json) : opts.body
    };
    if (opts.signal) fetchOpts.signal = opts.signal;
    return global.fetch(c.url + path, fetchOpts).then(parseBody, function () { throw networkError(); })
      .then(function (res) {
        if (res.ok) return res.data;
        /* Sessão vencida: renova uma vez e repete a chamada. */
        if ((res.status === 401) && opts.auth !== false && !opts.token && !opts._retried && getSession()) {
          return refreshSession().then(function () {
            var retry = {};
            for (var k in opts) retry[k] = opts[k];
            retry._retried = true;
            return request(path, retry);
          });
        }
        throw apiError(res.status, res.data, opts.contexto);
      });
  }

  /* ---------- Auth ---------- */
  function login(email, password) {
    return request("/auth/v1/token?grant_type=password", {
      method: "POST", auth: false, contexto: "login",
      json: { email: email, password: password }
    }).then(function (data) {
      var s = sessionFromAuth(data);
      setSession(s);
      return s;
    });
  }
  function refreshSession() {
    if (refreshPending) return refreshPending;
    var s = getSession();
    if (!s) return Promise.reject(apiError(401, null));
    refreshPending = request("/auth/v1/token?grant_type=refresh_token", {
      method: "POST", auth: false,
      json: { refresh_token: s.refresh_token }
    }).then(function (data) {
      var nova = sessionFromAuth(data);
      if (!nova.user && s.user) nova.user = s.user;
      if (getSession()?.refresh_token !== s.refresh_token) throw apiError(401, null);
      setSession(nova);
      return nova;
    }).catch(function (err) {
      if (getSession()?.refresh_token === s.refresh_token && !err.network && err.status < 500) setSession(null);
      throw err;
    }).finally(function () { refreshPending = null; });
    return refreshPending;
  }
  /* Garante sessão válida (renova se estiver perto de vencer). */
  function ensureSession() {
    var s = getSession();
    if (!s) return Promise.resolve(null);
    if (s.expires_at && s.expires_at - Math.floor(Date.now() / 1000) > 60) {
      return Promise.resolve(s);
    }
    return refreshSession().catch(function () { return null; });
  }
  function logout() {
    var s = getSession();
    setSession(null);
    if (!s || !isConfigured()) return Promise.resolve();
    return request("/auth/v1/logout", { method: "POST", token: s.access_token, json: {} })
      .catch(function () { /* sessão local já foi apagada */ });
  }
  function recoverPassword(email, redirectTo) {
    var path = "/auth/v1/recover" + (redirectTo ? "?redirect_to=" + encodeURIComponent(redirectTo) : "");
    return request(path, { method: "POST", auth: false, json: { email: email } });
  }
  function updatePassword(newPassword, accessToken) {
    return request("/auth/v1/user", {
      method: "PUT", token: accessToken, json: { password: newPassword }
    });
  }

  /* ---------- imóveis (REST) ---------- */
  var COLUNAS = "id,titulo,categoria,status,destaque,bairro,cidade,preco,resumo,descricao,specs,fotos,ordem,created_at,updated_at";
  function columns() {
    return COLUNAS + (global.DU_CONFIG?.V2_SCHEMA
      ? ",preco_centavos,area_m2,dormitorios,banheiros,vagas,finalidade,publicado_em,fotos_origem,localizacao_aproximada" : "");
  }
  async function readListings(query, options) {
    var records = [];
    for (var offset = 0; ; offset += 200) {
      var page = await request("/rest/v1/imoveis?select=" + columns() + query + "&order=ordem.asc,created_at.asc,id.asc&limit=200&offset=" + offset, options);
      if (!Array.isArray(page)) throw new Error("O servidor não retornou uma lista de imóveis.");
      records.push(...page);
      if (page.length < 200) return records;
    }
  }
  function listPublic(signal) {
    return readListings("&status=in.(publicado,reservado,vendido,locado)", { token: config().anonKey, signal: signal });
  }
  function listAll() { return readListings("", {}); }
  function saveImovel(im, current) {
    var path = "/rest/v1/imoveis";
    if (current) {
      path += "?id=eq." + encodeURIComponent(current.id);
      if (current.updated_at) path += "&updated_at=eq." + encodeURIComponent(current.updated_at);
      im = { ...im };
      delete im.id;
    }
    path += (current ? "&" : "?") + "select=" + columns();
    return request(path, {
      method: current ? "PATCH" : "POST", prefer: "return=representation", json: im
    }).then(function (rows) {
      if (!rows?.[0]) throw new Error("O registro mudou em outra sessão. Preserve suas edições e recarregue o catálogo antes de salvar.");
      return rows[0];
    });
  }
  function historyFor(id) {
    return request("/rest/v1/imovel_historico?select=acao,criado_em,estado_anterior,estado_novo,campos_alterados&imovel_id=eq." +
      encodeURIComponent(id) + "&order=criado_em.desc&limit=12", {});
  }
  /* Confere se o usuário logado está na lista de administradores. */
  function checkAdmin(userId) {
    return request("/rest/v1/administradores?select=user_id&user_id=eq." +
      encodeURIComponent(userId), {})
      .then(function (rows) { return !!(rows && rows.length); });
  }
  /* ---------- fotos (Storage) ---------- */
  function publicFotoUrl(path) {
    return config().url + "/storage/v1/object/public/" + BUCKET + "/" + path;
  }
  function uploadFoto(path, blob) {
    var privateMedia = global.DU_CONFIG?.PRIVATE_MEDIA;
    if (global.DU_CONFIG?.V2_SCHEMA && !privateMedia) return Promise.reject(new Error("O armazenamento privado não está configurado."));
    var bucket = privateMedia ? PRIVATE_BUCKET : BUCKET;
    return request("/storage/v1/object/" + bucket + "/" + path, {
      method: "POST", body: blob, contentType: "image/jpeg"
    }).then(function () { return privateMedia ? "du-media:" + path : publicFotoUrl(path); });
  }
  async function previewFoto(value) {
    if (!/^du-media:[a-z0-9]+(?:-[a-z0-9]+)*\/[a-z0-9-]+\.jpg$/.test(value)) return value;
    var session = await ensureSession();
    if (!session) throw apiError(401, null);
    var c = config();
    var response = await global.fetch(c.url + "/storage/v1/object/authenticated/" + PRIVATE_BUCKET + "/" + value.slice(9), {
      headers: { apikey: c.anonKey, Authorization: "Bearer " + session.access_token }
    });
    if (!response.ok) throw apiError(response.status, null);
    return URL.createObjectURL(await response.blob());
  }

  var api = {
    BUCKET: BUCKET,
    config: config,
    isConfigured: isConfigured,
    getSession: getSession,
    ensureSession: ensureSession,
    login: login,
    logout: logout,
    recoverPassword: recoverPassword,
    updatePassword: updatePassword,
    listPublic: listPublic,
    listAll: listAll,
    saveImovel: saveImovel,
    historyFor: historyFor,
    checkAdmin: checkAdmin,
    publicFotoUrl: publicFotoUrl,
    uploadFoto: uploadFoto,
    previewFoto: previewFoto,
    _apiError: apiError
  };

  global.DuSupabase = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
