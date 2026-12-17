/* Pantalla de contraseña: descifra data.enc y arranca la app. */
(function () {
  const C = window.FinCrypto, $ = (s) => document.querySelector(s);
  const LS = "fin_key";
  function load(src) { return new Promise((ok, ko) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = ko; document.body.appendChild(s); }); }
  async function start(text) {
    window.SEED = JSON.parse(text);
    $("#lock").remove();
    for (const f of ["engine.js", "charts.js", "app.js"]) await load(f);
  }
  async function tryKey(pkg, k, remember) {
    const text = await C.decryptWithKey(pkg, k);
    if (remember) { try { localStorage.setItem(LS, JSON.stringify(await crypto.subtle.exportKey("jwk", k))); } catch (e) {} }
    await start(text);
  }
  (async function () {
    const pkg = await (await fetch("data.enc", { cache: "no-cache" })).json();
    try { const j = localStorage.getItem(LS); if (j) { const k = await crypto.subtle.importKey("jwk", JSON.parse(j), "AES-GCM", true, ["decrypt"]); await tryKey(pkg, k, false); return; } } catch (e) { try { localStorage.removeItem(LS); } catch (e2) {} }
    $("#lock").style.display = "flex";
    $("#lockForm").addEventListener("submit", async (e) => {
      e.preventDefault(); const msg = $("#lockMsg"); msg.textContent = "Comprobando…";
      try { const k = await C.key($("#lockPass").value, C.unb64(pkg.s)); await tryKey(pkg, k, $("#lockRem").checked); }
      catch (err) { msg.textContent = "Contraseña incorrecta"; }
    });
  })().catch((e) => { $("#lock").style.display = "flex"; $("#lockMsg").textContent = "No se pudo cargar los datos (" + e.message + ")"; });
})();
