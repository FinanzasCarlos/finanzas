/* Arranque: login con Supabase, carga de datos (o importación inicial) y lanzamiento de la app. */
(function () {
  const $ = (s) => document.querySelector(s), S = window.FinStore;
  const load = (src) => new Promise((ok, ko) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = ko; document.body.appendChild(s); });
  const show = (id) => { $("#lock").style.display = "flex"; [["sLoad", "#sLoad"], ["sLogin", "#loginForm"], ["sImport", "#importForm"], ["sInstall", "#installBox"]].forEach(([x, sel]) => { $(sel).style.display = x === id ? "flex" : "none"; }); };
  let seedDb = null;

  async function start(seed) {
    window.SEED = seed; $("#lock").style.display = "none";
    for (const f of ["engine.js", "charts.js", "parser.js", "llm.js", "app.js"]) await load(f);
  }
  async function cargar() {
    show("sLoad"); $("#loadMsg").textContent = "Cargando tus datos…";
    try {
      const seed = await S.loadAll();
      if (seed) return start(seed);
      show("sImport");
    } catch (e) {
      if (!S.hasSession()) { show("sLogin"); return; }
      show("sLoad"); $("#loadMsg").innerHTML = "No se pudieron cargar los datos: " + e.message.replace(/</g, "&lt;") + '<br><button class="btn" onclick="location.reload()">Reintentar</button>';
    }
  }
  $("#loginForm").addEventListener("submit", async (e) => {
    e.preventDefault(); const m = $("#loginMsg"); m.textContent = "Entrando…";
    try { await S.signIn($("#loginMail").value.trim(), $("#loginPass").value); m.textContent = ""; await cargar(); }
    catch (err) { m.textContent = "No se pudo entrar: " + err.message; }
  });
  $("#importForm").addEventListener("submit", async (e) => {
    e.preventDefault(); const m = $("#importMsg"); m.textContent = "Descifrando…";
    try {
      const pkg = await (await fetch("data.enc", { cache: "no-cache" })).json(), k = await FinCrypto.key($("#importPass").value, FinCrypto.unb64(pkg.s));
      let text; try { text = await FinCrypto.decryptWithKey(pkg, k); } catch (err) { m.textContent = "Contraseña de los datos incorrecta"; return; }
      const seed = JSON.parse(text);
      await S.importSeed(seed, (a, b) => { m.textContent = `Subiendo movimientos ${a} / ${b}…`; });
      m.textContent = "Importado. Abriendo…"; await start(seed);
    } catch (err) { m.textContent = "Error: " + err.message; }
  });
  const LOCAL = window.FIN_CONFIG && window.FIN_CONFIG.mode === "local";
  async function iniciarLocal() {
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const standalone = navigator.standalone === true || (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches);
    let skip = false; try { skip = sessionStorage.getItem("fin_skip_install") === "1"; } catch (e) { /* */ }
    if (ios && !standalone && !skip) { show("sInstall"); $("#skipInstall").onclick = () => { try { sessionStorage.setItem("fin_skip_install", "1"); } catch (e) { /* */ } iniciarLocal(); }; return; }
    show("sLoad"); $("#loadMsg").textContent = "Cargando…";
    try { S.persistir(); await start(await S.loadAll()); }
    catch (e) { $("#loadMsg").innerHTML = "No se pudieron cargar los datos: " + String(e.message).replace(/</g, "&lt;") + '<br><button class="btn" onclick="location.reload()">Reintentar</button>'; }
  }
  if (LOCAL) iniciarLocal(); else if (S.hasSession()) cargar(); else show("sLogin");
})();
