/* Almacenamiento local (modo genérico): los datos viven solo en este dispositivo (IndexedDB). Misma interfaz que store.js. */
(function (root) {
  "use strict";
  if (!root.FIN_CONFIG || root.FIN_CONFIG.mode !== "local") return;
  const KV = ["cuentas", "listas", "fianza", "invMeta", "invAport", "invValor", "hipoteca", "pendientes", "inmuebles", "onboarding", "perfil"];
  const DB = "finanzas_local", ST = "s";
  let mem = {}, idb = null, usaIdb = false;
  const abrir = () => new Promise((ok) => {
    try {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(ST);
      r.onsuccess = () => { idb = r.result; usaIdb = true; ok(); };
      r.onerror = () => ok(); r.onblocked = () => ok();
    } catch (e) { ok(); }
  });
  const ready = abrir();
  const idbGet = (k) => new Promise((ok, ko) => { const q = idb.transaction(ST).objectStore(ST).get(k); q.onsuccess = () => ok(q.result); q.onerror = () => ko(q.error); });
  const idbSet = (k, v) => new Promise((ok, ko) => { const t = idb.transaction(ST, "readwrite"); t.objectStore(ST).put(v, k); t.oncomplete = () => ok(); t.onerror = () => ko(t.error); t.onabort = () => ko(t.error); });
  const idbClear = () => new Promise((ok, ko) => { const t = idb.transaction(ST, "readwrite"); t.objectStore(ST).clear(); t.oncomplete = () => ok(); t.onerror = () => ko(t.error); });
  async function get(k) {
    await ready;
    if (usaIdb) return idbGet(k);
    try { const x = localStorage.getItem("fin_local_" + k); return x == null ? undefined : JSON.parse(x); } catch (e) { return mem[k]; }
  }
  async function set(k, v) {
    await ready;
    if (usaIdb) return idbSet(k, v);
    try { localStorage.setItem("fin_local_" + k, JSON.stringify(v)); } catch (e) { mem[k] = v; }
  }
  const VACIO = () => ({ datos: [], cuentas: [], listas: [{ grupo: "Otro", cat: "Sin categorizar", presupuesto: null, period: "Mensual", extra: null }], fianza: null, invMeta: [], invAport: [], invValor: [], hipoteca: null, pendientes: [], inmuebles: [] });

  async function loadAll() {
    const seed = VACIO(); const d = await get("datos"); if (Array.isArray(d)) seed.datos = d;
    for (const k of KV) { const v = await get(k); if (v !== undefined) seed[k] = v; }
    if (!(await get("creado"))) await set("creado", new Date().toISOString());
    return seed;
  }
  const saveKV = (key, value) => set(key, value === undefined ? null : value);
  async function insertDatos(rows) { const d = (await get("datos")) || []; await set("datos", d.concat(rows)); }
  async function updateDato(x) { const d = (await get("datos")) || [], i = d.findIndex((r) => r.id === x.id); if (i >= 0) d[i] = x; else d.push(x); await set("datos", d); }
  async function renameCat(a, b) { const d = ((await get("datos")) || []).map((r) => (r.cat === a ? Object.assign({}, r, { cat: b }) : r)); await set("datos", d); }
  async function deleteDatos(ids) { const s = new Set(ids); const d = ((await get("datos")) || []).filter((r) => !s.has(r.id)); await set("datos", d); }
  async function importSeed(seed) { const d = Array.isArray(seed.datos) ? seed.datos : []; await set("datos", d); for (const k of KV) if (seed[k] !== undefined) await set(k, seed[k]); }
  async function wipe() { await ready; if (usaIdb) await idbClear(); else { try { Object.keys(localStorage).filter((k) => k.indexOf("fin_local_") === 0).forEach((k) => localStorage.removeItem(k)); } catch (e) { /* */ } } mem = {}; }
  const persistir = () => { try { return navigator.storage && navigator.storage.persist ? navigator.storage.persist() : Promise.resolve(false); } catch (e) { return Promise.resolve(false); } };
  async function creado() { return get("creado"); }

  root.FinStore = { local: true, hasSession: () => true, signIn: async () => {}, signOut: () => {}, refresh: async () => {}, loadAll, saveKV, insertDatos, updateDato, renameCat, deleteDatos, importSeed, wipe, persistir, creado, KV, usaIdb: () => usaIdb };
})(window);
