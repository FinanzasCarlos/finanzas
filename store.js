/* Acceso a Supabase (login + base de datos) sin librerías externas. */
(function (root) {
  "use strict";
  function makeStore(cfg) {
  const LSK = "fin_session";
  let sess = null; try { sess = JSON.parse(localStorage.getItem(LSK) || "null"); } catch (e) { sess = null; }
  const saveSess = (s) => { sess = s; try { s ? localStorage.setItem(LSK, JSON.stringify(s)) : localStorage.removeItem(LSK); } catch (e) { /* sin almacenamiento */ } };

  async function authReq(grant, body) {
    const r = await fetch(`${cfg.url}/auth/v1/token?grant_type=${grant}`, { method: "POST", headers: { apikey: cfg.key, "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { if (grant === "refresh_token") saveSess(null); throw new Error(j.error_description || j.msg || j.message || "Error " + r.status); }
    saveSess({ access_token: j.access_token, refresh_token: j.refresh_token, expires_at: Date.now() + (j.expires_in || 3600) * 1000 - 60000 });
  }
  const signIn = (email, password) => authReq("password", { email, password });
  const refresh = () => { if (!sess) throw new Error("Sin sesión"); return authReq("refresh_token", { refresh_token: sess.refresh_token }); };
  const signOut = () => saveSess(null);
  const hasSession = () => !!sess;

  async function api(path, opt, retry) {
    opt = opt || {}; if (retry === undefined) retry = true;
    if (!sess) throw new Error("Sin sesión");
    if (Date.now() > sess.expires_at) await refresh();
    const r = await fetch(`${cfg.url}/rest/v1/${path}`, { method: opt.method || "GET", headers: Object.assign({ apikey: cfg.key, Authorization: "Bearer " + sess.access_token, "Content-Type": "application/json" }, opt.headers || {}), body: opt.body === undefined ? undefined : JSON.stringify(opt.body) });
    if (r.status === 401 && retry) { await refresh(); return api(path, opt, false); }
    if (!r.ok) { const t = await r.text(); throw new Error(`Error ${r.status}: ${t.slice(0, 300)}`); }
    const t = await r.text(); return t ? JSON.parse(t) : null;
  }

  const toApp = (r) => ({ id: Number(r.id), fecha: r.fecha, mesCobee: r.mes_cobee || "", cuenta: r.cuenta, tipo: r.tipo, cat: r.categoria || "", concepto: r.concepto || "", importe: Number(r.importe),
    vinc: r.vinculado == null ? null : Number(r.vinculado), grupo: r.grupo == null ? null : Number(r.grupo), revisar: r.revisar || "", filaOrig: r.fila_original == null ? null : Number(r.fila_original), catAnt: r.cat_anterior || "", inmueble: r.inmueble == null ? null : Number(r.inmueble) });
  const toDb = (d) => Object.assign({ id: d.id, fecha: d.fecha, mes_cobee: d.mesCobee || "", cuenta: d.cuenta, tipo: d.tipo, categoria: d.cat || "", concepto: d.concepto || "", importe: d.importe,
    vinculado: d.vinc == null ? null : d.vinc, grupo: d.grupo == null ? null : d.grupo, revisar: d.revisar || "", fila_original: d.filaOrig == null ? null : d.filaOrig, cat_anterior: d.catAnt || "" }, d.inmueble ? { inmueble: d.inmueble } : {});

  const KV = ["cuentas", "listas", "fianza", "invMeta", "invAport", "invValor", "hipoteca", "pendientes", "inmuebles", "onboarding", "perfil"];
  async function loadAll() {
    const datos = []; const PAGE = 1000;
    for (let off = 0; ; off += PAGE) {
      const rows = await api(`datos?select=*&order=id.asc&limit=${PAGE}&offset=${off}`);
      rows.forEach((r) => datos.push(toApp(r))); if (rows.length < PAGE) break;
    }
    const kvRows = await api("kv?select=key,value"), kv = {}; kvRows.forEach((r) => { kv[r.key] = r.value; });
    if (!kv.cuentas) return null; // base vacía: hay que importar
    const seed = { datos }; KV.forEach((k) => { seed[k] = kv[k]; });
    return seed;
  }
  const saveKV = (key, value) => api("kv?on_conflict=key", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: { key, value, updated_at: new Date().toISOString() } });
  async function insertDatos(rows) { for (let i = 0; i < rows.length; i += 500) await api("datos", { method: "POST", headers: { Prefer: "return=minimal" }, body: rows.slice(i, i + 500).map(toDb) }); }
  const updateDato = (d) => api(`datos?id=eq.${d.id}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: toDb(d) });
  const renameCat = (a, b) => api(`datos?categoria=eq.${encodeURIComponent(a)}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: { categoria: b } });
  const deleteDatos = (ids) => api(`datos?id=in.(${ids.join(",")})`, { method: "DELETE", headers: { Prefer: "return=minimal" } });
  async function importSeed(seed, progress) {
    for (let i = 0; i < seed.datos.length; i += 500) { await insertDatos(seed.datos.slice(i, i + 500)); progress && progress(Math.min(i + 500, seed.datos.length), seed.datos.length); }
    for (const k of KV) if (seed[k] !== undefined && seed[k] !== null) await saveKV(k, seed[k]);
  }
  return { signIn, signOut, hasSession, refresh, loadAll, saveKV, insertDatos, updateDato, renameCat, deleteDatos, importSeed, KV };
  }
  root.FinCloud = makeStore;
  if (root.FIN_CONFIG && root.FIN_CONFIG.url) root.FinStore = makeStore(root.FIN_CONFIG);
})(window);
