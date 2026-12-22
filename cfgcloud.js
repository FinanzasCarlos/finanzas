/* Si esta copia estaba en modo local y el usuario conectó su propia base de datos, usa esa base. */
(function () {
  try {
    const c = JSON.parse(localStorage.getItem("fin_cloud") || "null");
    if (c && c.url && c.key && window.FIN_CONFIG && window.FIN_CONFIG.mode === "local") window.FIN_CONFIG = { url: c.url, key: c.key, propia: true };
  } catch (e) { /* sin almacenamiento */ }
})();
