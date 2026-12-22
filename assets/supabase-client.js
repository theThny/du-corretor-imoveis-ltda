/* Cliente Supabase enxuto (Auth + REST + Storage via fetch, sem SDK)
   Du Corretor Imóveis Ltda — usado pelo site público e pelo painel /admin.
   Configuração em assets/config.js. Nenhum segredo aqui: só a chave anon. */
(function (global) {
  "use strict";

  var SESSION_KEY = "du_admin_session";
  var BUCKET = "fotos-imoveis";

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

  /* ---------- sessão (localStorage, com renovação automática) ---------- */
  function getSession() {
    try {
      var raw = global.localStorage && global.localStorage.getItem(SESSION_KEY);
      var s = raw ? JSON.parse(raw) : null;
      return (s && s.access_token && s.refresh_token) ? s : null;
    } catch (e) { return null; }
  }
  function setSession(s) {
    try {
      if (s) global.localStorage.setItem(SESSION_KEY, JSON.stringify(s));
      else global.localStorage.removeItem(SESSION_KEY);
    } catch (e) { /* navegador sem storage: sessão dura só a aba */ }
  }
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
      err = new Error("O servidor respondeu com erro " + status + (msg ? " (" + msg + ")" : "") + ". Tente de novo em instantes.");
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
      headers["Authorization"] = "Bearer " + (opts.token || (s && s.access_token) || c.anonKey);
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
    var s = getSession();
    if (!s) return Promise.reject(apiError(401, null));
    return request("/auth/v1/token?grant_type=refresh_token", {
      method: "POST", auth: false,
      json: { refresh_token: s.refresh_token }
    }).then(function (data) {
      var nova = sessionFromAuth(data);
      if (!nova.user && s.user) nova.user = s.user;
      setSession(nova);
      return nova;
    }).catch(function (err) {
      setSession(null);
      throw err;
    });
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
  var COLUNAS = "id,titulo,categoria,status,destaque,bairro,cidade,preco,resumo,descricao,specs,fotos,ordem";
  function listPublic(signal) {
    return request("/rest/v1/imoveis?select=" + COLUNAS +
      "&status=neq.rascunho&order=ordem.asc,created_at.asc",
      { token: config().anonKey, signal: signal });
  }
  function listAll() {
    return request("/rest/v1/imoveis?select=" + COLUNAS + "&order=ordem.asc,created_at.asc", {});
  }
  function upsertImovel(im) {
    return request("/rest/v1/imoveis?on_conflict=id", {
      method: "POST",
      prefer: "resolution=merge-duplicates,return=representation",
      json: [im]
    }).then(function (rows) { return rows && rows[0]; });
  }
  /* Confere se o usuário logado está na lista de administradores. */
  function checkAdmin(userId) {
    return request("/rest/v1/administradores?select=user_id&user_id=eq." +
      encodeURIComponent(userId), {})
      .then(function (rows) { return !!(rows && rows.length); });
  }
  function deleteImovel(id) {
    return request("/rest/v1/imoveis?id=eq." + encodeURIComponent(id), {
      method: "DELETE", prefer: "return=minimal"
    });
  }

  /* ---------- fotos (Storage) ---------- */
  function publicFotoUrl(path) {
    return config().url + "/storage/v1/object/public/" + BUCKET + "/" + path;
  }
  function storagePathFromUrl(url) {
    var marca = "/storage/v1/object/public/" + BUCKET + "/";
    var i = String(url || "").indexOf(marca);
    return i === -1 ? null : decodeURIComponent(String(url).slice(i + marca.length));
  }
  function uploadFoto(path, blob) {
    return request("/storage/v1/object/" + BUCKET + "/" + path, {
      method: "POST", body: blob, contentType: "image/jpeg"
    }).then(function () { return publicFotoUrl(path); });
  }
  function deleteFotos(paths) {
    if (!paths || !paths.length) return Promise.resolve();
    return request("/storage/v1/object/" + BUCKET, {
      method: "DELETE", json: { prefixes: paths }
    });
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
    upsertImovel: upsertImovel,
    checkAdmin: checkAdmin,
    deleteImovel: deleteImovel,
    publicFotoUrl: publicFotoUrl,
    storagePathFromUrl: storagePathFromUrl,
    uploadFoto: uploadFoto,
    deleteFotos: deleteFotos,
    _apiError: apiError
  };

  global.DuSupabase = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
