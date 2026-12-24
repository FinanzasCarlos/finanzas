/* Interfaz de la app de finanzas (fase 1: paneles de lectura + copia de seguridad). */
(function () {
  "use strict";
  const { Engine, MESES, eomYm, addMonths, monthsBetween, r2 } = window.FinEngine;
  const C = window.FinCharts, { eur, eur0, pct, lblYm, esc } = C;
  let eng, first, last, years, LY, LM;
  const today = new Date().toISOString().slice(0, 10);
  const LOCAL = !!(window.FIN_CONFIG && window.FIN_CONFIG.mode === "local");
  const lsGet = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  function calc() {
    eng = new Engine(window.SEED); first = eng.primerMes(); last = eng.ultimoMes();
    years = []; for (let y = Number(first.slice(0, 4)); y <= Number(last.slice(0, 4)); y++) years.push(y);
    LY = Number(last.slice(0, 4)); LM = Number(last.slice(5, 7));
  }
  calc();

  const S = Object.assign({
    tab: "saldo", sub: { gastos: "periodo", inv: "bolsa" },
    saldoHoy: true, saldoMes: last, saldoDesde: addMonths(last, -23), saldoHasta: last, opcion: "coste",
    igYear: LY, igDesde: 1, igHasta: LM, anioYear: LY,
    evDesde: addMonths(last, -11), evHasta: last, evIng: "Todos", evGas: "Todos", evAcum: true,
    invMes: last, invRep: "inversion", invDesde: addMonths(last, -23), invHasta: last,
    casaYear: "Todo", casaDesde: 1, casaHasta: 12, hipVer: "todas",
    mf: { q: "", desde: "", hasta: "", cuenta: "", tipo: "", cat: "", rev: false, min: "", max: "", n: 40 },
  }, (() => { try { return JSON.parse(localStorage.getItem("fin_state") || "{}"); } catch (e) { return {}; } })());
  const save = () => { try { localStorage.setItem("fin_state", JSON.stringify(S)); } catch (e) { /* sin almacenamiento */ } };

  const $ = (s, r) => (r || document).querySelector(s);
  const jobs = [];
  const cls = (v) => (v > 0.004 ? "pos" : v < -0.004 ? "neg" : "");
  const money = (v, c) => `<span class="${c === false ? "" : cls(v)}">${eur(v)}</span>`;
  const mSel = (k, val) => `<select data-k="${k}">${MESES.map((m, i) => `<option value="${i + 1}" ${val === i + 1 ? "selected" : ""}>${m}</option>`).join("")}</select>`;
  const ySel = (k, val, todo) => `<select data-k="${k}">${todo ? `<option value="Todo" ${val === "Todo" ? "selected" : ""}>Todo</option>` : ""}${years.map((y) => `<option ${String(val) === String(y) ? "selected" : ""}>${y}</option>`).join("")}</select>`;
  const mInput = (k, val) => `<input type="month" data-k="${k}" value="${val}" min="${first}" max="2030-12">`;
  const seg = (k, opts, val) => `<div class="seg">${opts.map(([v, l]) => `<button data-seg="${k}" data-v="${v}" class="${val === v ? "on" : ""}">${l}</button>`).join("")}</div>`;
  const card = (title, body, extra) => `<section class="card"><h3>${title}${extra || ""}</h3>${body}</section>`;
  const kpi = (label, val, c, sub) => `<div class="kpi"><span>${label}</span><b class="${c || ""}">${val}</b>${sub ? `<small>${sub}</small>` : ""}</div>`;
  const chart = (id, fn) => { jobs.push(() => fn($("#" + id))); return `<div id="${id}"></div>`; };
  const tbl = (head, rows, opt) => `<div class="tw"><table class="${opt || ""}"><thead><tr>${head.map((h, i) => `<th class="${i ? "r" : ""}">${h}</th>`).join("")}</tr></thead><tbody>${rows.join("")}</tbody></table></div>`;
  const tr = (cells, c) => `<tr class="${c || ""}">${cells.map((x, i) => `<td class="${i ? "r" : ""}">${x}</td>`).join("")}</tr>`;
  const warn = (t) => `<div class="warn">⚠ ${t}</div>`;
  const tarjetas = () => window.SEED.cuentas.filter((c) => c.tipo === "Tarjeta sin saldo").map((c) => c.cuenta);
  const esTarj = (n) => tarjetas().includes(n);
  const tarjNombre = () => tarjetas()[0] || "tarjeta";
  const ROLES_INM = ["oper", "intereses", "amort", "entrada", "compra", "alquiler"];
  const needsInm = (cat) => eng.inmuebles.length > 1 && ROLES_INM.includes(eng.ROL[cat]);
  const inmSel = (attrs, val) => `<select ${attrs}>${eng.inmuebles.map((x) => `<option value="${x.id}" ${Number(val) === x.id ? "selected" : ""}>${esc(x.nombre)}</option>`).join("")}</select>`;

  /* ================= SALDO Y PATRIMONIO ================= */
  function vSaldo() {
    const hasta = S.saldoHoy ? today : eomYm(S.saldoMes), sp = eng.saldoPatrimonio(hasta), k = sp.casa, hi = eng.tieneInversiones(), hc = eng.tieneInmuebles(), fz = window.SEED.fianza, hp = hi || hc;
    const casaCoste = k.coste, casaMerc = k.equity, coste = S.opcion === "coste";
    const patr = coste ? sp.coste : sp.opcion2;
    let h = "";
    if (LOCAL && window.SEED.datos.length >= 10) { const lb = Number(lsGet("fin_last_backup") || 0), dias = lb ? Math.floor((Date.now() - lb) / 86400000) : null; if (dias === null || dias > 30) h += `<div class="warn">⚠ ${dias === null ? "Todavía no has hecho ninguna copia de seguridad." : "Hace " + dias + " días que no haces una copia de seguridad."} Tus datos solo están en este móvil. <button class="btn sm" data-act="json">Descargar copia ahora</button></div>`; }
    h += `<div class="filters"><label>Mes ${mInput("saldoMes", S.saldoMes)}</label><button class="chipb ${S.saldoHoy ? "on" : ""}" data-act="saldoHoy">Hoy</button></div><p class="muted" style="margin:-6px 4px 10px">Datos a ${fechaEs(hasta)}</p>`;
    const kp = [kpi("Saldo actual", eur0(sp.saldo))];
    if (hi) kp.push(kpi("Saldo actualizado", eur0(sp.actualizado), "", "con plusvalías de inversiones"));
    if (hp) { kp.push(kpi("Patrimonio · a coste", eur0(sp.coste), "", "lo que has puesto")); kp.push(kpi("Patrimonio · a mercado", eur0(sp.opcion2), "", hc ? "saldo + valor − hipoteca" : "saldo actualizado")); }
    h += `<div class="kpis">${kp.join("")}</div>`;
    if (hc) { const nt = eng.inmuebles.map((x) => { const i = eng.valorInmInfo(x, hasta); return i.origen === "serie" && i.mes < hasta.slice(0, 7) ? `«${esc(x.nombre)}»: valor de ${lblYm(i.mes)}` : i.origen === "compra" ? `«${esc(x.nombre)}»: precio de compra` : ""; }).filter(Boolean); if (nt.length) h += `<p class="muted" style="margin:-4px 4px 10px">Sin valor apuntado en este mes, se usa el último: ${nt.join(" · ")}.</p>`; }
    if (hp) {
      const rowsD = [{ etiqueta: "Dinero líquido", valor: Math.max(0, sp.liquido), color: "#2A7F86" }];
      if (hi) rowsD.push({ etiqueta: coste ? "Inversiones (aportado)" : "Inversiones (valor actual)", valor: Math.max(0, coste ? sp.saldoInv : sp.invertido), color: "#D49A00" });
      if (hc) rowsD.push({ etiqueta: coste ? "Casa (pagado)" : "Casa (valor − hipoteca)", valor: Math.max(0, coste ? casaCoste : casaMerc), color: "#1F3A5F" });
      h += card("Composición del patrimonio", seg("opcion", [["coste", "A coste"], ["mercado", "A mercado"]], S.opcion) + chart("c_comp", (el) => C.donut(el, { rows: rowsD, center1: eur0(patr), center2: "patrimonio" })));
    }
    const nz = (g) => Math.abs(g.saldo) > 0.004 || Math.abs(g.actualizado) > 0.004;
    const rowsB = sp.bancos.filter(nz).map((g) => tr([esc(g.grupo), eur(g.saldo)]));
    let tb = tbl(["Cuenta", "Saldo"], rowsB.concat([tr(["Total cuentas", eur(sp.saldoCuentas)], hi ? "tot" : "big")]));
    if (hi) {
      const rowsI = sp.invs.filter(nz).map((g) => tr([esc(g.grupo), eur(g.saldo), eur(g.actualizado), money(g.plusvalia)]));
      tb += tbl(["Inversión", "Aportado", "Valor a la fecha", "Plusvalía"], rowsI.concat([tr(["Total inversiones", eur(sp.saldoInv), eur(sp.saldoInv + sp.plusvalia), money(sp.plusvalia)], "tot"), tr(["SALDO TOTAL", eur(sp.saldo), eur(sp.actualizado), money(sp.plusvalia)], "big")]));
    }
    h += card("Saldos por cuenta", tb + (fz && fz.importe ? `<p class="muted">${esc(fz.cuenta || "Imagin Ahorro")} no incluye la fianza del inquilino (se edita en Cuentas).</p>` : ""));
    if (hp) {
      const A1 = [tr(["Dinero líquido (cuentas)", eur(sp.saldoCuentas)])], B1 = [tr(["Dinero líquido (cuentas)", eur(sp.saldoCuentas)])];
      if (hi) { A1.push(tr(["+ Inversiones (lo aportado)", eur(sp.saldoInv)])); B1.push(tr(["+ Inversiones (valor actual)", eur(sp.invertido)])); }
      if (hc) { A1.push(tr(["+ Vivienda (lo pagado)", eur(k.coste)])); B1.push(tr(["+ Valor de mercado de la vivienda", eur(k.valor)]), tr(["− Capital pendiente de hipoteca", eur(k.capital)])); }
      A1.push(tr(["Patrimonio · a coste", eur(sp.coste)], "tot")); B1.push(tr(["Patrimonio · a mercado", eur(sp.opcion2)], "tot"));
      h += card("Patrimonio", tbl(["Concepto", ""], A1.concat(B1)));
    }
    h += card("Evolución del saldo" + (hp ? " y patrimonio" : ""), `<div class="filters"><label>Desde ${mInput("saldoDesde", S.saldoDesde)}</label><label>Hasta ${mInput("saldoHasta", S.saldoHasta)}</label></div>` +
      chart("c_evo", (el) => { const s = eng.serieSaldo(S.saldoDesde, S.saldoHasta); const ser = [{ name: "Saldo", color: "#2A7F86", data: s.map((r) => r.saldo) }];
        if (hi) ser.push({ name: "Saldo actualizado", color: "#5B8DB8", data: s.map((r) => r.actualizado), dash: true });
        if (hp) ser.push({ name: "Patrimonio · coste", color: "#1F3A5F", data: s.map((r) => r.coste) }, { name: "Patrimonio · mercado", color: "#D49A00", data: s.map((r) => r.opcion2) });
        C.line(el, { x: s.map((r) => lblYm(r.ym)), series: ser }); }));
    return h;
  }

  /* ================= INGRESOS Y GASTOS ================= */
  function lineasTabla(rows, opts) {
    opts = opts || {};
    return rows.map((r) => {
      const ok = r.presupuesto ? r.real <= r.presupuesto + 0.005 : r.real <= 0.005, pctv = r.presupuesto ? Math.min(1.3, r.real / r.presupuesto) : 0;
      if (!r.real && !r.presupuesto) return "";
      const bar = opts.ingreso ? "" : `<div class="bar"><i class="${ok ? "okb" : "kob"}" style="width:${Math.min(100, pctv * 100)}%"></i></div>`;
      return `<tr><td>${esc(r.cat)}${bar}</td><td class="r muted">${r.presupuesto ? eur(r.presupuesto) : "–"}</td><td class="r ${opts.ingreso ? "pos" : ok ? "" : "neg"}">${eur(r.real)}</td></tr>`;
    }).join("");
  }
  const tBlock = (title, rows, tot, preTot, opts) => `<div class="tw"><table><thead><tr><th>${title}</th><th class="r">Presup.</th><th class="r">${opts && opts.ingreso ? "Ingresado" : "Gastado"}</th></tr></thead><tbody>${lineasTabla(rows, opts)}<tr class="tot"><td>Total</td><td class="r">${eur(preTot)}</td><td class="r">${eur(tot)}</td></tr></tbody></table></div>`;

  function vPeriodo() {
    const desde = `${S.igYear}-${String(S.igDesde).padStart(2, "0")}-01`, hasta = eomYm(`${S.igYear}-${String(S.igHasta).padStart(2, "0")}`);
    let h = `<div class="filters"><label>Año ${ySel("igYear", S.igYear)}</label><label>Desde ${mSel("igDesde", S.igDesde)}</label><label>Hasta ${mSel("igHasta", S.igHasta)}</label></div>` +
      `<div class="chips"><button data-chip="mes">Último mes</button><button data-chip="anio">Año completo</button></div>`;
    if (S.igHasta < S.igDesde) return h + warn("El mes «hasta» es anterior al «desde».");
    const p = eng.periodo(desde, hasta), y = p.pyg, hc = eng.tieneInmuebles();
    h += `<div class="kpis">${kpi("Ingresos", eur0(y.ingresos), "pos", "presup. " + eur0(p.tot.ingresosPre))}${kpi("Gastos", eur0(y.gastos), "neg", "presup. " + eur0(p.tot.fijosPre + p.tot.variablesPre + p.tot.casaPre))}</div>`;
    h += `<section class="card result ${y.resultado >= 0 ? "gain" : "loss"}"><span>RESULTADO DEL PERIODO</span><b>${eur(y.resultado)}</b><small>% de ahorro: ${pct(y.ahorro)}</small></section>`;
    h += card("Cuenta de resultados", tbl(["", "Importe", "% ingresos"], [
      tr(["Ingresos", `<span class="pos">${eur(y.ingresos)}</span>`, ""]),
      ...[["− Gastos fijos", y.fijos], ["− Gastos variables", y.variables]].concat(hc ? [["− Gastos casa", y.casa]] : [], [["− Otras categorías", y.otras]]).map(([l, v]) => tr([l, `<span class="neg">${eur(-v)}</span>`, y.ingresos ? pct(v / y.ingresos) : "–"])),
      tr(["TOTAL GASTOS", `<span class="neg">${eur(y.gastos)}</span>`, y.ingresos ? pct(y.gastos / y.ingresos) : "–"], "tot"),
      tr(["Resultado (ingresos − gastos)", money(y.resultado), pct(y.ahorro)], "tot"),
      ...(hc ? [tr(["− Entrada + amortización casa (inversión)", `<span class="neg">${eur(-y.entradaAmort)}</span>`, ""]), tr(["RESULTADO DE CAJA", money(y.resultadoCaja), ""], "big")] : [])]) + (hc ? `<p class="muted">La entrada y la amortización de la casa son inversión: no cuentan como gasto.</p>` : ""));
    h += card("Ingresos", tBlock("Categoría", p.ingresos, p.tot.ingresos, p.tot.ingresosPre, { ingreso: true }));
    h += card("Gastos fijos", tBlock("Categoría", p.fijos, p.tot.fijos, p.tot.fijosPre));
    h += card("Gastos variables", tBlock("Categoría", p.variables, p.tot.variables, p.tot.variablesPre));
    if (hc) { const inmP = S.perInm ? Number(S.perInm) : null, cp = eng.casaPeriodo(desde, hasta, inmP);
      h += card("Gastos de la casa", (eng.inmuebles.length > 1 ? `<div class="filters">${filtroInm("perInm")}</div>` : "") + tBlock("Concepto", cp.casa, cp.tot, cp.pre) +
      tbl(["Inversión en vivienda (no es gasto)", "Presup.", "Pagado"], cp.memo.map((m) => tr([m.cat.replace("Casa - ", ""), m.presupuesto ? eur(m.presupuesto) : "–", eur(m.real)])))); }
    h += card("Top 10 categorías de gasto", chart("c_top", (el) => C.hbars(el, { rows: eng.topGasto(desde, hasta, 10).map((x) => ({ cat: x.cat, valor: x.valor, color: x.grupo === "Casa" ? "#1F3A5F" : x.grupo === "Fijo" ? "#2A7F86" : "#D49A00" })) })) +
      `<div class="legend"><span><i style="background:#2A7F86"></i>Fijo</span><span><i style="background:#D49A00"></i>Variable</span>${hc ? '<span><i style="background:#1F3A5F"></i>Casa</span>' : ""}</div>`);
    return h;
  }

  function vAnual() {
    const ev = eng.evolucionAnio(S.anioYear);
    let h = `<div class="filters"><label>Año ${ySel("anioYear", S.anioYear)}</label></div>`;
    const tI = ev.reduce((a, r) => a + r.ingresos, 0), tG = ev.reduce((a, r) => a + r.gastos, 0), tH = ev.reduce((a, r) => a + r.entradaAmort, 0);
    h += `<div class="kpis">${kpi("Ingresos del año", eur0(tI), "pos")}${kpi("Gastos del año", eur0(tG), "neg")}${kpi("Resultado", eur0(tI - tG), tI - tG >= 0 ? "pos" : "neg", "ahorro " + pct(tI ? (tI - tG) / tI : 0))}${kpi("Entrada + amort. casa", eur0(tH), "", "inversión, no gasto")}</div>`;
    h += card("Ingresos, gastos y % de ahorro", chart("c_anual", (el) => C.bars(el, { x: ev.map((r) => MESES[Number(r.ym.slice(5)) - 1]), series: [{ name: "Ingresos", color: "#2E7D32", data: ev.map((r) => r.ingresos) }, { name: "Gastos", color: "#C62828", data: ev.map((r) => r.gastos) }], line: { name: "% ahorro", color: "#D49A00", data: ev.map((r) => Math.max(-1.5, Math.min(1, r.ahorro))) } })));
    const rows = ev.map((r) => tr([MESES[Number(r.ym.slice(5)) - 1], eur(r.ingresos), eur(r.gastos), money(r.resultado), pct(r.ahorro, 0), eur(r.entradaAmort), money(r.resultadoCaja), eur(r.saldo), r.dif ? `<span class="neg">${eur(r.dif)}</span>` : "–"]));
    rows.push(tr(["Total", eur(tI), eur(tG), money(tI - tG), pct(tI ? (tI - tG) / tI : 0, 0), eur(tH), money(tI - tG - tH), "", ""], "tot"));
    h += card("Evolución mensual", tbl(["Mes", "Ingresos", "Gastos", "Resultado", "% ahorro", "Entrada+amort", "Res. caja", "Saldo", "Dif."], rows, "wide") +
      `<p class="muted">«Dif.» = saldo − saldo anterior − resultado de caja: traspasos con patas en meses distintos o ajustes con efecto en otro mes. Desliza la tabla →</p>`);
    return h;
  }

  function vEvolutivos() {
    const ing = eng.listas.filter((l) => l.grupo === "Ingreso").map((l) => l.cat);
    const gas = eng.categoriasGasto().map((l) => l.cat);
    const opt = (list, val, k) => `<select data-k="${k}">${list.map((x) => `<option ${x === val ? "selected" : ""}>${esc(x)}</option>`).join("")}</select>`;
    let h = `<div class="filters"><label>Desde ${mInput("evDesde", S.evDesde)}</label><label>Hasta ${mInput("evHasta", S.evHasta)}</label></div>`;
    const sI = eng.serieFlujo("ingresos", S.evIng, S.evDesde, S.evHasta), sG = eng.serieFlujo("gastos", S.evGas, S.evDesde, S.evHasta), x = sI.map((r) => lblYm(r.ym));
    h += card("Ingresos", `<div class="filters"><label>Ver ${opt(["Todos"].concat(ing), S.evIng, "evIng")}</label></div>` + chart("c_ei", (el) => C.bars(el, { x, series: [{ name: S.evIng, color: "#2E7D32", data: sI.map((r) => r.valor) }] })) + `<p class="muted">Total: <b>${eur(sI.reduce((a, r) => a + r.valor, 0))}</b></p>`);
    h += card("Gastos", `<div class="filters"><label>Ver ${opt(["Todos", "Fijo", "Variable", "Casa"].concat(gas), S.evGas, "evGas")}</label></div>` + chart("c_eg", (el) => C.bars(el, { x, series: [{ name: S.evGas, color: "#C62828", data: sG.map((r) => r.valor) }] })) + `<p class="muted">Total: <b>${eur(sG.reduce((a, r) => a + r.valor, 0))}</b></p>`);
    h += card("Ingreso y gasto acumulados (según los filtros de arriba)", chart("c_ac", (el) => C.line(el, { x, series: [{ name: "Ingresos acumulados", color: "#2E7D32", data: sI.map((r) => r.acum) }, { name: "Gastos acumulados", color: "#C62828", data: sG.map((r) => r.acum) }] })));
    h += card("Top 10 categorías por gasto acumulado", chart("c_t10", (el) => C.hbars(el, { rows: eng.topGasto(S.evDesde + "-01", eomYm(S.evHasta), 10).map((r) => ({ cat: r.cat, valor: r.valor, color: r.grupo === "Casa" ? "#1F3A5F" : r.grupo === "Fijo" ? "#2A7F86" : "#D49A00" })) })));
    return h;
  }

  function vCobee() {
    const ds = window.SEED.datos, ms = new Set(); ds.forEach((d) => { if (eng.tarj.has(d.cuenta) && d.mesCobee) ms.add(d.mesCobee); });
    const all = Array.from(ms).sort().reverse(), anios = Array.from(new Set(all.map((m) => m.slice(0, 4)))), sel = S.cobeeY || "12m";
    const lista = sel === "12m" ? all.slice(0, 12) : sel === "todo" ? all : all.filter((m) => m.startsWith(sel));
    const dm = (f) => f.slice(8, 10) + "/" + f.slice(5, 7);
    let tb = 0, tn = 0; const rows = lista.map((m) => {
      const c = ds.filter((d) => eng.tarj.has(d.cuenta) && d.mesCobee === m), fs = c.map((d) => d.fecha).sort();
      const bruto = -c.reduce((a, d) => a + d.importe, 0);
      const neto = -ds.filter((d) => d.mesCobee === m && d.tipo !== "Ingreso" && d.tipo !== "Traspaso" && d.tipo !== "Agrupado").reduce((a, d) => a + d.importe, 0);
      tb += bruto; tn += neto;
      return tr([`<b>${lblYm(m)}</b><br><small class="muted">${fs.length ? dm(fs[0]) + " → " + dm(fs[fs.length - 1]) : ""}</small>`, eur(bruto), eur(bruto - neto), `<b>${eur(neto)}</b>`]);
    });
    rows.push(tr(["Total", eur(tb), eur(tb - tn), eur(tn)], "tot"));
    const opts = [["12m", "Últimos 12 meses"], ["todo", "Todo"]].concat(anios.map((a) => [a, a]));
    return `<div class="filters"><label>Ver <select data-k="cobeeY">${opts.map(([v, l]) => `<option value="${v}" ${String(sel) === v ? "selected" : ""}>${l}</option>`).join("")}</select></label></div>` +
      card("Tarjeta " + esc(tarjNombre()) + " por mes de cierre", `<p class="muted" style="margin:0 0 6px">Para comparar con el extracto de la tarjeta. Cada mes agrupa por «Mes ${esc(tarjNombre())}»; debajo, el tramo de fechas de los gastos.</p>` + tbl(["Mes", "Gastado (bruto)", "Bizums devueltos", "Gasto neto tuyo"], rows));
  }

  function vGastos() {
    let sub = S.sub.gastos; if (sub === "cobee" && !eng.tieneTarjeta()) sub = "periodo";
    return seg("sub.gastos", [["periodo", "Periodo"], ["anual", "Resumen anual"], ["evol", "Evolutivos"]].concat(eng.tieneTarjeta() ? [["cobee", esc(tarjNombre())]] : []), sub) + (sub === "periodo" ? vPeriodo() : sub === "anual" ? vAnual() : sub === "cobee" ? vCobee() : vEvolutivos());
  }

  /* ================= INVERSIONES ================= */
  function vBolsa() {
    const inv = eng.inversiones(S.invMes), k = inv.kpi;
    let h = `<div class="filters"><label>Mes ${mInput("invMes", S.invMes)}</label></div>`;
    const sinValor = inv.activas.filter((f) => f.aviso !== null || f.pendiente);
    const avisos = inv.activas.filter((f) => f.aviso !== null);
    if (avisos.length) h += warn(`Valores no actualizados hasta ${lblYm(S.invMes)}: se usa el último valor disponible (${avisos.slice(0, 4).map((f) => esc(f.nombre) + " " + (f.aviso ? lblYm(f.aviso) : "sin valor")).join(", ")}${avisos.length > 4 ? "…" : ""}).`);
    const pend = inv.activas.filter((f) => f.pendiente);
    if (pend.length) h += `<div class="info">ℹ Aportado después del último valor (el valor mostrado es provisional = último valor + aportado; el beneficio no cambia hasta que anotes el valor real): ${pend.map((f) => esc(f.nombre) + " " + eur(f.pendiente)).join(", ")}.</div>`;
    h += `<div class="kpis">${kpi("Capital invertido", eur0(k.capital))}${kpi("Valor actual", eur0(k.valor))}${kpi("Beneficio latente", eur0(k.latente), cls(k.latente))}${kpi("Beneficio total", eur0(k.total), cls(k.total), "latente + cobrado de cerradas")}</div>`;
    h += card("Reparto de la cartera", seg("invRep", [["inversion", "Por inversión"], ["tipo", "Por tipo"]], S.invRep) + chart("c_rep", (el) => C.donut(el, { rows: eng.reparto(S.invMes, S.invRep), center1: eur0(k.valor), center2: "valor actual" })));
    const rows = inv.activas.map((f) => tr([`${esc(f.nombre)}<small class="sub">${esc(f.plataforma || "")}</small>`, eur0(f.neto), eur0(f.valor), `${money(f.beneficio)}<small class="sub ${cls(f.rentab || 0)}">${f.rentab == null ? "" : pct(f.rentab)}</small>`]));
    rows.push(tr(["Total activas", eur0(k.capital), eur0(k.valor), `${money(k.latente)}<small class="sub">${k.capital ? pct(k.latente / k.capital) : ""}</small>`], "tot"));
    h += card("Inversiones activas", tbl(["Inversión", "Aportado", "Valor", "Beneficio"], rows));
    if (inv.cerradas.length) h += card("Inversiones cerradas", tbl(["Inversión", "Aportado", "Recibido", "Beneficio"], inv.cerradas.map((f) => tr([esc(f.nombre), eur(f.bruto), eur(f.bruto + f.beneficio), money(f.beneficio)]))));
    h += card("Evolución de las inversiones", `<div class="filters"><label>Desde ${mInput("invDesde", S.invDesde)}</label><label>Hasta ${mInput("invHasta", S.invHasta)}</label></div>` +
      chart("c_ie", (el) => { const s = eng.serieInversiones(S.invDesde, S.invHasta); C.line(el, { x: s.map((r) => lblYm(r.ym)), series: [{ name: "Valor", color: "#2A7F86", data: s.map((r) => r.valor) }, { name: "Aportado", color: "#9AA5B1", data: s.map((r) => r.aportado), dash: true }, { name: "Beneficio", color: "#2E7D32", data: s.map((r) => r.beneficio) }] }); }));
    return h;
  }

  function casaRango() {
    if (S.casaYear === "Todo") return ["0000-01-01", "9999-12-31", first, last];
    const y = S.casaYear, d = `${y}-${String(S.casaDesde).padStart(2, "0")}-01`, hh = eomYm(`${y}-${String(S.casaHasta).padStart(2, "0")}`);
    return [d, hh, d.slice(0, 7), hh.slice(0, 7)];
  }
  function filtroInm(k) {
    k = k || "casaInm";
    if (eng.inmuebles.length < 2) return "";
    return `<label>Inmueble<select data-k="${k}"><option value="">Todos</option>${eng.inmuebles.map((x) => `<option value="${x.id}" ${String(S[k]) === String(x.id) ? "selected" : ""}>${esc(x.nombre)}</option>`).join("")}</select></label>`;
  }
  function vCasa() {
    const inm = S.casaInm ? Number(S.casaInm) : null, [d, hh, ym0, ym1] = casaRango(), c = eng.casa(d, hh, S.casaYear === "Todo" ? today : hh, inm);
    const refC = S.casaYear === "Todo" ? today : hh, futuro = refC > today && eng.inmueblesSel(inm).some((x) => x.hipoteca && x.hipoteca.cuotas.some((q) => q.cuota != null && q.fecha > today && q.fecha <= refC)), prev = futuro ? " (previsto)" : "";
    let h = (futuro ? warn("Esta fecha todavía no ha llegado. El capital pendiente y lo «pagado de la casa» son <b>previstos</b> según el cuadro de cuotas: aún no se han pagado.") : "") + `<div class="filters">${filtroInm()}<label>Año ${ySel("casaYear", S.casaYear, true)}</label>${S.casaYear !== "Todo" ? `<label>Desde ${mSel("casaDesde", S.casaDesde)}</label><label>Hasta ${mSel("casaHasta", S.casaHasta)}</label>` : ""}</div>`;
    h += `<div class="kpis">${kpi("Capital pendiente" + prev, eur0(c.capital))}${kpi("Pagado de la casa" + prev, eur0(c.pagado), "", pct(c.pctPagado) + " del precio" + (futuro ? " · previsto" : ""))}${kpi("Resultado del periodo", eur0(c.resultado), cls(c.resultado))}${kpi("Rentabilidad s/ inversión inicial", pct(c.rentab), cls(c.rentab))}</div>`;
    const money1 = (v) => eur(v);
    h += card("Resultado del periodo", tbl(["", "Importe"], [
      tr(["INGRESOS (alquiler)", `<span class="pos">${eur(c.ingresos)}</span>`], "tot"),
      ...c.oper.filter((x) => Math.abs(x.valor) > 0.004).map((x) => tr([x.cat.replace("Casa - ", ""), `<span class="neg">${eur(-x.valor)}</span>`])),
      tr(["GASTOS OPERATIVOS", `<span class="neg">${eur(-c.operT)}</span>`], "tot"),
      ...c.fin.map((x) => tr([x.cat.replace("Casa - ", ""), `<span class="neg">${eur(-x.valor)}</span>`])),
      tr(["FINANCIACIÓN", `<span class="neg">${eur(-c.finT)}</span>`], "tot"),
      tr(["RESULTADO ANTES DE IMPUESTOS", money(c.resultado)], "big")]));
    h += card("Inversión inicial (acumulada)", tbl(["Concepto", "Importe"], c.ini.filter((x) => Math.abs(x.valor) > 0.004).map((x) => tr([x.cat.replace("Casa - ", ""), eur(x.valor)])).concat(c.iniExtra ? [tr(["Precio de compra (sin hipoteca)", eur(c.iniExtra)])] : [], [tr(["TOTAL", eur(c.iniT)], "tot")])) +
      `<p class="muted">Solo la entrada y la amortización son inversión; ITP, notaría, etc. son gastos iniciales.</p>`);
    h += card("Posición de la vivienda", tbl(["Concepto", "Importe"], [tr(["Precio de compra", eur(c.precio)]), tr(["Capital pendiente hipoteca" + prev, eur(c.capital)]), tr(["Pagado del precio" + prev, eur(c.pagado)]), tr(["Valor de mercado actual", eur(c.valor)]), tr(["Equity (valor − capital)", money(c.equity)], "tot")]));
    h += card("Precio: pagado vs pendiente", chart("c_prec", (el) => C.donut(el, { rows: [{ etiqueta: "Pagado", valor: Math.max(0, c.pagado), color: "#2A7F86" }, { etiqueta: "Pendiente", valor: Math.max(0, c.capital), color: "#D6DEE6" }], center1: pct(c.pctPagado), center2: "pagado" })));
    const compra = eng.inmueblesSel(inm).map((x) => x.compra).sort()[0].slice(0, 7);
    h += card("Ingresos y gastos por mes", chart("c_cm", (el) => { const a = ym0 < compra ? compra : ym0, s = eng.serieCasa(a, ym1 > last ? last : ym1, inm); C.bars(el, { x: s.map((r) => lblYm(r.ym)), series: [{ name: "Ingresos", color: "#2E7D32", data: s.map((r) => r.ingresos) }, { name: "Gastos + financiación", color: "#C62828", data: s.map((r) => r.gastos) }] }); }) +
      `<p class="muted">Desde la compra (${lblYm(compra)}). Todo en positivo para comparar.</p>`);
    return h;
  }

  function vHipoteca() {
    const inm = S.casaInm ? Number(S.casaInm) : null, hips = eng.inmueblesSel(inm).filter((x) => x.hipoteca).map((x) => x.hipoteca);
    const fl = eng.inmuebles.length > 1 ? `<div class="filters">${filtroInm()}</div>` : "";
    if (!hips.length) return fl + card("Hipoteca", "<p>Este inmueble no tiene hipoteca registrada. Puedes añadirla en Inputs → Inmuebles.</p>");
    const hip = { capital: hips.reduce((a, x) => a + x.capital, 0) };
    // cuotas ya vencidas con movimientos registrados: se muestra tu importe real (no el estimado)
    const conReal = (x) => x.hipoteca.cuotas.filter((c) => c.cuota != null).map((c) => {
      if (c.fecha > today) return Object.assign({}, c, { real: false });
      const ym = c.fecha.slice(0, 7), a = ym + "-01", b = eomYm(ym), it = eng.gastoCat(eng.INTERESES, a, b, x.id), am = eng.gastoCat(eng.AMORT, a, b, x.id);
      return it + am > 0.005 ? Object.assign({}, c, { interes: it, amort: am, cuota: it + am, real: true }) : Object.assign({}, c, { real: false });
    });
    const hs = eng.inmueblesSel(inm).filter((x) => x.hipoteca), cs = hs.map(conReal);
    let cuotas;
    if (hs.length === 1) cuotas = cs[0];
    else {
      const fechas = Array.from(new Set(cs.flatMap((l) => l.map((c) => c.fecha)))).sort();
      cuotas = fechas.map((f) => { let cuota = 0, interes = 0, amort = 0, pendiente = 0, real = false; cs.forEach((l, i) => { const c = l.find((x) => x.fecha === f); if (c) { cuota += c.cuota; interes += c.interes; amort += c.amort; real = real || c.real; } const u = l.filter((x) => x.fecha <= f).pop(); pendiente += u ? u.pendiente : hips[i].capital; }); return { fecha: f, cuota, interes, amort, pendiente, real }; });
    }
    const pag = cuotas.filter((c) => c.fecha <= today), nPag = pag.length, int = pag.reduce((a, c) => a + c.interes, 0), am = pag.reduce((a, c) => a + c.amort, 0);
    const pend = nPag ? pag[pag.length - 1].pendiente : hip.capital;
    let h = fl + `<div class="kpis">${kpi("Capital inicial", eur0(hip.capital))}${kpi("Capital pendiente", eur0(pend))}${kpi("Cuotas pagadas", nPag + " / " + cuotas.length)}${kpi("Cuota actual", cuotas[Math.min(nPag, cuotas.length - 1)] ? eur(cuotas[Math.min(nPag, cuotas.length - 1)].cuota) : "–")}</div>`;
    h += card("Intereses y amortización pagados", tbl(["", "Importe"], [tr(["Intereses pagados", eur(int)]), tr(["Capital amortizado", eur(am)]), tr(["Total pagado en cuotas", eur(int + am)], "tot")]));
    h += card("Capital pendiente a lo largo de la hipoteca", chart("c_hp", (el) => { const s = cuotas.filter((_, i) => i % 6 === 0); C.line(el, { x: s.map((c) => lblYm(c.fecha.slice(0, 7))), series: [{ name: "Capital pendiente", color: "#1F3A5F", data: s.map((c) => c.pendiente) }] }); }));
    h += card("Cuota: intereses vs amortización (cada año)", chart("c_hq", (el) => {
      const byY = {}; cuotas.forEach((c) => { const y = c.fecha.slice(0, 4); byY[y] = byY[y] || { i: 0, a: 0 }; byY[y].i += c.interes; byY[y].a += c.amort; });
      const ys = Object.keys(byY).slice(0, 31); C.bars(el, { stack: true, x: ys, series: [{ name: "Amortización", color: "#2A7F86", data: ys.map((y) => byY[y].a) }, { name: "Intereses", color: "#C62828", data: ys.map((y) => byY[y].i) }] });
    }));
    const rows = cuotas.slice(0, 120).map((c) => `<tr class="${c.fecha <= today ? "paid" : ""}"><td>${lblYm(c.fecha.slice(0, 7))}${c.real ? " ●" : ""}</td><td class="r">${eur(c.cuota)}</td><td class="r">${eur(c.interes)}</td><td class="r">${eur(c.amort)}</td><td class="r">${eur(c.pendiente)}</td></tr>`);
    h += card("Cuotas", `<div class="tw"><table><thead><tr><th>Mes</th><th class="r">Cuota</th><th class="r">Interés</th><th class="r">Amort.</th><th class="r">Pendiente</th></tr></thead><tbody>${rows.join("")}</tbody></table></div><p class="muted">En gris, las cuotas ya vencidas. Las marcadas con ● muestran el importe real que has anotado en tus movimientos; las demás, el estimado. Una cuota futura no cambia aunque ya la hayas anotado: se actualiza el día que vence. Se muestran las primeras 120.</p>`);
    return h;
  }

  function vInv() {
    const opt = []; if (eng.tieneInversiones()) opt.push(["bolsa", "Inversiones"]); if (eng.tieneInmuebles()) opt.push(["casa", "Casa"]); if (eng.tieneHipotecas()) opt.push(["hip", "Hipoteca"]);
    if (!opt.length) return card("Inversiones y vivienda", "<p>Aún no tienes inversiones ni inmuebles. Añádelos en Inputs → Inversiones o Inmuebles.</p>");
    let sub = S.sub.inv; if (!opt.some((o) => o[0] === sub)) sub = opt[0][0];
    return (opt.length > 1 ? seg("sub.inv", opt, sub) : "") + (sub === "bolsa" ? vBolsa() : sub === "casa" ? vCasa() : vHipoteca());
  }

  /* ================= utilidades de edición ================= */
  function download(name, text, type) {
    try { localStorage.setItem("fin_last_backup", String(Date.now())); } catch (e) { /* */ }
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type: type || "text/csv;charset=utf-8" })); a.download = name; document.body.appendChild(a); a.click(); a.remove();
  }
  const csvEsc = (v) => { v = v == null ? "" : String(v); return /[;"\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  const fechaEs = (iso) => (iso ? iso.slice(8, 10) + "/" + iso.slice(5, 7) + "/" + iso.slice(0, 4) : "");
  const numEs = (n) => String(n).replace(".", ",");
  function exportDatos() {
    const head = ["ID", "Fecha", "Mes Cobee", "Cuenta", "Tipo", "Categoría", "Concepto", "Importe", "Vinculado a", "Grupo traspaso", "Revisar", "Fila original", "Categoría anterior"];
    const rows = window.SEED.datos.slice().sort((a, b) => a.id - b.id).map((d) => [d.id, fechaEs(d.fecha), d.mesCobee ? d.mesCobee.slice(5) + "/" + d.mesCobee.slice(0, 4) : "", d.cuenta, d.tipo, d.cat, d.concepto, numEs(d.importe), d.vinc ?? "", d.grupo ?? "", d.revisar, d.filaOrig ?? "", d.catAnt].map(csvEsc).join(";"));
    download("Datos.csv", "\ufeff" + head.join(";") + "\n" + rows.join("\n") + "\n");
  }
  function exportInv() {
    const rows = ["Inversión;Mes;Aportado;Valor"]; const k = {};
    window.SEED.invAport.forEach((a) => { (k[a.inv + "|" + a.mes] = k[a.inv + "|" + a.mes] || { inv: a.inv, mes: a.mes }).ap = a.importe; });
    window.SEED.invValor.forEach((a) => { (k[a.inv + "|" + a.mes] = k[a.inv + "|" + a.mes] || { inv: a.inv, mes: a.mes }).va = a.valor; });
    Object.values(k).sort((a, b) => a.mes.localeCompare(b.mes) || a.inv.localeCompare(b.inv)).forEach((x) => rows.push([x.inv, x.mes, x.ap == null ? "" : numEs(x.ap), x.va == null ? "" : numEs(x.va)].map(csvEsc).join(";")));
    download("Inv_datos.csv", "\ufeff" + rows.join("\n") + "\n");
  }
  let toastT;
  function toast(msg, bad) {
    let t = $("#toast"); if (!t) { t = document.createElement("div"); t.id = "toast"; document.body.appendChild(t); }
    t.textContent = msg; t.className = bad ? "bad on" : "on"; clearTimeout(toastT); toastT = setTimeout(() => { t.className = ""; }, bad ? 6000 : 2500);
  }
  async function guard(fn, okMsg) { try { await fn(); if (okMsg) toast(okMsg); } catch (e) { console.error(e); toast(e.message || String(e), true); } }
  const Store = () => window.FinStore;
  const val = (sel, root) => { const el = (root || document).querySelector(sel); return el ? el.value : ""; };
  const num = (v) => { v = String(v).trim().replace(/\./g, (m, o, str) => (str.includes(",") ? "" : m)).replace(",", "."); const x = Number(v); return v === "" || isNaN(x) ? null : x; };
  const TIPOS = ["Gasto", "Ingreso", "Reembolso", "Traspaso", "Agrupado", "Ajuste"];
  const opts = (list, v) => list.map((x) => `<option ${x === v ? "selected" : ""}>${esc(x)}</option>`).join("");
  const catList = () => window.SEED.listas.map((l) => l.cat);
  const cuentaList = () => window.SEED.cuentas.map((c) => c.cuenta);
  async function refreshAll() { calc(); render(); }

  /* ================= INPUTS ================= */
  const ES = { editId: null, movQ: "", invMes: null };
  function filtrarMov() {
    const f = S.mf, q = String(f.q || "").toLowerCase().split(/\s+/).filter(Boolean), mn = num(f.min), mx = num(f.max);
    return eng.datos.filter((d) => {
      if (f.desde && d.fecha < f.desde) return false; if (f.hasta && d.fecha > f.hasta) return false;
      if (f.cuenta && d.cuenta !== f.cuenta) return false; if (f.tipo && d.tipo !== f.tipo) return false;
      if (f.cat && (f.cat === "(sin categoría)" ? d.cat : d.cat !== f.cat)) return false; if (f.rev && d.revisar !== "Sí") return false;
      const a = Math.abs(d.importe); if (mn != null && a < mn) return false; if (mx != null && a > mx) return false;
      if (q.length) { const hay = `${d.fecha} ${fechaEs(d.fecha)} ${d.cuenta} ${d.cat} ${d.concepto} ${d.importe} ${String(d.importe).replace(".", ",")} ${d.tipo} #${d.id}`.toLowerCase(); if (!q.every((w) => hay.includes(w))) return false; }
      return true;
    }).sort((a, b) => (a.fecha < b.fecha ? 1 : a.fecha > b.fecha ? -1 : b.id - a.id));
  }
  function vMovimientos() {
    if (ES.editId != null) {
      const d0 = window.SEED.datos.find((x) => x.id === ES.editId);
      if (d0) return `<section class="card edit"><h3>Editar movimiento #${d0.id}</h3>${editForm(d0)}<div class="btns"><button class="btn" data-act="saveMov">Guardar</button><button class="btn sec" data-act="cancelMov">Cancelar</button><button class="btn danger" data-act="delMov">Borrar${d0.grupo ? " (ambas filas)" : ""}</button></div></section>`;
      ES.editId = null;
    }
    const f = S.mf, rows = filtrarMov(), act = f.q || f.desde || f.hasta || f.cuenta || f.tipo || f.cat || f.rev || f.min || f.max;
    const inp = (k, ph, type) => `<input type="${type || "text"}" data-mf="${k}" value="${esc(f[k] || "")}" placeholder="${ph || ""}">`;
    const sel = (k, list, all) => `<select data-mf="${k}"><option value="">${all}</option>${list.map((x) => `<option ${f[k] === x ? "selected" : ""}>${esc(x)}</option>`).join("")}</select>`;
    let h = `<section class="card"><h3>Buscar y filtrar</h3><div class="fgrid">
      <label class="wide">Concepto / texto<input type="text" data-mf="q" value="${esc(f.q || "")}" placeholder="palabras del concepto, importe, categoría…" enterkeyhint="search"></label>
      <label>Desde${inp("desde", "", "date")}</label><label>Hasta${inp("hasta", "", "date")}</label>
      <label>Cuenta / tarjeta${sel("cuenta", cuentaList(), "Todas")}</label><label>Tipo${sel("tipo", TIPOS, "Todos")}</label>
      <label class="wide">Categoría${sel("cat", ["(sin categoría)"].concat(catList()), "Todas")}</label>
      <label>Importe mín. (±)${inp("min", "0", "text")}</label><label>Importe máx. (±)${inp("max", "", "text")}</label>
      <label class="chk wide"><input type="checkbox" data-mf="rev" ${f.rev ? "checked" : ""}> Solo marcados para revisar</label></div>
      <div class="btns"><button class="btn" data-act="mfGo">Buscar</button>${act ? '<button class="btn sec" data-act="mfClear">Limpiar filtros</button>' : ""}</div></section>`;
    if (ES.editId != null) {
      const d = window.SEED.datos.find((x) => x.id === ES.editId);
      if (d) h += `<section class="card edit"><h3>Editar movimiento #${d.id}</h3>${editForm(d)}<div class="btns"><button class="btn" data-act="saveMov">Guardar</button><button class="btn sec" data-act="cancelMov">Cancelar</button><button class="btn danger" data-act="delMov">Borrar${d.grupo ? " (ambas filas)" : ""}</button></div></section>`;
    }
    const tot = rows.reduce((a, d) => a + d.importe, 0), N = f.n || 40;
    h += `<section class="card"><h3>${act ? "Resultados" : "Movimientos recientes"}</h3><p class="muted" style="margin:0 0 6px">${rows.length} movimientos · suma <b class="${cls(tot)}">${eur(tot)}</b></p>` + (rows.slice(0, N).map((d) => `<div class="movw"><div class="movbtns"><button class="btn sm" data-act="editMov" data-id="${d.id}">Editar</button><button class="btn sm danger" data-act="delMovRow" data-id="${d.id}">Borrar</button></div><div class="mov" data-act="editMov" data-id="${d.id}"><div><b>${esc(d.concepto || "(sin concepto)")}</b><small class="sub">${fechaEs(d.fecha)} · ${esc(d.cuenta)} · ${esc(d.tipo)}${d.cat ? " · " + esc(d.cat) : ""}${d.revisar ? " · ⚑ revisar" : ""}</small></div><span class="${cls(d.importe)}">${eur(d.importe)}</span></div></div>`).join("") || '<p class="muted">Nada encontrado.</p>') + (rows.length > N ? `<div class="btns"><button class="btn sec" data-act="mfMore">Mostrar más (${rows.length - N})</button></div>` : "") + "</section>";
    return h;
  }
  function editForm(d) {
    return `<div class="fgrid" id="ed">
      <label>Fecha<input type="date" id="ed_fecha" value="${d.fecha}"></label><label>Importe<span class="amt"><input type="text" inputmode="text" id="ed_importe" value="${String(d.importe).replace(".", ",")}"><button type="button" class="pm" data-act="edSign">±</button></span></label>
      <label>Cuenta<select id="ed_cuenta">${opts(cuentaList(), d.cuenta)}</select></label><label>Tipo<select id="ed_tipo">${opts(TIPOS, d.tipo)}</select></label>
      <label class="wide">Categoría<select id="ed_cat"><option value=""></option>${opts(catList(), d.cat)}</select></label>
      <label class="wide">Concepto<input type="text" id="ed_concepto" value="${esc(d.concepto)}"></label>
      ${tarjetas().length ? `<label>Mes ${esc(tarjNombre())}<input type="month" id="ed_mes" value="${d.mesCobee || ""}"></label>` : ""}${eng.inmuebles.length > 1 ? `<label>Inmueble${inmSel('id="ed_inm"', eng.inmDe(d))}</label>` : ""}<label>Vinculado a (ID)<input type="text" inputmode="numeric" id="ed_vinc" value="${d.vinc ?? ""}"></label>
      <label>Grupo traspaso<input type="text" inputmode="numeric" id="ed_grupo" value="${d.grupo ?? ""}"></label><label>Revisar<select id="ed_rev"><option value=""></option><option ${d.revisar === "Sí" ? "selected" : ""}>Sí</option></select></label></div>`;
  }
  async function saveMov() {
    const d = window.SEED.datos.find((x) => x.id === ES.editId); if (!d) return;
    const n = num(val("#ed_importe")); if (n == null) throw new Error("Importe no válido");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(val("#ed_fecha"))) throw new Error("Fecha no válida");
    const nd = Object.assign({}, d, { fecha: val("#ed_fecha"), importe: n, cuenta: val("#ed_cuenta"), tipo: val("#ed_tipo"), cat: val("#ed_cat"), concepto: val("#ed_concepto").trim(), mesCobee: tarjetas().length ? val("#ed_mes") : d.mesCobee,
      vinc: num(val("#ed_vinc")), grupo: num(val("#ed_grupo")), revisar: val("#ed_rev") });
    if (eng.inmuebles.length > 1 && $("#ed_inm")) nd.inmueble = needsInm(nd.cat) ? Number(val("#ed_inm")) : (d.inmueble || null);
    await Store().updateDato(nd); Object.assign(d, nd); ES.editId = null; await refreshAll();
  }
  async function delMov(id) {
    if (id == null) id = ES.editId;
    const d = window.SEED.datos.find((x) => x.id === id); if (!d) return;
    const ids = d.grupo ? window.SEED.datos.filter((x) => x.grupo === d.grupo && x.tipo === "Traspaso").map((x) => x.id) : [d.id];
    if (!confirm(`¿Borrar ${ids.length > 1 ? "las " + ids.length + " filas del traspaso" : "este movimiento"}?\n${d.concepto} · ${eur(d.importe)}`)) return;
    await Store().deleteDatos(ids); window.SEED.datos = window.SEED.datos.filter((x) => !ids.includes(x.id)); if (ids.includes(ES.editId)) ES.editId = null; await refreshAll();
  }

  function vCuentas() {
    const f = window.SEED.fianza || {};
    let h = card("Cuentas", `<div class="tw"><table><thead><tr><th>Cuenta</th><th>Tipo</th><th class="r">Suma</th><th class="r">Saldo inicial</th></tr></thead><tbody>` +
      window.SEED.cuentas.map((c, i) => `<tr><td>${esc(c.cuenta)}<small class="sub">grupo: ${esc(c.grupo)}</small></td><td><select data-ci="${i}" data-cf="tipo">${opts(["Banco", "Inversión", "Tarjeta sin saldo", "Sin cuenta"], c.tipo)}</select></td><td class="r"><input type="checkbox" data-ci="${i}" data-cf="suma" ${c.suma ? "checked" : ""}></td><td class="r"><input class="in" type="text" inputmode="decimal" data-ci="${i}" data-cf="inicial" value="${String(c.inicial).replace(".", ",")}"></td></tr>`).join("") +
      `</tbody></table></div><div class="btns"><button class="btn" data-act="saveCuentas">Guardar cuentas</button></div><p class="muted">Los nombres no se pueden cambiar porque los usan tus movimientos.</p>`);
    if (f.importe) h += card("Fianza descontada del saldo", `<div class="fgrid"><label>Importe (€)<input type="text" inputmode="decimal" id="fz_imp" value="${String(f.importe ?? 0).replace(".", ",")}"></label><label>Desde<input type="date" id="fz_desde" value="${f.desde || ""}"></label></div><p class="muted">Se resta de Imagin Ahorro a partir de esa fecha.</p><div class="btns"><button class="btn" data-act="saveFianza">Guardar fianza</button></div>`);
    h += card("Añadir cuenta", `<div class="fgrid"><label>Nombre<input type="text" id="nc_nombre" placeholder="Ej.: Cuenta nómina"></label><label>Tipo<select id="nc_tipo"><option value="Banco">Cuenta o efectivo</option><option value="Inversión">Cuenta de inversión</option><option value="Tarjeta sin saldo">Tarjeta sin saldo</option></select></label><label>Saldo inicial (€)<input type="text" inputmode="text" id="nc_ini" placeholder="0,00"></label></div><p class="muted"><b>Tarjeta sin saldo</b>: una tarjeta de empresa (comida, beneficio…) que se recarga sola. Cada gasto con ella cuenta como gasto y, a la vez, como ingreso, y no tiene saldo propio.</p><div class="btns"><button class="btn sec" data-act="addCuenta">Añadir cuenta</button></div>`);
    return h;
  }
  function leerCuentas() {
    const cs = window.SEED.cuentas.map((c) => Object.assign({}, c));
    document.querySelectorAll("[data-ci]").forEach((el) => { const c = cs[Number(el.dataset.ci)], f = el.dataset.cf; if (f === "suma") c.suma = el.checked; else if (f === "inicial") { const n = num(el.value); if (n == null) throw new Error("Saldo inicial no válido en " + c.cuenta); c.inicial = n; } else c[f] = el.value; });
    return cs;
  }
  async function saveCuentas() { const cs = leerCuentas(); await Store().saveKV("cuentas", cs); window.SEED.cuentas = cs; await refreshAll(); }
  async function saveFianza() {
    const n = num(val("#fz_imp")); if (n == null) throw new Error("Importe no válido");
    const fz = { importe: n, desde: val("#fz_desde") || null }; await Store().saveKV("fianza", fz); window.SEED.fianza = fz; await refreshAll();
  }
  async function addCuenta() {
    const nm = val("#nc_nombre").trim(); if (!nm) throw new Error("Escribe el nombre");
    if (window.SEED.cuentas.some((c) => c.cuenta.toLowerCase() === nm.toLowerCase())) throw new Error("Ya existe esa cuenta");
    const tipo = val("#nc_tipo"), ini = val("#nc_ini").trim() === "" || tipo === "Inversión" ? 0 : num(val("#nc_ini")); if (ini == null) throw new Error("Saldo inicial no válido");
    const cs = (document.querySelector("[data-ci]") ? leerCuentas() : window.SEED.cuentas).concat([{ cuenta: nm, grupo: nm, suma: tipo !== "Tarjeta sin saldo", inicial: tipo === "Tarjeta sin saldo" ? 0 : ini, tipo, nota: "" }]);
    await Store().saveKV("cuentas", cs); window.SEED.cuentas = cs;
    if (tipo === "Tarjeta sin saldo" && !window.SEED.listas.some((l) => window.FinEngine.rolDe(l) === "ingresoTarjeta")) {
      const ls = window.SEED.listas.concat([{ grupo: "Ingreso", cat: "Ingreso " + nm, presupuesto: null, period: "Mensual", extra: null, rol: "ingresoTarjeta" }]);
      await Store().saveKV("listas", ls); window.SEED.listas = ls;
    }
    await refreshAll();
  }

  const grupoOpts = (sel) => [["Ingreso", "Ingresos"], ["Fijo", "Gastos fijos"], ["Variable", "Gastos variables"]].concat(eng.tieneInmuebles() ? [["Casa", "Gastos casa"]] : []).map(([v, l]) => `<option value="${v}" ${v === sel ? "selected" : ""}>${l}</option>`).join("");
  function vPres() {
    const G = ["Ingreso", "Fijo", "Variable", "Casa", "Otro"], P = ["Mensual", "Anual", "Solo año completo", "Puntual"];
    let h = "";
    const inms = eng.inmuebles, gl = (g) => (g === "Otro" ? "Otras" : g === "Ingreso" ? "Ingresos" : g === "Fijo" ? "Gastos fijos" : g === "Variable" ? "Gastos variables" : "Gastos casa");
    const nameCell = (l, i) => `<input class="nm" type="text" data-ln="${i}" value="${esc(l.cat)}" ${l.cat === "Sin categorizar" ? "disabled" : ""}>${["Ingreso", "Fijo", "Variable", "Casa"].includes(l.grupo) ? `<select class="gsel" data-li="${i}" data-lf="grupo" title="Grupo">${grupoOpts(l.grupo)}</select>` : ""}`;
    const perEx = (l, i) => `<td><select data-li="${i}" data-lf="period"><option value=""></option>${opts(P, l.period)}</select></td><td class="r"><input class="in" type="text" inputmode="decimal" data-li="${i}" data-lf="extra" value="${l.extra == null || l.extra === "" ? "" : String(l.extra).replace(".", ",")}"></td><td><button class="x" data-act="delCat" data-i="${i}" title="Borrar categoría">✕</button></td>`;
    G.forEach((g) => {
      const rows = window.SEED.listas.map((l, i) => [l, i]).filter(([l]) => l.grupo === g);
      if (!rows.length) return;
      if (g === "Casa" && inms.length) {
        const pv = (l, x) => (l.presInm && l.presInm[x.id] != null ? l.presInm[x.id] : l.presupuesto);
        h += card(gl(g), `<p class="muted" style="margin:0 0 8px">Pon el presupuesto de <b>cada inmueble</b>; el total de la categoría es la suma.</p><div class="tw"><table><thead><tr><th>Categoría</th>${inms.map((x) => `<th class="r">${esc(x.nombre)}</th>`).join("")}<th class="r">Total</th><th>Periodo</th><th class="r">Extra</th><th></th></tr></thead><tbody>` + rows.map(([l, i]) =>
          `<tr><td>${nameCell(l, i)}</td>${inms.map((x) => { const v = pv(l, x); return `<td class="r"><input class="in" type="text" inputmode="decimal" data-pc="${i}" data-pid="${x.id}" value="${v == null ? "" : String(v).replace(".", ",")}"></td>`; }).join("")}<td class="r"><b>${eur(inms.reduce((t, x) => t + (pv(l, x) || 0), 0))}</b></td>${perEx(l, i)}</tr>`).join("") + "</tbody></table></div>");
        return;
      }
      h += card(gl(g), `<div class="tw"><table><thead><tr><th>Categoría</th><th class="r">Presupuesto</th><th>Periodo</th><th class="r">Extra</th><th></th></tr></thead><tbody>` + rows.map(([l, i]) =>
        `<tr><td>${nameCell(l, i)}</td><td class="r"><input class="in" type="text" inputmode="decimal" data-li="${i}" data-lf="presupuesto" value="${l.presupuesto == null ? "" : String(l.presupuesto).replace(".", ",")}"></td>${perEx(l, i)}</tr>`).join("") + "</tbody></table></div>");
    });
    h += `<div class="btns" style="margin-bottom:12px"><button class="btn" data-act="savePres">Guardar presupuestos</button></div><p class="muted">«Extra» se suma solo cuando el periodo elegido es de 12 meses.</p>`;
    const ng = S.nkGrupo && ["Ingreso", "Fijo", "Variable", "Casa"].includes(S.nkGrupo) && (S.nkGrupo !== "Casa" || eng.tieneInmuebles()) ? S.nkGrupo : "Variable", ex = new Set(window.SEED.listas.map((l) => l.cat.toLowerCase())), sug = (wzCats().find(([g]) => g === ng) || [ng, []])[1];
    h += card("Añadir categoría", `<div class="fgrid"><label class="wide">Grupo<select id="nk_grupo" data-k="nkGrupo">${grupoOpts(ng)}</select></label></div>
      <p class="wzg">Elige entre las habituales</p><div class="chips2">${sug.map((c) => ex.has(c.toLowerCase()) ? `<button class="chipb on" disabled>✓ ${esc(c)}</button>` : `<button class="chipb ${WZ.sel[c] ? "on" : ""}" data-act="wzChip" data-g="${ng}" data-n="${esc(c)}">${esc(c)}</button>`).join("")}</div>
      <div class="btns"><button class="btn sec" data-act="wzAddChips">Añadir las elegidas</button></div>
      <p class="wzg">O escribe la tuya</p><div class="fgrid"><label class="wide">Nombre<input type="text" id="nk_nombre" placeholder="Ej.: Gimnasio"></label></div>
      <p class="muted">Fijo = gastos que se repiten (seguros, suscripciones…). Variable = el resto.${eng.tieneInmuebles() ? " «Gastos casa» = gastos de tus inmuebles (comunidad, IBI…); su presupuesto se pone por inmueble en la tabla de arriba." : ""} Puedes cambiar el nombre y el grupo de una categoría en la tabla (pulsa «Guardar presupuestos»), o borrarla con ✕ si no tiene movimientos.</p><div class="btns"><button class="btn sec" data-act="addCat">Añadir categoría</button></div>`);
    return h;
  }
  async function savePres() {
    const S0 = window.SEED, ls = S0.listas.map((l) => Object.assign({}, l));
    document.querySelectorAll("[data-li]").forEach((el) => { const l = ls[Number(el.dataset.li)], f = el.dataset.lf;
      if (f === "period") l.period = el.value || null; else if (f === "grupo") l.grupo = el.value; else { const raw = el.value.trim(); if (raw === "") l[f] = null; else { const n = num(raw); if (n == null) throw new Error("Importe no válido en " + l.cat); l[f] = n; } } });
    const tocadas = new Set();
    document.querySelectorAll("[data-pc]").forEach((el) => { const i = Number(el.dataset.pc), l = ls[i], id = el.dataset.pid; if (!tocadas.has(i)) { tocadas.add(i); l.presInm = {}; l.presupuesto = null; }
      const raw = el.value.trim(); if (raw === "") return; const n = num(raw); if (n == null) throw new Error("Importe no válido en " + l.cat); l.presInm[id] = n; });
    const ren = [];
    document.querySelectorAll("[data-ln]").forEach((el) => { const i = Number(el.dataset.ln), nu = el.value.trim(), old = S0.listas[i].cat; if (!nu) throw new Error("Hay una categoría sin nombre"); if (nu !== old) { ls[i].cat = nu; ren.push([old, nu]); } });
    const nombres = ls.map((l) => l.cat.toLowerCase()); if (new Set(nombres).size !== nombres.length) throw new Error("Hay dos categorías con el mismo nombre");
    for (const [old, nu] of ren) { await Store().renameCat(old, nu); S0.datos.forEach((d) => { if (d.cat === old) d.cat = nu; }); }
    await Store().saveKV("listas", ls); S0.listas = ls; await refreshAll();
  }
  async function addCat() {
    const nm = val("#nk_nombre").trim(); if (!nm) throw new Error("Escribe el nombre");
    if (window.SEED.listas.some((l) => l.cat.toLowerCase() === nm.toLowerCase())) throw new Error("Ya existe esa categoría");
    const grupo = val("#nk_grupo"), rol = grupo === "Ingreso" && /alquiler/i.test(nm) && eng.tieneInmuebles() ? "alquiler" : "";
    const ls = window.SEED.listas.concat([Object.assign({ grupo, cat: nm, presupuesto: null, period: "Mensual", extra: null }, rol ? { rol } : {})]);
    await Store().saveKV("listas", ls); window.SEED.listas = ls; await refreshAll();
  }
  async function delCat(i) {
    const l = window.SEED.listas[i]; if (!l) return;
    if (window.SEED.datos.some((d) => d.cat === l.cat)) throw new Error("«" + l.cat + "» tiene movimientos; no se puede borrar");
    if (!confirm("¿Borrar la categoría «" + l.cat + "»?")) return;
    const ls = window.SEED.listas.filter((_, k) => k !== i); await Store().saveKV("listas", ls); window.SEED.listas = ls; await refreshAll();
  }

  function vInvInputs() {
    const mes = ES.invMes || last, metas = window.SEED.invMeta;
    const ap = (n) => window.SEED.invAport.filter((a) => a.inv === n && a.mes === mes).reduce((s, a) => s + a.importe, 0), vl = (n) => { const x = window.SEED.invValor.find((a) => a.inv === n && a.mes === mes); return x ? x.valor : null; };
    const act = metas.filter((m) => m.estado !== "Cerrada" || (m.fin && m.fin.slice(0, 7) >= mes));
    let h = card("Cierre de mes: aportado y valor", `<div class="filters"><label>Mes ${`<input type="month" id="iv_mes" value="${mes}">`}</label></div>` +
      `<div class="tw"><table><thead><tr><th>Inversión</th><th class="r">Aportado</th><th class="r">Valor a fin de mes</th></tr></thead><tbody>` +
      act.map((m, i) => { const a = ap(m.nombre), v = vl(m.nombre); return `<tr><td>${esc(m.nombre)}<small class="sub">${esc(m.plataforma || "")}</small></td><td class="r"><input class="in" type="text" inputmode="decimal" data-iv="${esc(m.nombre)}" data-ivf="ap" value="${a ? String(a).replace(".", ",") : ""}"></td><td class="r"><input class="in" type="text" inputmode="decimal" data-iv="${esc(m.nombre)}" data-ivf="va" value="${v == null ? "" : String(v).replace(".", ",")}"></td></tr>`; }).join("") +
      `</tbody></table></div><div class="btns"><button class="btn" data-act="saveIv">Guardar mes</button></div><p class="muted">Las aportaciones de un mes no aparecen en Inversiones hasta que anotes el valor de ese mes. Deja en blanco lo que no quieras guardar.</p>`);
    h += card("Estado de cada inversión", `<div class="tw"><table><thead><tr><th>Inversión</th><th>Estado</th><th>Inicio</th><th>Fin</th><th class="r">Recibido al cerrar</th></tr></thead><tbody>` + metas.map((m, i) => { const rec = m.fin ? -window.SEED.invAport.filter((a) => a.inv === m.nombre && a.mes === m.fin.slice(0, 7) && a.importe < 0).reduce((t, a) => t + a.importe, 0) : 0; return `<tr><td>${esc(m.nombre)}</td><td><select data-xi="${i}" data-xf="estado">${opts(["Activa", "Cerrada"], m.estado === "Cerrada" || m.estado === "Vendida" ? "Cerrada" : "Activa")}</select></td><td><input type="date" data-xi="${i}" data-xf="inicio" value="${m.inicio || ""}"></td><td><input type="date" data-xi="${i}" data-xf="fin" value="${m.fin || ""}"></td><td class="r"><input class="in" type="text" inputmode="decimal" data-xi="${i}" data-xf="rec" value="${rec ? String(Math.round(rec * 100) / 100).replace(".", ",") : ""}" placeholder="si cerrada"></td></tr>`; }).join("") + `</tbody></table></div><div class="btns"><button class="btn" data-act="saveMeta">Guardar estados</button></div><p class="muted">Para cerrar una inversión: estado «Cerrada», fecha de fin y el <b>importe que recibiste</b> al cerrarla. A partir de ese mes su valor pasa a 0.</p>`);
    h += card("Nueva inversión", invForm());
    return h;
  }
  async function saveIv() {
    const mes = val("#iv_mes") || last, S0 = window.SEED; const ap = S0.invAport.filter((a) => a.mes !== mes), vl = S0.invValor.filter((a) => a.mes !== mes);
    const keep = S0.invAport.filter((a) => a.mes === mes), keepV = S0.invValor.filter((a) => a.mes === mes), names = new Set();
    document.querySelectorAll("[data-iv]").forEach((el) => names.add(el.dataset.iv));
    keep.filter((a) => !names.has(a.inv)).forEach((a) => ap.push(a)); keepV.filter((a) => !names.has(a.inv)).forEach((a) => vl.push(a));
    names.forEach((nm) => { const a = num(val(`[data-iv="${nm.replace(/"/g, '\\"')}"][data-ivf="ap"]`)), v = num(val(`[data-iv="${nm.replace(/"/g, '\\"')}"][data-ivf="va"]`));
      if (a != null && a !== 0) ap.push({ inv: nm, mes, importe: a }); if (v != null) vl.push({ inv: nm, mes, valor: v }); });
    await Store().saveKV("invAport", ap); await Store().saveKV("invValor", vl); S0.invAport = ap; S0.invValor = vl; await refreshAll();
  }
  async function saveMeta() {
    const S0 = window.SEED, ms = S0.invMeta.map((m) => Object.assign({}, m)), rec = {};
    document.querySelectorAll("[data-xi]").forEach((el) => { const i = Number(el.dataset.xi), m = ms[i], f = el.dataset.xf;
      if (f === "rec") { const raw = el.value.trim(); if (raw !== "") { const n = num(raw); if (n == null || n < 0) throw new Error("Importe no válido en " + m.nombre); rec[i] = n; } } else m[f] = el.value || null; });
    let ap = S0.invAport.map((a) => Object.assign({}, a)), vl = S0.invValor.map((a) => Object.assign({}, a));
    ms.forEach((m, i) => {
      if (m.estado === "Cerrada") {
        if (!m.fin) throw new Error("«" + m.nombre + "»: pon la fecha de fin para cerrarla");
        const mes = m.fin.slice(0, 7);
        if (rec[i] != null) { ap = ap.filter((a) => !(a.inv === m.nombre && a.mes === mes && a.importe < 0)); if (rec[i] > 0) ap.push({ inv: m.nombre, mes, importe: -rec[i] }); }
        if (rec[i] != null || !vl.some((v) => v.inv === m.nombre && v.mes === mes)) { vl = vl.filter((v) => !(v.inv === m.nombre && v.mes === mes)); vl.push({ inv: m.nombre, mes, valor: 0 }); }
      }
    });
    await Store().saveKV("invMeta", ms); await Store().saveKV("invAport", ap); await Store().saveKV("invValor", vl); S0.invMeta = ms; S0.invAport = ap; S0.invValor = vl; await refreshAll();
  }
  const invRow = () => `<div class="fgrid ni_row"><label>Mes (a cierre de mes)<input type="month" class="ni_m"></label><label>Valor ese día (€)<input type="text" inputmode="decimal" class="ni_v" placeholder="€"></label></div>`;
  function invForm() {
    const cs = window.SEED.cuentas.filter((c) => c.tipo === "Inversión").map((c) => c.cuenta);
    if (!cs.length) return `<p class="muted">Para añadir una inversión necesitas antes una <b>cuenta de inversión</b> (la plataforma donde la tienes). Créala en Cuentas.</p>`;
    return `<div class="fgrid"><label class="wide">Plataforma (cuenta de inversión)<select id="ni_cuenta">${opts(cs, "")}</select></label><label>Nombre<input type="text" id="ni_nombre" placeholder="Ej.: Fondo indexado"></label><label>Tipo<input type="text" id="ni_tipo" placeholder="Fondo, ETF, Cripto…"></label><label class="wide">Fecha de inicio<input type="date" id="ni_ini" value="${today}"></label></div>
      <p class="wzg">Al inicio (opcional)</p><div class="fgrid"><label>Aportado al inicio (€)<input type="text" inputmode="decimal" id="ni_ap0" placeholder="opcional"></label><label>Valor al inicio (€)<input type="text" inputmode="decimal" id="ni_va0" placeholder="opcional"></label></div>
      <p class="wzg">Valor a una fecha (opcional)</p><p class="muted" style="margin:0 0 6px">Elige un <b>cierre de mes</b> y el valor que tenía. Con <b>+</b> añades más meses (por ejemplo octubre, noviembre y diciembre). Si no sabes alguno, déjalo vacío: se rellena luego en <b>Inputs → Inversiones → Cierre de mes</b>.</p>
      <div id="ni_rows">${invRow()}</div><div class="btns"><button class="btn sec" data-act="invRow">+ Añadir otro mes</button></div>
      <div class="btns"><button class="btn" data-act="addInv">Añadir esta inversión</button></div>`;
  }
  async function addInv() {
    const nm = val("#ni_nombre").trim(); if (!nm) throw new Error("Escribe el nombre");
    if (window.SEED.invMeta.some((m) => m.nombre.toLowerCase() === nm.toLowerCase())) throw new Error("Ya existe");
    if (!val("#ni_cuenta")) throw new Error("Crea antes la cuenta de inversión (pestaña Cuentas)");
    const im = (id) => { const v = val(id).trim(); if (v === "") return null; const n = num(v); if (n == null || n < 0) throw new Error("Importe no válido"); return n; };
    const ap0 = im("#ni_ap0"), va0 = im("#ni_va0"), ini = val("#ni_ini") || today, m0 = ini.slice(0, 7), cta = val("#ni_cuenta"), r2 = (x) => Math.round(x * 100) / 100;
    const filas = [...document.querySelectorAll("#ni_rows .ni_row")].map((r) => [r.querySelector(".ni_m").value, r.querySelector(".ni_v").value.trim()]).filter(([m, v]) => m || v).map(([m, v]) => {
      if (!m || !v) throw new Error("Completa el mes y el valor de cada fila (o bórralos)"); const n = num(v); if (n == null || n < 0) throw new Error("Valor no válido"); if (m < m0) throw new Error("Hay un mes anterior a la fecha de inicio"); return [m, n]; });
    const ms = window.SEED.invMeta.concat([{ col: window.SEED.invMeta.length, nombre: nm, tipo: val("#ni_tipo"), plataforma: cta, cuenta: cta, estado: "Activa", inicio: ini, fin: null }]);
    const apN = window.SEED.invAport.map((a) => Object.assign({}, a)), vaN = window.SEED.invValor.map((a) => Object.assign({}, a));
    if (ap0) apN.push({ inv: nm, mes: m0, importe: ap0 });
    if (va0 != null) vaN.push({ inv: nm, mes: m0, valor: va0 });
    filas.forEach(([m, n]) => { const e = vaN.find((a) => a.inv === nm && a.mes === m); if (e) e.valor = n; else vaN.push({ inv: nm, mes: m, valor: n }); });
    if (ap0) { const cs = window.SEED.cuentas.map((c) => (c.cuenta === cta ? Object.assign({}, c, { inicial: r2((c.inicial || 0) + ap0) }) : c)); await Store().saveKV("cuentas", cs); window.SEED.cuentas = cs; }
    await Store().saveKV("invMeta", ms); window.SEED.invMeta = ms; await Store().saveKV("invAport", apN); window.SEED.invAport = apN; await Store().saveKV("invValor", vaN); window.SEED.invValor = vaN; await refreshAll();
  }

  function vOtros() {
    let h = "";
    h += card("Copia de seguridad (Excel)", `<p>Tus datos están en la base de datos, pero puedes sacarlos cuando quieras en el formato de tu Excel (Datos: columnas A:M, separador «;»).</p><div class="btns"><button class="btn" data-act="csv">Datos (.csv)</button><button class="btn sec" data-act="csvinv">Inv datos (.csv)</button><button class="btn sec" data-act="json">Todo (.json)</button></div>`);
    h += card("Importar movimientos desde un CSV", vImportCsv());
    const L = window.FinLLM, hk = L && L.getKey();
    h += card("IA gratuita (Groq)", `<p>Interpreta lo que dictas usando tu histórico (modelo Llama de Groq). Si falla o no hay clave, se usa el intérprete local.</p>
      <div class="fgrid"><label>Clave API de Groq<input type="password" id="ia_key" autocomplete="off" placeholder="${hk ? "Guardada en este dispositivo (••••" + esc(hk.slice(-4)) + ")" : "gsk_…"}"></label>
      <label>Modelo (opcional)<input type="text" id="ia_model" value="${esc(L ? L.getModel() : "")}" placeholder="automático"></label><label>Usar IA<select id="ia_on"><option value="1" ${L && L.iaOn() ? "selected" : ""}>Sí</option><option value="0" ${L && !L.iaOn() ? "selected" : ""}>No</option></select></label></div>
      <div class="btns"><button class="btn" data-act="iaSave">Guardar</button><button class="btn sec" data-act="iaTest">Probar</button>${hk ? '<button class="btn danger" data-act="iaDel">Borrar clave</button>' : ""}</div>
      <p class="muted"><b>Privacidad:</b> la clave se guarda solo en este dispositivo (nunca en la base de datos). A Groq se envía la frase que dictas y ~15 movimientos parecidos de tu histórico (concepto, cuenta, categoría, fecha) sin importes; solo si hablas de un reembolso se añaden hasta 6 gastos candidatos con su importe. Groq indica que por defecto no conserva las peticiones, aunque puede guardar registros hasta 30 días; no está claro si las usa para entrenar (puedes desactivar el registro en Groq → Data Controls). Si no quieres que salgan estos datos, pon «Usar IA: No».</p>`);
    if (LOCAL) h += card("Mis datos en este móvil", `<p>Tus datos se guardan solo en este dispositivo. Para pasarlos a otro móvil, o por seguridad, descarga una copia (JSON) y luego impórtala donde quieras.</p><div class="btns"><label class="btn sec filebtn">Importar copia (.json)<input type="file" id="imp_file" accept=".json,application/json" hidden></label><button class="btn danger" data-act="wipe">Borrar todos mis datos</button></div><p class="muted">Importar sustituye todo lo que hay ahora en este móvil.</p>`);
    else h += card("Sesión", `<div class="btns"><button class="btn danger" data-act="logout">Cerrar sesión</button></div>`);
    h += vNube();
    return h;
  }
  const PEND0 = [{ id: 1, dir: "cobro", quien: "Ale", concepto: "Vuelo (Interra)", importe: 80, estado: "Pendiente" }, { id: 2, dir: "cobro", quien: "Juan", concepto: "Poker", importe: 5, estado: "Pendiente" }, { id: 3, dir: "cobro", quien: "Corte Inglés", concepto: "", importe: 16, estado: "Pendiente" }, { id: 4, dir: "cobro", quien: "PwC", concepto: "Dietas Boadilla Octubre", importe: 181.38, estado: "Pendiente" }, { id: 5, dir: "cobro", quien: "Papá", concepto: "Medicamento", importe: 10.6, estado: "Pendiente" }, { id: 6, dir: "cobro", quien: "PwC", concepto: "Dietas Boadilla Noviembre", importe: 181.38, estado: "Pendiente" }];
  const PE = { edit: null };
  const getPend = () => (Array.isArray(window.SEED.pendientes) ? window.SEED.pendientes : PEND0);
  async function setPend(l) { await Store().saveKV("pendientes", l); window.SEED.pendientes = l; }
  function vPend() {
    const l = getPend(), pend = (dir) => l.filter((x) => x.dir === dir && x.estado === "Pendiente").reduce((a, x) => a + x.importe, 0);
    const me = pend("cobro"), debo = pend("pago"), ed = PE.edit != null ? l.find((x) => x.id === PE.edit) : null;
    let h = `<div class="kpis">${kpi("Me deben", eur(me), "pos")}${kpi("Debo", eur(debo), "neg")}</div>`;
    h += card(ed ? "Editar pendiente" : "Nuevo pendiente", `<div class="fgrid"><label>Tipo<select id="pe_dir"><option value="cobro" ${!ed || ed.dir === "cobro" ? "selected" : ""}>Me deben</option><option value="pago" ${ed && ed.dir === "pago" ? "selected" : ""}>Debo</option></select></label>
      <label>Importe (€)<input type="text" inputmode="text" id="pe_imp" value="${ed ? String(ed.importe).replace(".", ",") : ""}" placeholder="0,00"></label>
      <label>Quién<input type="text" id="pe_quien" value="${ed ? esc(ed.quien) : ""}" placeholder="Persona o empresa"></label>
      <label>Concepto<input type="text" id="pe_conc" value="${ed ? esc(ed.concepto) : ""}" placeholder="Para qué es"></label></div>
      <div class="btns"><button class="btn" data-act="peSave">${ed ? "Guardar cambios" : "Añadir"}</button>${ed ? '<button class="btn sec" data-act="peCancel">Cancelar</button>' : ""}</div>`);
    const bloque = (dir, tit) => {
      const it = l.filter((x) => x.dir === dir).sort((a, b) => (a.estado === "Pendiente" ? 0 : 1) - (b.estado === "Pendiente" ? 0 : 1) || b.id - a.id);
      return card(tit, it.length ? it.map((x) => `<div class="pitem ${x.estado === "Pendiente" ? "" : "hecho"}"><div class="pt"><div><b>${esc(x.quien || "—")}</b><small class="sub">${esc(x.concepto || "(sin concepto)")} · ${x.estado === "Pendiente" ? "pendiente" : dir === "cobro" ? "cobrado" : "pagado"}</small></div><b>${eur(x.importe)}</b></div><div class="btns"><button class="btn sm" data-act="peDone" data-id="${x.id}">${x.estado === "Pendiente" ? (dir === "cobro" ? "Cobrado" : "Pagado") : "Reabrir"}</button><button class="btn sm sec" data-act="peEdit" data-id="${x.id}">Editar</button><button class="btn sm danger" data-act="peDel" data-id="${x.id}">Borrar</button></div></div>`).join("") : '<p class="muted">Nada registrado.</p>', ` <small class="muted">· pendiente ${eur(dir === "cobro" ? me : debo)}</small>`);
    };
    return h + bloque("cobro", "Me deben") + bloque("pago", "Debo");
  }
  async function peSave() {
    const imp = num(val("#pe_imp")); if (imp == null || imp <= 0) throw new Error("Importe no válido");
    const quien = val("#pe_quien").trim(); if (!quien) throw new Error("Falta quién");
    const l = getPend().slice(), o = { dir: val("#pe_dir"), quien, concepto: val("#pe_conc").trim(), importe: Math.round(imp * 100) / 100 };
    if (PE.edit != null) { const i = l.findIndex((x) => x.id === PE.edit); l[i] = Object.assign({}, l[i], o); } else l.push(Object.assign({ id: Math.max(0, ...l.map((x) => x.id)) + 1, estado: "Pendiente" }, o));
    await setPend(l); PE.edit = null; render();
  }
  /* ================= GUÍA ================= */
  function vGuia() {
    const g = (t, b) => card(t, b);
    const loc = LOCAL ? g("Dónde se guardan tus datos", `<p>Tus datos están <b>solo en este móvil</b>, dentro de la app instalada. Nadie más los ve, ni siquiera quien te ha pasado la app.</p><p>Por eso: <b>usa siempre la app desde su icono</b>, no borres el icono y <b>haz una copia al mes</b> (Inputs → Otros → Copia de seguridad → Todo .json). Si cambias de móvil, importa esa copia en Inputs → Otros → Mis datos.</p>`) : "";
    const ins = LOCAL ? g("Instalar la app en el móvil", `<p><b>iPhone (Safari):</b> toca Compartir (cuadrado con flecha hacia arriba) → <b>Añadir a pantalla de inicio</b> → <b>Añadir</b>. Abre siempre la app desde ese icono.</p><p><b>Android (Chrome):</b> toca el menú <b>⋮</b> (arriba a la derecha) → <b>Instalar aplicación</b> (o <b>Añadir a pantalla de inicio</b>) → <b>Instalar</b>.</p>`) : "";
    const intro = LOCAL ? `<div class="info">Toda la configuración inicial se puede cambiar <b>en cualquier momento</b> en la pestaña <b>Inputs</b>: cuentas, categorías y presupuestos, inversiones, inmuebles…</div>` : "";
    const csv = g("0. Importar tu histórico (opcional)", vImportCsv());
    return loc + ins + intro + csv + `<p class="muted" style="margin:0 0 10px">Todo se hace desde Inputs y Añadir. Las pestañas Inversión (Inversiones, Casa, Hipoteca) y Gastos → tarjeta aparecen solas cuando añades inversiones, inmuebles o una tarjeta sin saldo.</p>` +
      g("1. Cuentas", `<p>En <b>Inputs → Cuentas → Añadir cuenta</b> crea cada una de tus cuentas con su <b>saldo inicial</b> (lo que tienes hoy, o el saldo con el que empieza tu historial). Tipos: <b>cuenta o efectivo</b>, <b>cuenta de inversión</b> y <b>tarjeta sin saldo</b>.</p><p>Si inviertes, crea aquí también <b>cada plataforma</b> donde tienes inversiones (broker, banco, cripto…) como cuenta de inversión: las inversiones concretas se añaden después (punto 4), pero la cuenta hay que crearla antes.</p><p>El saldo de cada cuenta = saldo inicial + todos sus movimientos.</p>`) +
      g("2. Categorías y presupuestos", `<p>En <b>Inputs → Presupuestos → Añadir categoría</b> crea las categorías que te interesen (Nómina, Alquiler, Supermercado, Ocio…). Elige su grupo: <b>Ingreso</b>, <b>Fijo</b> (gastos que se repiten) o <b>Variable</b>.</p><p>El presupuesto es opcional: pon un importe y si es <b>mensual</b>, <b>anual</b>, <b>solo año completo</b> o <b>puntual</b>. Con él verás en Gastos → Periodo cuánto llevas frente a lo previsto.</p>`) +
      g("3. Añadir movimientos", `<p>En <b>Añadir</b> escribe o dicta (con el micrófono del teclado) siguiendo el orden de la guía: fecha, cuenta, tipo, categoría, concepto, importe. Pulsa <b>Interpretar</b>, revisa las fichas y <b>Guardar</b>.</p><p><b>Tipos</b>: Gasto (sale dinero), Ingreso (entra), Reembolso (te devuelven parte de un gasto), Traspaso (mueves dinero entre tus cuentas: son dos filas, no cuenta como gasto ni ingreso).</p><p>También puedes añadir una fila a mano con <b>+ Fila</b>. Para corregir un movimiento: Inputs → Movimientos → toca el movimiento.</p>`) +
      g("4. Inversiones", `<p>1) Crea una <b>cuenta de inversión</b> (la plataforma) en Inputs → Cuentas. 2) En <b>Inputs → Inversiones → Nueva inversión</b> añade cada una (fondo, acción, cripto…) con su <b>fecha de inicio</b> y asígnala a esa plataforma. Las aportaciones y el valor (al inicio y hoy) son <b>opcionales</b>: puedes rellenarlos luego.</p><p>Cada mes, en <b>Cierre de mes</b>, anota lo aportado y el <b>valor a fin de mes</b>. Un traspaso hacia la cuenta de inversión suma como aportación a la inversión que elijas. La pestaña <b>Inversión</b> aparecerá sola.</p>`) +
      g("5. Inmuebles e hipoteca", `<p>En <b>Inputs → Inmuebles → Añadir inmueble</b> pon el nombre o calle, fecha y precio de compra, (opcional) su valor a un cierre de mes, que luego puedes ir actualizando en <b>Valor por mes</b>, y, si la hay, la hipoteca (capital, plazo, interés y fecha de la primera cuota).</p><p>Al añadir el primero aparece el grupo <b>Gastos casa</b> en Presupuestos (Inputs → Presupuestos → Añadir categoría) para que crees tus propias categorías (comunidad, IBI…). Si hay hipoteca se crean solo «Hipoteca - Intereses» y «Hipoteca - Amortización». Con <b>varios inmuebles</b>, cada gasto o ingreso de casa te pide elegir de cuál es, y Casa e Hipoteca tienen un filtro por inmueble.</p><p>Pon el <b>valor de mercado</b> al día cuando quieras ver el patrimonio «a mercado».</p>`) +
      g("6. Tarjeta sin saldo", `<p>Para una tarjeta de empresa (comida, transporte…) que se recarga sola: añade una cuenta de tipo <b>Tarjeta sin saldo</b>. Cada gasto con ella cuenta como gasto y, a la vez, como ingreso automático (para que no altere tu saldo). Al anotar gastos con ella se pide el <b>mes de cierre</b>, y en Gastos aparece una pestaña con lo gastado cada mes para cuadrarlo con el extracto.</p>`) +
      g("7. Pendientes", `<p>En <b>Inputs → Pendientes</b> apunta el dinero que te deben o que debes: importe, quién y concepto. Márcalo como cobrado o pagado cuando se resuelva. No afecta a tu saldo; es solo un recordatorio.</p>`) +
      g("8. IA gratuita (opcional)", `<p>Con una IA gratuita (Groq) puedes dictar o escribir un movimiento y la app lo clasifica sola. Sin ella funciona un intérprete básico. Pasos:</p><ol class="guia"><li>Abre <b>console.groq.com</b> (botón de abajo) y pulsa <b>Sign up</b> o <b>Log in</b>. Puedes entrar con Google, GitHub o con tu correo.</li><li>Si usas el correo, confírmalo con el enlace que te llega y vuelve a la página.</li><li>Ya dentro, en el menú de la izquierda pulsa <b>API Keys</b>.</li><li>Pulsa <b>Create API Key</b>, ponle un nombre (por ejemplo «Finanzas») y pulsa <b>Submit</b>.</li><li>Aparece una clave que empieza por <b>gsk_</b>. <b>Cópiala ahora</b>: solo se muestra una vez (mantén el dedo sobre ella → Copiar).</li><li>Vuelve a esta app, pégala en el cuadro de abajo y pulsa <b>Guardar y probar</b>. Debe salir «Groq responde ✓».</li></ol><p class="muted">El plan gratuito no debería pedirte tarjeta. Si te la pide, salta este paso: la app funciona igual con el intérprete básico.</p><p>La clave se guarda solo en este dispositivo. En Inputs → Otros → IA gratuita puedes cambiarla, probarla o desactivarla.</p>`) +
      (LOCAL ? g("10. Base de datos propia (opcional)", `<p>En <b>Inputs → Otros → Guardar mis datos en una base de datos propia</b> tienes los pasos para crear tu Supabase gratuito y pasar allí tus datos.</p>`) : "") +
      g("9. Copia de seguridad", `<p>En <b>Inputs → Otros → Copia de seguridad</b> puedes descargar tus datos (CSV o JSON). Hazlo una vez al mes y guárdalo en tu nube o correo.</p>`);
  }

  /* ================= INMUEBLES ================= */
  const INM = { edit: null };
  function inmDatos(id) { return window.SEED.datos.filter((d) => ROLES_INM.includes(eng.ROL[d.cat]) && eng.inmDe(d) === id).length; }
  const imRowOld = (m, v) => `<div class="fgrid im_row"><label>Mes (a cierre de mes)<input type="month" class="im_m" value="${m || ""}"></label><label>Valor ese mes (€)<input type="text" inputmode="decimal" class="im_v" value="${v == null || v === "" ? "" : String(v).replace(".", ",")}" placeholder="€"></label></div>`;
  function vInm() {
    const l = eng.inmuebles, ed = INM.edit === null ? null : INM.edit === "new" ? {} : l.find((x) => x.id === INM.edit);
    if (!ed) {
      let h = card("Mis inmuebles", l.length ? l.map((x) => `<div class="pitem"><div class="pt"><div><b>${esc(x.nombre)}</b><small class="sub">Compra ${fechaEs(x.compra)} · precio ${eur0(x.precio)} · valor ${eur0(eng.valorInm(x, today))} · ${x.hipoteca ? "hipoteca " + eur0(x.hipoteca.capital) : "sin hipoteca"}</small></div></div><div class="btns"><button class="btn sm sec" data-act="inmEdit" data-id="${x.id}">Editar</button><button class="btn sm danger" data-act="inmDel" data-id="${x.id}">Borrar</button></div></div>`).join("") : '<p class="muted">Todavía no tienes ningún inmueble. Al añadir el primero aparecerán las pestañas Casa (y Hipoteca, si la tiene) en Inversión y el grupo «Gastos casa» en Presupuestos, donde creas tus propias categorías.</p>');
      h += `<div class="btns" style="margin-bottom:12px"><button class="btn" data-act="inmEdit" data-id="new">+ Añadir inmueble</button></div>`;
      if (l.length) {
        const ym = S.imMes || today.slice(0, 7), fin = eomYm(ym);
        h += card("Valor por mes", `<div class="filters"><label>Mes <input type="month" data-k="imMes" value="${ym}"></label></div><p class="muted" style="margin:0 0 8px">Valor de cada inmueble a final de ese mes. Si un mes no tiene valor apuntado, se usa el del mes anterior.</p><div class="tw"><table><thead><tr><th>Inmueble</th><th class="r">Valor a fin de mes</th></tr></thead><tbody>` + l.map((x) => {
          if (fin < x.compra) return `<tr><td>${esc(x.nombre)}</td><td class="r muted">aún no comprado</td></tr>`;
          const inf = eng.valorInmInfo(x, fin), exacto = inf.origen === "serie" && inf.mes === ym, nota = exacto ? "" : inf.origen === "serie" ? `usa el de ${lblYm(inf.mes)}` : inf.origen === "compra" ? "usa el precio de compra" : "valor sin fecha";
          return `<tr><td>${esc(x.nombre)}${nota ? `<small class="sub">${nota}</small>` : ""}</td><td class="r"><input class="in" type="text" inputmode="decimal" data-ivm="${x.id}" data-orig="${inf.valor}" value="${String(inf.valor).replace(".", ",")}"></td></tr>`;
        }).join("") + `</tbody></table></div><div class="btns"><button class="btn" data-act="inmValSave">Guardar valores de ${lblYm(ym)}</button></div>`);
      }
      if (l.length > 1) h += `<p class="muted">Con varios inmuebles, cada gasto o ingreso de casa pide elegir de cuál es. En Casa e Hipoteca puedes filtrar por inmueble.</p>`;
      return h;
    }
    const hp = ed.hipoteca, nuevo = INM.edit === "new";
    const v = (x) => (x == null ? "" : String(x).replace(".", ","));
    return card(nuevo ? "Nuevo inmueble" : "Editar inmueble", `<div class="fgrid"><label class="wide">Nombre o calle<input type="text" id="im_nombre" value="${esc(ed.nombre || "")}" placeholder="Ej.: Calle Mayor 12"></label>
      <label>Fecha de compra<input type="date" id="im_compra" value="${ed.compra || ""}"></label><label>Precio de compra (€)<input type="text" inputmode="decimal" id="im_precio" value="${v(ed.precio)}"></label>
      <div class="wide"><p class="wzg">Valor de la vivienda (opcional)</p><div class="fgrid"><label>Mes (a cierre de mes)<input type="month" id="im_vm" value="${(ed.valores && ed.valores.length ? ed.valores[ed.valores.length - 1].mes : "")}"></label><label>Valor ese mes (€)<input type="text" inputmode="decimal" id="im_vv" value="${ed.valores && ed.valores.length ? v(ed.valores[ed.valores.length - 1].valor) : ""}" placeholder="€"></label></div><p class="muted" style="margin:0">Los demás meses los apuntas luego en <b>Inputs → Inmuebles → Valor por mes</b>.</p></div>
      <label class="chk wide"><input type="checkbox" id="im_hip" ${hp || nuevo ? "checked" : ""}> Tiene hipoteca</label>
      <label>Capital pedido (€)<input type="text" inputmode="decimal" id="im_cap" value="${hp ? v(hp.capital) : ""}"></label><label>Plazo (años)<input type="text" inputmode="decimal" id="im_plazo" value="${hp ? v(hp.plazo) : ""}"></label>
      <label>Interés anual (%)<input type="text" inputmode="decimal" id="im_int" value="" placeholder="${hp ? "solo para recalcular" : "Ej.: 2,5"}"></label><label>Primera cuota<input type="date" id="im_ini" value=""></label>
      ${hp ? `<label class="chk wide"><input type="checkbox" id="im_recalc"> Recalcular el cuadro de cuotas con estos datos (necesita interés y fecha de la primera cuota)</label>` : ""}</div>
      <p class="muted">El cuadro de cuotas se calcula con cuota constante (sistema francés) y tipo fijo. Si tu hipoteca es variable, el cuadro será una aproximación.</p>
      <div class="btns"><button class="btn" data-act="inmSave">Guardar</button><button class="btn sec" data-act="inmCancel">Cancelar</button></div>`);
  }
  async function inmValSave() {
    const ym = S.imMes || today.slice(0, 7), hoy = today.slice(0, 7), l = window.SEED.inmuebles.map((x) => Object.assign({}, x, { valores: (x.valores || []).map((p) => Object.assign({}, p)) }));
    document.querySelectorAll("[data-ivm]").forEach((el) => {
      const x = l.find((q) => q.id === Number(el.dataset.ivm)), raw = el.value.trim(), orig = el.dataset.orig;
      if (!x || raw === "" || String(num(raw)) === String(orig)) return;
      const n = num(raw); if (n == null || n < 0) throw new Error("Valor no válido en " + x.nombre);
      if (!x.valores.length && x.valorMercado && ym < hoy) x.valores.push({ mes: hoy, valor: x.valorMercado }); // conserva el valor actual que ya tenía
      const e = x.valores.find((p) => p.mes === ym); if (e) e.valor = n; else x.valores.push({ mes: ym, valor: n });
      x.valores.sort((p, q) => (p.mes < q.mes ? -1 : 1)); x.valorMercado = x.valores[x.valores.length - 1].valor;
    });
    await Store().saveKV("inmuebles", l); window.SEED.inmuebles = l; await refreshAll();
  }
  async function inmSave() {
    const nm = val("#im_nombre").trim(); if (!nm) throw new Error("Escribe el nombre o la calle");
    const compra = val("#im_compra"); if (!/^\d{4}-\d{2}-\d{2}$/.test(compra)) throw new Error("Pon la fecha de compra");
    const precio = num(val("#im_precio")); if (precio == null || precio < 0) throw new Error("Precio de compra no válido");
    const vm = val("#im_vm"), vvRaw = val("#im_vv").trim(); let vv = null;
    if (vm || vvRaw) { if (!vm || !vvRaw) throw new Error("Completa el mes y el valor (o deja los dos vacíos)"); vv = num(vvRaw); if (vv == null || vv < 0) throw new Error("Valor no válido"); }
    const l = window.SEED.inmuebles.map((x) => Object.assign({}, x)), nuevo = INM.edit === "new", cur = nuevo ? null : l.find((x) => x.id === INM.edit);
    if (l.some((x) => x.nombre.toLowerCase() === nm.toLowerCase() && (!cur || x.id !== cur.id))) throw new Error("Ya hay un inmueble con ese nombre");
    let hip = cur ? cur.hipoteca || null : null;
    if (!$("#im_hip").checked) hip = null;
    else {
      const recalc = !hip || ($("#im_recalc") && $("#im_recalc").checked);
      if (recalc) {
        const cap = num(val("#im_cap")), pl = num(val("#im_plazo")), it = num(val("#im_int")), ini = val("#im_ini");
        if (cap == null || cap <= 0) throw new Error("Capital pedido no válido"); if (pl == null || pl <= 0) throw new Error("Plazo no válido"); if (it == null || it < 0) throw new Error("Interés anual no válido"); if (!/^\d{4}-\d{2}-\d{2}$/.test(ini)) throw new Error("Pon la fecha de la primera cuota");
        hip = { capital: cap, plazo: pl, cuotas: window.FinEngine.calcCuotas(cap, it, pl, ini) };
      }
    }
    const valores = (cur && cur.valores ? cur.valores.map((p) => Object.assign({}, p)) : []);
    if (vv != null) { const e = valores.find((p) => p.mes === vm); if (e) e.valor = vv; else valores.push({ mes: vm, valor: vv }); }
    valores.sort((p, q) => (p.mes < q.mes ? -1 : 1));
    const o = { nombre: nm, compra, precio, valorMercado: valores.length ? valores[valores.length - 1].valor : (cur && cur.valorMercado) || precio, hipoteca: hip, valores };
    if (cur) Object.assign(cur, o); else l.push(Object.assign({ id: Math.max(0, ...l.map((x) => x.id)) + 1 }, o));
    await Store().saveKV("inmuebles", l); window.SEED.inmuebles = l;
    if (hip && !window.SEED.listas.some((x) => ["intereses", "amort"].includes(window.FinEngine.rolDe(x)))) { // la hipoteca necesita estas dos para seguir intereses y amortización
      const ls = window.SEED.listas.concat([{ grupo: "Casa", cat: "Hipoteca - Intereses", presupuesto: null, period: "Mensual", extra: null, rol: "intereses" }, { grupo: "Casa", cat: "Hipoteca - Amortización", presupuesto: null, period: "Mensual", extra: null, rol: "amort" }]);
      await Store().saveKV("listas", ls); window.SEED.listas = ls;
    }
    INM.edit = null; await refreshAll();
  }
  async function inmDel(id) {
    const n = inmDatos(id); if (n) throw new Error("Tiene " + n + " movimientos de casa asignados. Reasígnalos a otro inmueble antes de borrarlo.");
    if (!confirm("¿Borrar este inmueble?")) return;
    const l = window.SEED.inmuebles.filter((x) => x.id !== id); await Store().saveKV("inmuebles", l); window.SEED.inmuebles = l; await refreshAll();
  }

  const GROQ_STEPS = `<ol class="guia"><li>Abre <b>console.groq.com</b> (botón de abajo) y pulsa <b>Sign up</b> o <b>Log in</b>. Puedes entrar con Google, GitHub o con tu correo.</li><li>Si usas el correo, confírmalo con el enlace que te llega y vuelve a la página.</li><li>Ya dentro, en el menú de la izquierda pulsa <b>API Keys</b>.</li><li>Pulsa <b>Create API Key</b>, ponle un nombre (por ejemplo «Finanzas») y pulsa <b>Submit</b>.</li><li>Aparece una clave que empieza por <b>gsk_</b>. <b>Cópiala ahora</b>: solo se muestra una vez (mantén el dedo sobre ella → Copiar).</li><li>Vuelve a esta app, pégala en el cuadro de abajo y pulsa <b>Guardar y probar</b>. Debe salir «Groq responde ✓».</li></ol><p class="muted">El plan gratuito no debería pedirte tarjeta. Si te la pide, salta este paso: la app funciona igual con el intérprete básico.</p>`;
  /* ================= IMPORTAR CSV ================= */
  const IMP = { r: null, ok: "" };
  const CSV_EJ = "Fecha;Cuenta;Tipo;Categoría;Concepto;Importe\n01/12/2026;Cuenta nómina;Ingreso;Nómina;Nómina diciembre;1850,00\n03/12/2026;Cuenta nómina;Gasto;Supermercado;Compra semanal;-62,40\n05/12/2026;Cuenta nómina;Traspaso;;Ahorro mensual;-200,00\n05/12/2026;Ahorro;Traspaso;;Ahorro mensual;200,00\n";
  const norm = (t) => String(t == null ? "" : t).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  function csvRows(t) {
    t = t.replace(/^\ufeff/, "");
    const first = t.split(/\r?\n/)[0] || "", sep = [";", "\t", ","].map((c) => [c, first.split(c).length]).sort((a, b) => b[1] - a[1])[0][0];
    const rows = []; let row = [], cur = "", q = false;
    for (let i = 0; i < t.length; i++) {
      const ch = t[i];
      if (q) { if (ch === '"') { if (t[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
      else if (ch === '"') q = true;
      else if (ch === sep) { row.push(cur); cur = ""; }
      else if (ch === "\n" || ch === "\r") { if (ch === "\r" && t[i + 1] === "\n") i++; row.push(cur); cur = ""; if (row.some((x) => x.trim() !== "")) rows.push(row); row = []; }
      else cur += ch;
    }
    row.push(cur); if (row.some((x) => x.trim() !== "")) rows.push(row);
    return rows;
  }
  const fmtYmd = (y, m, d) => (m < 1 || m > 12 || d < 1 || d > 31 ? null : `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`);
  function csvFecha(v) {
    v = String(v || "").trim(); let m;
    if ((m = v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) return fmtYmd(+m[1], +m[2], +m[3]);
    if ((m = v.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})/))) { let y = +m[3]; if (y < 100) y += 2000; return fmtYmd(y, +m[2], +m[1]); }
    return null;
  }
  function csvAnalizar(text) {
    const rows = csvRows(text); if (rows.length < 2) throw new Error("El archivo está vacío o solo tiene la cabecera");
    const H = rows[0].map(norm), ix = (...n) => H.findIndex((h) => n.includes(h));
    const iF = ix("fecha"), iC = ix("cuenta"), iT = ix("tipo"), iK = ix("categoria"), iN = ix("concepto"), iI = ix("importe"), iM = H.findIndex((h) => h.indexOf("mes") === 0), iV = ix("vinculado a", "vinculado"), iG = ix("grupo traspaso", "grupo"), iR = ix("revisar"), iID = ix("id");
    const falta = [["Fecha", iF], ["Cuenta", iC], ["Importe", iI]].filter((x) => x[1] < 0).map((x) => x[0]);
    if (falta.length) throw new Error("Faltan columnas en la primera fila: " + falta.join(", ") + ". Debe ser, por ejemplo: Fecha;Cuenta;Tipo;Categoría;Concepto;Importe");
    const S0 = window.SEED, existe = new Set(S0.datos.map((d) => [d.fecha, d.cuenta.toLowerCase(), Number(d.importe).toFixed(2), String(d.concepto || "").toLowerCase()].join("|")));
    const filas = [], err = [], nC = new Map(), nK = new Map(); let dup = 0, flip = 0;
    for (let r = 1; r < rows.length; r++) {
      const row = rows[r], g = (i) => (i >= 0 ? String(row[i] == null ? "" : row[i]).trim() : "");
      const fecha = csvFecha(g(iF)); if (!fecha) { err.push(`Línea ${r + 1}: fecha no válida «${g(iF)}»`); continue; }
      let cuenta = g(iC); if (!cuenta) { err.push(`Línea ${r + 1}: falta la cuenta`); continue; }
      let imp = num(g(iI).replace(/[€\s]/g, "")); if (imp == null) { err.push(`Línea ${r + 1}: importe no válido «${g(iI)}»`); continue; }
      let tipo = null; if (iT >= 0 && g(iT)) { tipo = TIPOS.find((t) => norm(t) === norm(g(iT))); if (!tipo) { err.push(`Línea ${r + 1}: tipo desconocido «${g(iT)}» (usa Gasto, Ingreso, Reembolso o Traspaso)`); continue; } }
      if (!tipo) tipo = imp < 0 ? "Gasto" : "Ingreso";
      if (tipo === "Gasto" && imp > 0) { imp = -imp; flip++; }
      const ec = S0.cuentas.find((c) => c.cuenta.toLowerCase() === cuenta.toLowerCase());
      if (ec) cuenta = ec.cuenta; else { const k = cuenta.toLowerCase(); if (!nC.has(k)) nC.set(k, cuenta); cuenta = nC.get(k); }
      let cat = tipo === "Traspaso" ? "" : g(iK);
      if (cat) { const el = S0.listas.find((l) => l.cat.toLowerCase() === cat.toLowerCase()); if (el) cat = el.cat; else { const k = cat.toLowerCase(), o = nK.get(k) || { cat, ing: 0, gas: 0 }; if (tipo === "Ingreso") o.ing++; else o.gas++; nK.set(k, o); cat = o.cat; } }
      const concepto = g(iN), key = [fecha, cuenta.toLowerCase(), imp.toFixed(2), concepto.toLowerCase()].join("|");
      if (existe.has(key)) { dup++; continue; }
      let mes = ""; const mm = g(iM); let m;
      if ((m = mm.match(/^(\d{1,2})[\/\-](\d{4})$/))) mes = m[2] + "-" + String(m[1]).padStart(2, "0"); else if ((m = mm.match(/^(\d{4})-(\d{2})/))) mes = m[1] + "-" + m[2];
      filas.push({ fecha, cuenta, tipo, cat, concepto, importe: Math.round(imp * 100) / 100, mesCobee: mes, gk: g(iG) || null, fid: g(iID) || null, vk: g(iV) || null, revisar: g(iR) ? "Sí" : "" });
    }
    // traspasos sin grupo: se emparejan por fecha e importe opuesto
    let ap = 0; const sin = filas.filter((f) => f.tipo === "Traspaso" && !f.gk);
    sin.forEach((f) => { if (f.gk) return; const o = sin.find((x) => x !== f && !x.gk && x.fecha === f.fecha && Math.abs(x.importe + f.importe) < 0.005 && x.cuenta !== f.cuenta); if (o) { ap++; f.gk = o.gk = "auto" + ap; } else f.revisar = "Sí"; });
    const nuevasK = Array.from(nK.values()).map((o) => ({ cat: o.cat, grupo: o.ing && !o.gas ? "Ingreso" : "Variable" }));
    return { filas, err, nuevasC: Array.from(nC.values()), nuevasK, dup, flip, sinPar: sin.filter((f) => !f.gk).length };
  }
  async function csvAplicar() {
    const r = IMP.r; if (!r || !r.filas.length) throw new Error("No hay nada que importar");
    const S0 = window.SEED; if (LOCAL && !onboardDone()) { try { localStorage.setItem("fin_wiz", "1"); } catch (e) { /* */ } }
    if (r.nuevasC.length) { const cs = S0.cuentas.concat(r.nuevasC.map((n) => ({ cuenta: n, grupo: n, suma: true, inicial: 0, tipo: "Banco", nota: "" }))); await Store().saveKV("cuentas", cs); S0.cuentas = cs; }
    if (r.nuevasK.length) { const ls = S0.listas.concat(r.nuevasK.map((k) => ({ grupo: k.grupo, cat: k.cat, presupuesto: null, period: "Mensual", extra: null }))); await Store().saveKV("listas", ls); S0.listas = ls; }
    const fil = r.filas.slice().sort((a, b) => a.fecha.localeCompare(b.fecha));
    let nid = Math.max(0, ...S0.datos.map((d) => d.id)) + 1, ng = Math.max(0, ...S0.datos.map((d) => d.grupo || 0)); const gm = {}, idm = {};
    fil.forEach((f) => { f.id = nid++; if (f.fid) idm[f.fid] = f.id; });
    const nuevos = fil.map((f) => { let grupo = null; if (f.gk) { if (!gm[f.gk]) gm[f.gk] = ++ng; grupo = gm[f.gk]; }
      return { id: f.id, fecha: f.fecha, mesCobee: esTarj(f.cuenta) ? f.mesCobee : "", cuenta: f.cuenta, tipo: f.tipo, cat: f.cat, concepto: f.concepto, importe: f.importe, vinc: f.vk && idm[f.vk] ? idm[f.vk] : null, grupo, revisar: f.revisar, filaOrig: null, catAnt: "" }; });
    await Store().insertDatos(nuevos); nuevos.forEach((x) => S0.datos.push(x));
    IMP.ok = `Importados ${nuevos.length} movimientos${r.nuevasC.length ? ", " + r.nuevasC.length + " cuentas nuevas" : ""}${r.nuevasK.length ? " y " + r.nuevasK.length + " categorías nuevas" : ""}.`;
    IMP.r = null; await refreshAll();
  }
  function vImportCsv() {
    const r = IMP.r;
    let h = `<p>Si ya llevas tus cuentas en un Excel o las has descargado del banco, sube un archivo <b>CSV</b> y la app crea sola las <b>cuentas</b> y <b>categorías</b> que falten y carga los movimientos. Después podrás ajustar saldos iniciales, tipos de cuenta y grupos de categorías.</p>
      <p class="wzg">Formato del archivo</p><p class="muted" style="margin:0 0 6px">Una fila por movimiento y una <b>primera fila con los nombres de columna</b>:</p>
      <pre class="csvex">${esc(CSV_EJ.trim())}</pre>
      <ul class="csvl"><li><b>Obligatorias</b>: Fecha, Cuenta, Importe. <b>Recomendadas</b>: Tipo (Gasto, Ingreso, Reembolso, Traspaso), Categoría, Concepto.</li><li>Opcionales: <i>Mes tarjeta</i> (MM/AAAA), <i>Grupo traspaso</i>, <i>Revisar</i>.</li><li>Fecha: 25/12/2026 o 2026-12-25. Importe con coma o punto; <b>negativo = sale dinero</b>.</li><li>Los traspasos son <b>dos filas</b> (una por cuenta, importes opuestos y misma fecha).</li><li>Separador: punto y coma, coma o tabulador. Desde Excel: <i>Guardar como → CSV</i>.</li><li>Las cuentas se crean como «cuenta» con saldo inicial 0 y las categorías como gastos variables o ingresos: lo cambias después en <b>Inputs</b>.</li></ul>
      <div class="btns"><label class="btn filebtn">Elegir archivo CSV<input type="file" id="csv_file" accept=".csv,.txt,text/csv,text/plain" hidden></label><button class="btn sec" data-act="csvPlantilla">Descargar plantilla</button></div>`;
    if (IMP.ok) h += `<div class="info" style="margin-top:10px">✓ ${esc(IMP.ok)}</div>`;
    if (r) {
      const tot = r.filas.reduce((a, f) => a + f.importe, 0);
      h += `<div class="warn2 prev"><b>Vista previa</b><ul><li><b>${r.filas.length}</b> movimientos listos (suma ${eur(tot)})</li>${r.nuevasC.length ? `<li>Cuentas nuevas: ${esc(r.nuevasC.join(", "))}</li>` : ""}${r.nuevasK.length ? `<li>Categorías nuevas (${r.nuevasK.length}): ${esc(r.nuevasK.slice(0, 12).map((k) => k.cat).join(", "))}${r.nuevasK.length > 12 ? "…" : ""}</li>` : ""}${r.dup ? `<li>${r.dup} repetidos de lo que ya tienes (se omiten)</li>` : ""}${r.flip ? `<li>${r.flip} gastos venían en positivo: se han pasado a negativo</li>` : ""}${r.sinPar ? `<li>${r.sinPar} traspasos sin pareja (marcados para revisar)</li>` : ""}${r.err.length ? `<li>${r.err.length} filas con error, se omiten: ${esc(r.err.slice(0, 3).join(" · "))}${r.err.length > 3 ? "…" : ""}</li>` : ""}</ul></div>
        <div class="btns">${r.filas.length ? `<button class="btn" data-act="csvGo">Importar ${r.filas.length} movimientos</button>` : ""}<button class="btn sec" data-act="csvNo">Cancelar</button></div>`;
    }
    return h;
  }

  /* ================= BASE DE DATOS PROPIA (Supabase) ================= */
  const SQL_SUPA = `create table if not exists public.datos (
  id bigint primary key,
  fecha date not null,
  mes_cobee text not null default '',
  cuenta text not null,
  tipo text not null,
  categoria text not null default '',
  concepto text not null default '',
  importe numeric(14,2) not null,
  vinculado bigint,
  grupo bigint,
  revisar text not null default '',
  fila_original bigint,
  cat_anterior text not null default '',
  inmueble integer
);
create table if not exists public.kv (
  key text primary key,
  value jsonb,
  updated_at timestamptz not null default now()
);
alter table public.datos enable row level security;
alter table public.kv enable row level security;
drop policy if exists "datos solo autenticados" on public.datos;
drop policy if exists "kv solo autenticados" on public.kv;
create policy "datos solo autenticados" on public.datos for all to authenticated using (true) with check (true);
create policy "kv solo autenticados" on public.kv for all to authenticated using (true) with check (true);
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.datos, public.kv to authenticated;`;
  const PAUSA = `<details class="pausa"><summary class="btn sec">Se me ha pausado la base de datos: ¿cómo la restauro?</summary><p>En el plan gratuito, Supabase pausa el proyecto si pasa una semana sin usarlo. <b>No se pierden los datos</b>: la app solo dará error de conexión hasta que lo reactives.</p><ol class="guia"><li>Entra en <b>supabase.com</b> → <b>Sign in</b> con la misma cuenta con la que lo creaste.</li><li>En el panel (<b>Dashboard</b>) abre tu proyecto (por ejemplo «Finanzas»). Pondrá <b>Paused</b>.</li><li>Pulsa <b>Restore project</b> (o <i>Resume</i>) y espera un par de minutos.</li><li>Vuelve a la app y recárgala. Si te pide entrar, usa tu correo y contraseña de siempre.</li></ol><p class="muted">Si pasa mucho tiempo pausado (por lo que sé, unos 90 días), Supabase deja de poder restaurarlo desde el botón; en ese caso te deja descargar los datos. Por eso conviene hacer la copia JSON mensual en Inputs → Otros: con ella puedes crear un proyecto nuevo, repetir los pasos de arriba y subir tus datos. Para que no se pause, basta con abrir la app al menos una vez por semana.</p></details>`;
  function vNube() {
    const prop = !!lsGet("fin_cloud");
    if (!LOCAL) return !prop ? card("Si la base de datos se pausa", PAUSA) : card("Mi base de datos propia", `<p>Tus datos se guardan en <b>tu base de datos de Supabase</b>, no en este móvil. Puedes abrir la app desde otro dispositivo entrando con tu correo y contraseña.</p><div class="btns"><button class="btn danger" data-act="nubeOff">Desconectar y volver a datos solo en este móvil</button></div><p class="muted">Al desconectar verás los datos que había en este móvil antes de conectar (pueden estar desactualizados). Los de Supabase no se borran.</p>` + PAUSA);
    return card("Guardar mis datos en una base de datos propia (opcional)", `<p>Por defecto tus datos están <b>solo en este móvil</b>. Si prefieres guardarlos en una base de datos tuya, gratuita y que puedes abrir desde varios dispositivos, sigue estos pasos (unos 10 minutos). Nadie más tiene acceso: es tu propia cuenta de Supabase.</p>
      <ol class="guia"><li>Entra en <b>supabase.com</b> → <b>Start your project</b> y crea una cuenta (con Google, GitHub o correo). Es gratis y no pide tarjeta.</li>
      <li>Pulsa <b>New project</b>. Nombre: «Finanzas». Pon una <b>contraseña de base de datos</b> (guárdala, aunque esta app no la usa) y elige una región de Europa (por ejemplo <b>West EU – Ireland</b>). Plan <b>Free</b>. Espera un par de minutos a que termine de crearse.</li>
      <li>En el menú de la izquierda entra en <b>SQL Editor</b> → <b>New query</b>. Pega el código de abajo (botón «Copiar SQL») y pulsa <b>Run</b>. Debe decir <i>Success</i>.</li>
      <li>Ve a <b>Authentication → Users → Add user → Create new user</b>. Escribe tu <b>correo</b> y una <b>contraseña</b> y marca <b>Auto Confirm User</b>. Pulsa <b>Create user</b>.</li>
      <li><b>Recomendado:</b> en <b>Authentication → Sign In / Providers</b> desactiva <b>Allow new users to sign up</b>, para que nadie más pueda crearse usuario.</li>
      <li>Abre <b>Project Settings</b> (engranaje) → <b>API Keys</b> y copia la <b>Publishable key</b> (empieza por <i>sb_publishable_</i>). La <b>Project URL</b> (https://….supabase.co) está en esa misma zona o en el botón <b>Connect</b> de arriba.</li>
      <li>Pégalas aquí abajo junto a tu correo y contraseña y pulsa <b>Conectar y subir mis datos</b>.</li></ol>
      <div class="btns"><button class="btn sec" data-act="nubeSql">Copiar SQL</button></div><pre class="csvex">${esc(SQL_SUPA)}</pre>
      <div class="warn">⚠ <b>No pegues nunca</b> la clave «secret» ni «service_role»: dan acceso total a la base. Aquí solo se usa la <b>Publishable</b> (o «anon»), que es pública por diseño. La app no te la pedirá y la rechazará.</div>
      <div class="fgrid"><label class="wide">Project URL<input type="text" id="nb_url" placeholder="https://abcdefgh.supabase.co" autocapitalize="off" autocorrect="off"></label><label class="wide">Publishable key<input type="text" id="nb_key" placeholder="sb_publishable_…" autocapitalize="off" autocorrect="off"></label><label>Correo del usuario<input type="email" id="nb_mail" autocapitalize="off"></label><label>Contraseña<input type="password" id="nb_pass" autocomplete="off"></label></div>
      <div class="btns"><button class="btn" data-act="nubeGo">Conectar y subir mis datos</button></div>
      <p class="muted">Se copian todos tus datos a tu Supabase (la base debe estar vacía). Tu contraseña no se guarda en la app; solo se guarda la sesión en este dispositivo. <b>Ojo:</b> el plan gratuito pausa el proyecto si pasa una semana sin usarlo (se reactiva desde su panel) y no hace copias automáticas: sigue haciendo tu copia mensual en Inputs → Otros.</p>` + PAUSA);
  }
  function jwtRole(k) { try { const p = k.split("."); return p.length === 3 ? JSON.parse(atob(p[1].replace(/-/g, "+").replace(/_/g, "/"))).role : null; } catch (e) { return null; } }
  async function nubeConectar() {
    const url = val("#nb_url").trim().replace(/\/+$/, ""), key = val("#nb_key").trim(), mail = val("#nb_mail").trim(), pass = val("#nb_pass");
    if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(url)) throw new Error("La URL debe ser como https://abcdefgh.supabase.co");
    if (/^sb_secret_/.test(key) || jwtRole(key) === "service_role") throw new Error("Esa es una clave secreta. No la pegues aquí: usa la «Publishable key».");
    if (!/^sb_publishable_/.test(key) && jwtRole(key) !== "anon") throw new Error("La clave debe ser la «Publishable key» (sb_publishable_…)");
    if (!mail || !pass) throw new Error("Escribe el correo y la contraseña del usuario que creaste en Supabase");
    toast("Conectando…"); const c = window.FinCloud({ url, key }); await c.signIn(mail, pass);
    let ya; try { ya = await c.loadAll(); } catch (e) { throw new Error(/42501|403|permission denied/i.test(String(e.message)) ? "Faltan permisos en las tablas. Vuelve a ejecutar el SQL del paso 3 (ya incluye los permisos), con Run, y reintenta." : "No se pudo leer la base. ¿Ejecutaste el SQL del paso 3? (" + String(e.message).slice(0, 120) + ")"); }
    if (ya) throw new Error("Esa base de datos ya tiene datos. Usa un proyecto nuevo y vacío.");
    toast("Subiendo tus datos…"); await c.importSeed(window.SEED);
    try { localStorage.setItem("fin_cloud", JSON.stringify({ url, key })); } catch (e) { throw new Error("Este navegador no permite guardar la conexión"); }
    location.reload();
  }

  /* ================= ASISTENTE DE PRIMER ARRANQUE (solo versión local) ================= */
  const WZ = { step: Number(lsGet("fin_wiz_step") || 0), sel: {} };
  const WZ_N = 6; // pasos 1..5 + final
  const WZ_CATS = [["Ingreso", ["Nómina", "Otros ingresos", "Intereses", "Dividendos"]], ["Fijo", ["Alquiler", "Luz", "Agua", "Gas", "Internet y móvil", "Telefonía", "Seguros", "Seguro de coche", "Seguro de vida", "Seguro médico", "Suscripciones", "Impuesto de circulación", "Colegio", "Préstamo", "Otros gastos fijos"]], ["Variable", ["Supermercado", "Restaurantes", "Transporte", "Gasolina", "Ocio", "Ropa", "Salud", "Viajes", "Regalos", "Formación", "Otros gastos variables"]]];
  const WZ_CASA = ["Comunidad", "IBI y basuras", "Seguro de la casa", "Alarma", "Luz de la casa", "Agua de la casa", "Mantenimiento", "Reformas", "Otros gastos de casa"];
  const WZ_ROL = { "Alquiler del inmueble": "alquiler" };
  const WZ_GL = { Ingreso: "Ingresos", Fijo: "Gastos fijos (se repiten)", Variable: "Gastos variables", Casa: "Gastos casa (de tus inmuebles)" };
  function wzCats() {
    const l = WZ_CATS.map(([g, c]) => [g, c.slice()]);
    if (eng.tieneInmuebles()) { l[0][1].push("Alquiler del inmueble"); l.push(["Casa", WZ_CASA]); }
    return l;
  }
  const tipoOpts = (sel) => [["Banco", "Cuenta o efectivo"], ["Inversión", "Cuenta de inversión (plataforma)"], ["Tarjeta sin saldo", "Tarjeta sin saldo"], ["Sin cuenta", "Sin cuenta"]].map(([v, l]) => `<option value="${v}" ${v === sel ? "selected" : ""}>${l}</option>`).join("");
  function onboardDone() {
    if (!LOCAL) return true;
    const S0 = window.SEED;
    if (S0.onboarding && S0.onboarding.done) return true;
    if (lsGet("fin_wiz") !== "1" && (S0.datos.length || S0.cuentas.length)) return true;
    return false;
  }
  const wzSet = (n) => { WZ.step = n; try { localStorage.setItem("fin_wiz_step", String(n)); localStorage.setItem("fin_wiz", "1"); } catch (e) { /* */ } };
  const nCats = () => window.SEED.listas.filter((l) => l.cat !== "Sin categorizar").length;
  function wzNav(n, opt) {
    opt = opt || {};
    return `<div class="btns wznav">${n > 0 ? '<button class="btn sec" data-act="wzBack">‹ Atrás</button>' : ""}${opt.skip ? '<button class="btn sec" data-act="wzSkip">' + opt.skip + "</button>" : ""}<button class="btn" data-act="wzNext">${opt.next || "Siguiente ›"}</button></div>`;
  }
  function vWizard() {
    const n = WZ.step, S0 = window.SEED, nombre = (S0.perfil && S0.perfil.nombre) || "";
    let h = n > 0 && n < WZ_N ? `<div class="wzh"><div class="wzbar"><i style="width:${Math.round((n - 1) / 5 * 100)}%"></i></div><small class="muted">Paso ${n} de 5</small></div>` : "";
    if (n === 0) {
      h += card("¡Te damos la bienvenida!", `<p>Vamos a dejar tu app lista en unos <b>5 pasos</b> (unos 5 minutos). Después ya verás todo funcionando.</p><ol class="guia"><li>Tus cuentas y su saldo (también las plataformas donde inviertes)</li><li>Tus inversiones (si tienes)</li><li>Tus inmuebles (si tienes)</li><li>Tus categorías de ingresos y gastos</li><li>La IA gratuita para dictar movimientos (opcional)</li></ol><div class="info">Toda esta configuración es <b>inicial</b>. Podrás cambiar cualquier cosa más adelante, cuando quieras, en la pestaña <b>Inputs</b>: cuentas, categorías, presupuestos, inversiones, inmuebles…</div><p class="muted">Tus datos se guardan solo en este móvil. Nadie más los ve.</p><label class="wide">¿Cómo te llamas? (opcional)<input type="text" id="wz_nombre" value="${esc(nombre)}" placeholder="Tu nombre"></label>`);
      h += card("¿Ya tienes un histórico? Impórtalo (opcional)", `<p>Si tienes tus movimientos en un CSV, súbelo ahora y las cuentas y categorías aparecerán ya creadas en los siguientes pasos. Si no, sigue con <b>Empezar</b>.</p>` + vImportCsv() + `<p class="wzg">¿Tienes una copia de seguridad completa (JSON)?</p><p class="muted" style="margin:0 0 6px">Restaura de golpe cuentas, categorías, inversiones, inmuebles y movimientos. Se salta el resto del asistente.</p><div class="btns"><label class="btn sec filebtn">Elegir copia JSON<input type="file" id="imp_file" accept=".json,application/json" hidden></label></div>`);
      h += wzNav(0, { next: "Empezar ›" });
    } else if (n === 1) {
      const cs = S0.cuentas;
      h += card("1. Tus cuentas", `<p>Añade <b>cada cuenta</b> que quieras controlar: tu cuenta del banco, la de ahorro, el efectivo… En <b>saldo inicial</b> pon lo que tienes <b>hoy</b> en ella.</p><p><b>Si inviertes</b>, crea aquí también <b>cada plataforma</b> donde tienes inversiones (tu broker, el banco donde tienes los fondos, la cripto…) como <b>Cuenta de inversión (plataforma)</b>. En el <b>siguiente paso</b> añadirás las inversiones concretas que tienes dentro de cada una, pero la cuenta hay que crearla antes, aquí.</p><p class="muted"><b>Tarjeta sin saldo</b>: tarjeta de empresa (comida o transporte) que se recarga sola.</p>` +
        (cs.length ? `<div class="tw"><table><thead><tr><th>Cuenta</th><th>Tipo</th><th class="r">Saldo inicial</th></tr></thead><tbody>${cs.map((c, i) => `<tr><td>${esc(c.cuenta)}</td><td><select data-ci="${i}" data-cf="tipo">${tipoOpts(c.tipo)}</select></td><td class="r"><input class="in" type="text" inputmode="decimal" data-ci="${i}" data-cf="inicial" value="${c.tipo === "Inversión" ? "0" : String(c.inicial || 0).replace(".", ",")}" ${c.tipo === "Inversión" ? "disabled" : ""}></td></tr>`).join("")}</tbody></table></div><p class="muted">Puedes cambiar el tipo y el saldo inicial de cada cuenta aquí mismo. En las cuentas de inversión el dinero se anota en cada inversión (paso 2).</p>` : '<p class="muted"><i>Todavía no has añadido ninguna cuenta.</i></p>') +
        `<p class="wzg">Nueva cuenta</p><div class="fgrid"><label>Nombre<input type="text" id="nc_nombre" placeholder="Ej.: Cuenta nómina"></label><label>Tipo<select id="nc_tipo">${tipoOpts("Banco").replace(/<option value="Sin cuenta".*?<\/option>/, "")}</select></label><label>Saldo inicial (€)<input type="text" inputmode="text" id="nc_ini" placeholder="0,00"></label></div><div class="btns"><button class="btn sec" data-act="addCuenta">+ Añadir esta cuenta</button></div>`) + wzNav(1);
    } else if (n === 2) {
      const plat = S0.cuentas.filter((c) => c.tipo === "Inversión");
      h += card("2. Tus inversiones", `<p>Aquí añades <b>cada inversión</b> (un fondo, una acción, un ETF, cripto…) dentro de la plataforma donde la tienes. Solo necesitas su <b>fecha de inicio</b>; lo <b>aportado al inicio</b> y el <b>valor</b> a los cierres de mes que quieras (por ejemplo octubre, noviembre…) son <b>opcionales</b>: si no los sabes ahora, los rellenas luego en <b>Inputs → Inversiones</b>. Si no inviertes, pulsa <b>Saltar</b>.</p>` +
        (plat.length ? "" : `<div class="warn">⚠ Todavía no has creado ninguna <b>cuenta de inversión</b> (plataforma). Pulsa <b>‹ Atrás</b>, añádela en el paso 1 como «Cuenta de inversión» y vuelve aquí.</div>`) +
        (S0.invMeta.length ? tbl(["Inversión", "Plataforma"], S0.invMeta.map((m) => tr([esc(m.nombre), esc(m.cuenta)]))) : "") + invForm()) + wzNav(2, { skip: "Saltar: no tengo" });
    } else if (n === 3) {
      h += card("3. Tus inmuebles", `<p>¿Tienes viviendas o locales? Si <b>no</b>, pulsa <b>Saltar</b>. Si sí, añade cada uno con su <b>precio de compra</b> y su <b>valor a un cierre de mes</b> (opcional; luego lo vas actualizando en Inputs → Inmuebles → Valor por mes). Si tiene <b>hipoteca</b>, marca la casilla y rellena capital, plazo, interés y primera cuota. En el paso siguiente podrás crear sus categorías de «Gastos casa».</p>`) + vInm() + wzNav(3, { skip: "Saltar: no tengo" });
    } else if (n === 4) {
      const ex = new Set(S0.listas.map((l) => l.cat.toLowerCase())), tiene = eng.tieneInmuebles();
      const ya = ["Ingreso", "Fijo", "Variable", "Casa"].map((g) => [g, S0.listas.filter((l) => l.grupo === g).map((l) => l.cat)]).filter((x) => x[1].length);
      h += card("4. Tus categorías", `<p>Las <b>categorías</b> sirven para ver en qué gastas y de dónde ingresas. Toca las que te interesen y pulsa <b>Añadir las elegidas</b>. Luego puedes crear las tuyas.${tiene ? " Como has añadido inmuebles, verás también el grupo <b>Gastos casa</b> con algunos ejemplos." : ""}</p>` +
        (ya.length ? `<div class="info"><b>Ya tienes:</b> ${ya.map(([g, l]) => `${WZ_GL[g].replace(/ \(.*\)/, "")}: ${esc(l.slice(0, 10).join(", "))}${l.length > 10 ? "…" : ""}`).join(" · ")}</div>` : "") +
        wzCats().map(([g, l]) => `<p class="wzg">${WZ_GL[g]}</p><div class="chips2">${l.map((c) => ex.has(c.toLowerCase()) ? `<button class="chipb on" disabled>✓ ${c}</button>` : `<button class="chipb ${WZ.sel[c] ? "on" : ""}" data-act="wzChip" data-g="${g}" data-n="${esc(c)}">${c}</button>`).join("")}</div>`).join("") +
        `<div class="btns"><button class="btn sec" data-act="wzAddChips">Añadir las elegidas</button></div><p class="wzg">Una categoría propia</p><div class="fgrid"><label>Grupo<select id="nk_grupo">${grupoOpts("Variable")}</select></label><label>Nombre<input type="text" id="nk_nombre" placeholder="Ej.: Gimnasio"></label></div><div class="btns"><button class="btn sec" data-act="addCat">+ Añadir categoría</button></div>` +
        (nCats() ? `<p class="muted">Ya tienes ${nCats()} categorías. Los presupuestos (cuánto quieres gastar) son opcionales: los pones cuando quieras en Inputs → Presupuestos.</p>` : "")) + wzNav(4);
    } else if (n === 5) {
      const hk = window.FinLLM && window.FinLLM.getKey();
      h += card("5. IA gratuita (opcional)", `<p>Con una IA gratuita puedes <b>dictar o escribir un movimiento</b> («ayer 12 euros en el cine») y la app lo clasifica. Es opcional: sin ella funciona un intérprete básico. Necesitas una clave gratuita de <b>Groq</b>:</p>` + GROQ_STEPS +
        `<div class="btns"><a class="btn sec" href="https://console.groq.com" target="_blank" rel="noopener">Abrir console.groq.com</a></div><label class="wide">Tu clave de Groq<input type="password" id="ia_key" autocomplete="off" placeholder="${hk ? "Guardada (••••" + esc(hk.slice(-4)) + ")" : "gsk_…"}"></label><div class="btns"><button class="btn" data-act="wzIa">Guardar y probar</button></div><p class="muted"><b>Privacidad:</b> la clave se guarda solo en este móvil. A Groq se envía la frase que dictas y algunos ejemplos de tus movimientos anteriores (sin importes).</p>`) + wzNav(5, { skip: "Saltar", next: "Terminar ›" });
    } else {
      h += card("¡Todo listo" + (nombre ? ", " + esc(nombre) : "") + "!", `<p>Has configurado: <b>${S0.cuentas.length}</b> cuentas, <b>${S0.invMeta.length}</b> inversiones, <b>${(S0.inmuebles || []).length}</b> inmuebles y <b>${nCats()}</b> categorías${S0.datos.length ? ", con <b>" + S0.datos.length + "</b> movimientos importados" : ""}.</p><ol class="guia"><li>Para anotar un gasto o ingreso, ve a <b>Añadir</b>: escribe o dicta y revisa la ficha.</li><li>En <b>Saldo</b> verás tu dinero, y en <b>Gastos</b> cómo vas frente a tu presupuesto.</li><li>Todo lo que has hecho aquí es <b>inicial</b> y se puede cambiar cuando quieras en <b>Inputs</b> (cuentas, categorías, inversiones, inmuebles…). Allí también tienes la <b>Guía</b> completa y, en <b>Otros</b>, importar un CSV más adelante o guardar tus datos en una base propia.</li><li><b>Haz una copia de seguridad cada mes</b> (Inputs → Otros): tus datos solo están en este móvil.</li></ol>` + wzNav(6, { next: "Empezar a usar la app" }));
    }
    return h;
  }
  async function wzNext() {
    const n = WZ.step, S0 = window.SEED;
    if (n === 0) { const nm = val("#wz_nombre").trim(); await Store().saveKV("perfil", { nombre: nm }); S0.perfil = { nombre: nm }; }
    if (n === 1) { if (document.querySelector("[data-ci]")) { const cs = leerCuentas(); await Store().saveKV("cuentas", cs); S0.cuentas = cs; } if (!S0.cuentas.length) throw new Error("Añade al menos una cuenta para continuar"); }
    if (n === 4 && !nCats()) throw new Error("Añade al menos una categoría para continuar");
    if (n === 6) { const o = { done: true, fecha: today }; await Store().saveKV("onboarding", o); S0.onboarding = o; S.tab = "saldo"; try { localStorage.removeItem("fin_wiz_step"); } catch (e) { /* */ } render(); window.scrollTo(0, 0); return; }
    wzSet(n + 1); calc(); render(); window.scrollTo(0, 0);
  }
  async function wzAddChips() {
    const ls = window.SEED.listas.slice(), ex = new Set(ls.map((l) => l.cat.toLowerCase())); let k = 0;
    wzCats().forEach(([g, l]) => l.forEach((c) => { if (WZ.sel[c] && !ex.has(c.toLowerCase())) { ls.push(Object.assign({ grupo: g, cat: c, presupuesto: null, period: "Mensual", extra: null }, WZ_ROL[c] ? { rol: WZ_ROL[c] } : {})); k++; } }));
    if (!k) throw new Error("Toca primero las categorías que quieras");
    await Store().saveKV("listas", ls); window.SEED.listas = ls; WZ.sel = {}; await refreshAll();
  }
  async function wzIa() {
    const k = val("#ia_key"); if (k) window.FinLLM.setKey(k); if (!window.FinLLM.getKey()) throw new Error("Pega primero la clave");
    toast("Probando…"); const m = await window.FinLLM.probar(); window.FinLLM.setIaOn(true); toast("Groq responde ✓ (modelo " + m + ")"); render();
  }

  function vInputs() {
    const sub = S.sub.inputs || "mov";
    return seg("sub.inputs", [["mov", "Movimientos"], ["cuentas", "Cuentas"], ["pres", "Presupuestos"], ["inv", "Inversiones"], ["inm", "Inmuebles"], ["pend", "Pendientes"], ["otros", "Otros"], ["guia", "Guía"]], sub) +
      (sub === "mov" ? vMovimientos() : sub === "cuentas" ? vCuentas() : sub === "pres" ? vPres() : sub === "inv" ? vInvInputs() : sub === "inm" ? vInm() : sub === "pend" ? vPend() : sub === "guia" ? vGuia() : vOtros());
  }

  /* ================= AÑADIR ================= */
  const A = { texto: "", res: null };
  const tipoCuenta = (nm) => (window.SEED.cuentas.find((c) => c.cuenta === nm) || {}).tipo;
  const derivaAport = (filas) => filas.filter((f) => f.tipo === "Traspaso" && tipoCuenta(f.cuenta) === "Inversión" && f.inv && f.inv !== "-").map((f) => ({ inv: f.inv, mes: f.fecha.slice(0, 7), importe: f.importe }));
  function fichaRow(f, i) {
    const tras = f.tipo === "Traspaso";
    return `<div class="ficha ${f._dup ? "dup" : ""} ${f.revisar === "Sí" ? "rev" : ""}"><div class="fh"><b>${i + 1}. ${esc(f.tipo)} · ${esc(f.cuenta)}</b><button class="x" data-act="aDel" data-i="${i}">✕</button></div>
      <div class="fgrid"><label>Fecha<input type="date" data-i="${i}" data-f="fecha" value="${f.fecha}"></label><label>Importe<span class="amt"><input type="text" inputmode="text" data-i="${i}" data-f="importe" value="${String(f.importe).replace(".", ",")}"><button type="button" class="pm" data-act="aSign" data-i="${i}">±</button></span></label>
      <label>Cuenta<select data-i="${i}" data-f="cuenta">${opts(cuentaList(), f.cuenta)}</select></label><label>Tipo<select data-i="${i}" data-f="tipo">${opts(TIPOS, f.tipo)}</select></label>
      ${tras ? "" : `<label class="wide">Categoría<select data-i="${i}" data-f="cat"><option value=""></option>${opts(catList(), f.cat)}</select></label>`}
      <label class="wide">Concepto<input type="text" data-i="${i}" data-f="concepto" value="${esc(f.concepto)}"></label>
      ${tras && tipoCuenta(f.cuenta) === "Inversión" ? `<label class="wide">Inversión (aportación)<select data-i="${i}" data-f="inv"><option value="">— elige —</option><option value="-" ${f.inv === "-" ? "selected" : ""}>No es aportación</option>${window.SEED.invMeta.filter((m) => m.cuenta === f.cuenta).map((m) => `<option ${f.inv === m.nombre ? "selected" : ""}>${esc(m.nombre)}</option>`).join("")}</select></label>` : ""}
      ${esTarj(f.cuenta) ? `<label>Mes ${esc(tarjNombre())}<input type="month" data-i="${i}" data-f="mesCobee" value="${f.mesCobee || ""}"></label>` : ""}
      ${needsInm(f.cat) ? `<label class="wide">Inmueble${f.inmueble ? "" : " (elige)"}<select data-i="${i}" data-f="inmueble"><option value=""${f.inmueble ? "" : " selected"}>— elige —</option>${eng.inmuebles.map((x) => `<option value="${x.id}" ${Number(f.inmueble) === x.id ? "selected" : ""}>${esc(x.nombre)}</option>`).join("")}</select></label>` : ""}
      ${f.tipo === "Reembolso" ? (f.vincLocal != null ? `<label>Vinculado a<input type="text" value="fila ${f.vincLocal + 1} de esta lista" disabled></label>` : `<label>Vinculado a (ID)<input type="text" inputmode="numeric" data-i="${i}" data-f="vinc" value="${f.vinc ?? ""}"></label>`) : ""}
      <label>Revisar<select data-i="${i}" data-f="revisar"><option value=""></option><option ${f.revisar === "Sí" ? "selected" : ""}>Sí</option></select></label></div>
      ${f.grupoKey ? `<p class="muted">Traspaso: las dos filas comparten el mismo grupo (se asigna al guardar).</p>` : ""}${f._nota ? `<p class="muted">⚑ ${esc(f._nota)}</p>` : ""}</div>`;
  }
  function ejemplosAnadir() {
    const cs = window.SEED.cuentas.filter((c) => c.tipo === "Banco" && c.cuenta !== "(ajuste)"), c1 = (cs[0] || {}).cuenta || "mi cuenta";
    const cat = (window.SEED.listas.find((l) => l.grupo === "Variable") || {}).cat || "ocio";
    const inv = window.SEED.cuentas.find((c) => c.tipo === "Inversión");
    const trasp = inv ? `Fecha hoy, tipo traspaso, origen ${c1}, destino ${inv.cuenta}, importe 100, concepto aportación mensual` : `Fecha hoy, tipo traspaso, origen ${c1}, destino ${(cs[1] || {}).cuenta || "otra cuenta"}, importe 100, concepto ahorro mensual`;
    return { c1, cat, trasp, ej: `Fecha ayer, cuenta ${c1}, tipo gasto, categoría ${cat.toLowerCase()}, concepto Entradas cine, importe 12,50`, cuentas: cs.slice(0, 3).map((c) => c.cuenta).join(", ") + (tarjetas().length ? ", " + tarjetas()[0] : "") };
  }
  function vAnadir() {
    const E = ejemplosAnadir();
    let h = card("Qué decir, en este orden", `<ol class="guia">
      <li><b>Fecha</b> — hoy, ayer, «16 de diciembre de 2026» (si no dices nada, hoy)</li><li><b>Cuenta</b> — ${esc(E.cuentas || "la de tu lista")}…</li><li><b>Tipo</b> — gasto, ingreso, reembolso o traspaso</li><li><b>Categoría</b> — la de tu lista (${esc(E.cat)}…)</li><li><b>Concepto</b> — 2 a 4 palabras: «Entradas cine», «Gasolina»</li><li><b>Importe</b> — «45,30»; para restar di «menos 9,30»</li>${tarjetas().length ? `<li><b>Mes ${esc(tarjNombre())}</b> — solo con esa tarjeta: «mes ${esc(tarjNombre())} diciembre» (si no, el de la fecha)</li>` : ""}${eng.inmuebles.length > 1 ? `<li><b>Inmueble</b> — en gastos de casa: «inmueble ${esc(eng.inmuebles[0].nombre)}»</li>` : ""}</ol>
      <p class="muted">Ejemplo: <i>«${esc(E.ej)}»</i>.</p>
      <p class="muted">Traspaso o aportación: <i>«${esc(E.trasp)}»</i>.</p>
      <p class="muted">Di la palabra clave antes de cada dato; no hace falta decirlos todos. También entiendo frases libres y varios movimientos seguidos. El cuadro para dictar está fijo abajo, para que puedas leer esto mientras dictas.</p>`);
    const r = A.res; let nf = 0, nv = 0;
    if (r) {
      h += '<div id="resultados"></div>';
      if (r.avisos.length) h += `<section class="card warn2"><h3>Avisos</h3><ul>${r.avisos.map((a) => `<li>${esc(a)}</li>`).join("")}</ul></section>`;
      const apD = derivaAport(r.filas); nf = r.filas.length; nv = apD.length + r.invValor.length;
      if (apD.length || r.invValor.length) h += `<section class="card"><h3>Inversiones</h3><ul>${apD.map((a) => `<li>Aportación ${esc(a.inv)} ${lblYm(a.mes)}: <b>${eur(a.importe)}</b></li>`).join("")}${r.invValor.map((a) => `<li>Valor ${esc(a.inv)} ${lblYm(a.mes)}: <b>${eur(a.valor)}</b></li>`).join("")}</ul><p class="muted">Se guardan en «Inv datos» además de en Datos. El valor de fin de mes lo dictas tú.</p></section>`;
      h += r.filas.map(fichaRow).join("");
    }
    h += card("Grabar audio", `<p class="muted">Usa el micrófono del teclado del iPhone para dictar. ${window.FinLLM && window.FinLLM.getKey() && window.FinLLM.iaOn() ? "La IA (✦) interpreta la frase con tu histórico." : "Puedes activar la IA gratuita en Inputs → Otros."}</p>`);
    h += `<div class="dictbar"><textarea id="a_txt" rows="2" placeholder="Dicta o escribe: ${esc(E.ej.charAt(0).toLowerCase() + E.ej.slice(1))}">${esc(A.texto)}</textarea>
      <div class="btns"><button class="btn" data-act="aInterp">Interpretar${iaLbl()}</button><button class="btn sec" data-act="aManual">+ Fila</button>${r && (nf || nv) ? `<button class="btn ok" data-act="aSave">Guardar ${nf ? nf + " fila" + (nf > 1 ? "s" : "") : ""}${nv ? (nf ? " + " : "") + "inversión" : ""}</button><button class="btn sec" data-act="aClear">Descartar</button>` : ""}</div></div>`;
    return h;
  }
  function iaLbl() { const L = window.FinLLM; return L && L.getKey() && L.iaOn() ? " ✦ IA" : ""; }
  async function aInterp() {
    A.texto = val("#a_txt");
    const ctx = { hoy: today, datos: window.SEED.datos, cuentas: window.SEED.cuentas, listas: window.SEED.listas, invMeta: window.SEED.invMeta, inmuebles: eng.inmuebles };
    let rs = null; const L = window.FinLLM;
    if (L && L.getKey() && L.iaOn() && A.texto.trim()) {
      const btn = $('[data-act="aInterp"]'); if (btn) { btn.disabled = true; btn.textContent = "Interpretando…"; }
      try { rs = await L.interpretar(A.texto, ctx); }
      catch (e) { console.error(e); toast("IA no disponible (" + (e.message || e) + "). Uso el intérprete local.", true); rs = null; }
    }
    if (!rs) rs = window.FinParser.interpretar(A.texto, ctx);
    if (eng.inmuebles.length > 1) { const n = window.FinParser.norm(A.texto), hit = eng.inmuebles.filter((x) => n.includes(window.FinParser.norm(x.nombre))); if (hit.length === 1) rs.filas.forEach((f) => { if (needsInm(f.cat) && !f.inmueble) f.inmueble = hit[0].id; }); }
    A.res = rs; render(); setTimeout(() => { const el = $("#resultados"); if (el) el.scrollIntoView({ behavior: "smooth", block: "start" }); }, 60);
  }
  async function aSave() {
    const r = A.res, S0 = window.SEED; if (!r) return;
    for (const f of r.filas) { if (!/^\d{4}-\d{2}-\d{2}$/.test(f.fecha)) throw new Error("Fecha no válida"); if (!isFinite(f.importe) || f.importe === 0) throw new Error("Importe no válido"); if (!f.cuenta) throw new Error("Falta la cuenta"); if (f.tipo !== "Traspaso" && !f.cat) throw new Error("Falta la categoría en «" + f.concepto + "»"); if (esTarj(f.cuenta) && !f.mesCobee) throw new Error("Falta el mes de cierre de la tarjeta");  if (needsInm(f.cat) && !f.inmueble) throw new Error("Elige el inmueble en «" + f.concepto + "»"); if (f.tipo === "Traspaso" && tipoCuenta(f.cuenta) === "Inversión" && !f.inv) throw new Error("Elige la inversión del traspaso a " + f.cuenta + " (o «No es aportación»)"); }
    let nid = Math.max(0, ...S0.datos.map((d) => d.id)) + 1, ng = Math.max(0, ...S0.datos.map((d) => d.grupo || 0)) + 1; const gm = {}, ids = r.filas.map(() => nid++);
    const rows = r.filas.map((f, i) => { if (f.grupoKey && !gm[f.grupoKey]) gm[f.grupoKey] = ng++;
      return { id: ids[i], fecha: f.fecha, mesCobee: esTarj(f.cuenta) ? f.mesCobee : "", cuenta: f.cuenta, tipo: f.tipo, cat: f.tipo === "Traspaso" ? "" : f.cat, concepto: f.concepto.trim(), importe: f.importe, vinc: f.vincLocal != null ? ids[f.vincLocal] : (f.vinc || null), grupo: f.grupoKey ? gm[f.grupoKey] : null, revisar: f.revisar || "", filaOrig: null, catAnt: "", inmueble: needsInm(f.cat) ? Number(f.inmueble) : undefined }; });
    if (rows.length) { await Store().insertDatos(rows); rows.forEach((x) => S0.datos.push(x)); }
    const apN = derivaAport(r.filas);
    if (apN.length) { const ap = S0.invAport.map((a) => Object.assign({}, a)); apN.forEach((n) => { const e = ap.find((a) => a.inv === n.inv && a.mes === n.mes); if (e) e.importe = Math.round((e.importe + n.importe) * 100) / 100; else ap.push(Object.assign({}, n)); }); await Store().saveKV("invAport", ap); S0.invAport = ap; }
    if (r.invValor.length) { const vl = S0.invValor.map((a) => Object.assign({}, a)); r.invValor.forEach((n) => { const e = vl.find((a) => a.inv === n.inv && a.mes === n.mes); if (e) e.valor = n.valor; else vl.push(Object.assign({}, n)); }); await Store().saveKV("invValor", vl); S0.invValor = vl; }
    A.res = null; A.texto = ""; await refreshAll();
  }

  /* ================= render ================= */
  const TABS_ALL = [["saldo", "Saldo", "◎", vSaldo], ["gastos", "Gastos", "▥", vGastos], ["inv", "Inversión", "↗", vInv], ["inputs", "Inputs", "⚙", vInputs], ["anadir", "Añadir", "＋", vAnadir]];
  const tabsVis = () => TABS_ALL.filter((t) => t[0] !== "inv" || eng.tieneInversiones() || eng.tieneInmuebles());
  function render() {
    if (LOCAL && !onboardDone()) { jobs.length = 0; document.body.classList.add("wiz"); $("#view").innerHTML = `<h1>Configura tu app</h1>` + vWizard(); $("#tabs").innerHTML = ""; window.scrollTo(0, 0); return; }
    document.body.classList.remove("wiz");
    const TABS = tabsVis(), t = TABS.find((x) => x[0] === S.tab) || TABS[0]; jobs.length = 0;
    const sc = window.scrollY; if (!S.sub) S.sub = {};
    $("#view").innerHTML = `<h1>${t[1] === "Gastos" ? "Ingresos y gastos" : t[1] === "Inv" ? "Inversiones" : t[1]}</h1>` + t[3]();
    $("#tabs").innerHTML = TABS.map((x) => `<button data-tab="${x[0]}" class="${x[0] === S.tab ? "on" : ""}"><span>${x[2]}</span>${x[1]}</button>`).join("");
    jobs.forEach((j) => { try { j(); } catch (e) { console.error(e); } });
    document.body.classList.toggle("anadir", S.tab === "anadir");
    document.querySelectorAll(".seg button.on").forEach((x) => { try { x.parentNode.scrollLeft = Math.max(0, x.offsetLeft - 20); } catch (e) { /* */ } });
    window.scrollTo(0, sc); save();
  }
  document.addEventListener("click", (e) => {
    const b = e.target.closest("button, [data-act]"); if (!b) return;
    if (b.dataset.tab) { S.tab = b.dataset.tab; render(); window.scrollTo(0, 0); }
    else if (b.dataset.seg) { const [a, k] = b.dataset.seg.split("."); if (k) S[a][k] = b.dataset.v; else S[a] = b.dataset.v; render(); }
    else if (b.dataset.chip) { S.igYear = LY; if (b.dataset.chip === "mes") { S.igDesde = LM; S.igHasta = LM; } else { S.igDesde = 1; S.igHasta = 12; } render(); }
    else if (b.dataset.act) actions(b);
    else if (false) exportDatos();
    else if (b.dataset.act === "json") download("finanzas_backup.json", JSON.stringify(window.SEED), "application/json");
  });
  function actions(b) {
    const a = b.dataset.act;
    if (a === "csv") exportDatos(); else if (a === "csvinv") exportInv();
    else if (a === "json") download("finanzas_backup.json", JSON.stringify(window.SEED), "application/json");
    else if (a === "wipe") guard(async () => { if (prompt("Se borrarán TODOS tus datos de este móvil. Si estás seguro, escribe BORRAR") !== "BORRAR") return; await Store().wipe(); try { ["fin_state", "fin_last_backup", "fin_groq_key", "fin_ia_on", "fin_groq_model"].forEach((k) => localStorage.removeItem(k)); } catch (e) { /* */ } location.reload(); });
    else if (a === "csvGo") guard(csvAplicar); else if (a === "csvNo") { IMP.r = null; IMP.ok = ""; render(); }
    else if (a === "csvPlantilla") download("plantilla_movimientos.csv", "\ufeff" + CSV_EJ);
    else if (a === "nubeSql") { try { navigator.clipboard.writeText(SQL_SUPA).then(() => toast("SQL copiado"), () => toast("Copia el texto a mano", true)); } catch (e) { toast("Copia el texto a mano", true); } }
    else if (a === "nubeGo") guard(nubeConectar);
    else if (a === "nubeOff") { if (confirm("¿Desconectar tu base propia y volver a los datos de este móvil?")) { try { localStorage.removeItem("fin_cloud"); localStorage.removeItem("fin_session"); } catch (e) { /* */ } location.reload(); } }
    else if (a === "logout") { if (confirm("¿Cerrar sesión?")) { Store().signOut(); location.reload(); } }
    else if (a === "editMov") { if (SW.moved) return; if (b.classList.contains("mov") && b.parentNode.classList.contains("open")) { b.parentNode.classList.remove("open"); return; } ES.editId = Number(b.dataset.id); render(); window.scrollTo(0, 0); }
    else if (a === "cancelMov") { ES.editId = null; render(); }
    else if (a === "saveMov") guard(saveMov, "Guardado"); else if (a === "delMov") guard(() => delMov(), "Borrado"); else if (a === "delMovRow") guard(() => delMov(Number(b.dataset.id)), "Borrado");
    else if (a === "saveCuentas") guard(saveCuentas, "Cuentas guardadas"); else if (a === "saveFianza") guard(saveFianza, "Guardado"); else if (a === "addCuenta") guard(addCuenta, "Cuenta añadida");
    else if (a === "savePres") guard(savePres, "Presupuestos guardados"); else if (a === "addCat") guard(addCat, "Categoría añadida");
    else if (a === "saveIv") guard(saveIv, "Mes guardado"); else if (a === "saveMeta") guard(saveMeta, "Guardado"); else if (a === "addInv") guard(addInv, "Inversión añadida");
    else if (a === "peSave") guard(peSave, "Guardado");
    else if (a === "peCancel") { PE.edit = null; render(); }
    else if (a === "peEdit") { PE.edit = Number(b.dataset.id); render(); window.scrollTo(0, 0); }
    else if (a === "peDone") guard(async () => { const id = Number(b.dataset.id); await setPend(getPend().map((x) => (x.id === id ? Object.assign({}, x, { estado: x.estado === "Pendiente" ? "Hecho" : "Pendiente" }) : x))); render(); });
    else if (a === "peDel") { if (confirm("¿Borrar este pendiente?")) guard(async () => { const id = Number(b.dataset.id); await setPend(getPend().filter((x) => x.id !== id)); render(); }); }
    else if (a === "invRow") { const r = $("#ni_rows"); if (r) r.insertAdjacentHTML("beforeend", invRow()); }
    else if (a === "wzNext") guard(wzNext);
    else if (a === "wzSkip") { wzSet(WZ.step + 1); render(); window.scrollTo(0, 0); }
    else if (a === "wzBack") { wzSet(Math.max(0, WZ.step - 1)); render(); window.scrollTo(0, 0); }
    else if (a === "wzChip") { WZ.sel[b.dataset.n] = !WZ.sel[b.dataset.n]; b.classList.toggle("on", !!WZ.sel[b.dataset.n]); }
    else if (a === "wzAddChips") guard(wzAddChips, "Categorías añadidas");
    else if (a === "wzIa") guard(wzIa);
    else if (a === "goto") { S.tab = b.dataset.tab; if (b.dataset.sub) S.sub.inputs = b.dataset.sub; render(); window.scrollTo(0, 0); }
    else if (a === "delCat") guard(() => delCat(Number(b.dataset.i)));
    else if (a === "inmEdit") { INM.edit = b.dataset.id === "new" ? "new" : Number(b.dataset.id); render(); window.scrollTo(0, 0); }
    else if (a === "inmCancel") { INM.edit = null; render(); }
    else if (a === "inmValSave") guard(inmValSave, "Guardado");
    else if (a === "inmSave") guard(inmSave, "Guardado");
    else if (a === "inmDel") guard(() => inmDel(Number(b.dataset.id)));
    else if (a === "iaSave") guard(async () => { const k = val("#ia_key"); if (k) window.FinLLM.setKey(k); window.FinLLM.setModel(val("#ia_model")); window.FinLLM.setIaOn(val("#ia_on") !== "0"); render(); }, "Guardado");
    else if (a === "iaDel") { window.FinLLM.setKey(""); render(); toast("Clave borrada"); }
    else if (a === "iaTest") guard(async () => { const k = val("#ia_key"); if (k) window.FinLLM.setKey(k); window.FinLLM.setModel(val("#ia_model")); toast("Probando…"); const m = await window.FinLLM.probar(); toast("Groq responde ✓ (modelo " + m + ")"); });
    else if (a === "saldoHoy") { S.saldoHoy = true; render(); }
    else if (a === "mfGo") { document.activeElement && document.activeElement.blur(); render(); }
    else if (a === "mfClear") { S.mf = { q: "", desde: "", hasta: "", cuenta: "", tipo: "", cat: "", rev: false, min: "", max: "", n: 40 }; render(); }
    else if (a === "mfMore") { S.mf.n = (S.mf.n || 40) + 40; render(); }
    else if (a === "edSign") { const el = $("#ed_importe"), n = num(el.value); if (n != null) el.value = String(-n).replace(".", ","); else if (el.value.trim() && !el.value.trim().startsWith("-")) el.value = "-" + el.value.trim(); }
    else if (a === "aSign") { const f = A.res.filas[Number(b.dataset.i)]; f.importe = -f.importe; render(); }
    else if (a === "aTpl") { A.texto = "Fecha , cuenta , tipo , categoría , concepto , importe "; render(); const t = $("#a_txt"); if (t) { t.focus(); t.setSelectionRange(6, 6); } }
    else if (a === "aInterp") aInterp(); else if (a === "aManual") { A.texto = val("#a_txt"); A.res = A.res || { filas: [], avisos: [], invAport: [], invValor: [] }; A.res.filas.push({ fecha: today, mesCobee: "", cuenta: window.SEED.cuentas[1] ? window.SEED.cuentas[1].cuenta : "", tipo: "Gasto", cat: "", concepto: "", importe: 0, vinc: null, vincLocal: null, grupoKey: null, revisar: "", _nota: "" }); render(); }
    else if (a === "aDel") { A.res.filas.splice(Number(b.dataset.i), 1); A.res.filas.forEach((f) => { if (f.vincLocal != null) f.vincLocal = null; }); render(); }
    else if (a === "aClear") { A.res = null; render(); }
    else if (a === "aSave") guard(aSave, "Guardado");
  }
  const SW = { x: 0, y: 0, row: null, moved: false };
  document.addEventListener("pointerdown", (e) => { const m = e.target.closest && e.target.closest(".mov"); SW.row = m ? m.parentNode : null; SW.x = e.clientX; SW.y = e.clientY; SW.moved = false; });
  document.addEventListener("pointermove", (e) => { if (!SW.row) return; const dx = e.clientX - SW.x, dy = e.clientY - SW.y; if (Math.abs(dx) > 18 && Math.abs(dx) > Math.abs(dy) * 1.5) { SW.moved = true; document.querySelectorAll(".movw.open").forEach((r) => { if (r !== SW.row) r.classList.remove("open"); }); SW.row.classList.toggle("open", dx < 0); } });
  document.addEventListener("pointerup", () => { SW.row = null; setTimeout(() => { SW.moved = false; }, 60); });
  document.addEventListener("pointercancel", () => { SW.row = null; });
  document.addEventListener("input", (e) => { if (e.target.id === "a_txt") A.texto = e.target.value; });
  document.addEventListener("change", (e) => {
    const el = e.target;
    if (el.id === "csv_file" && el.files && el.files[0]) {
      const fr = new FileReader();
      fr.onload = () => guard(async () => { let t; try { t = new TextDecoder("utf-8", { fatal: true }).decode(fr.result); } catch (x) { t = new TextDecoder("windows-1252").decode(fr.result); } IMP.ok = ""; IMP.r = csvAnalizar(t); render(); });
      fr.readAsArrayBuffer(el.files[0]); el.value = ""; return;
    }
    if (el.id === "imp_file" && el.files && el.files[0]) {
      const fr = new FileReader();
      fr.onload = () => guard(async () => {
        let o; try { o = JSON.parse(fr.result); } catch (x) { throw new Error("El archivo no es una copia válida"); }
        if (!o || !Array.isArray(o.datos) || !Array.isArray(o.cuentas)) throw new Error("El archivo no parece una copia de esta app");
        if (!confirm("Se sustituirán todos los datos de este móvil por los de la copia (" + o.datos.length + " movimientos). ¿Continuar?")) return;
        if (!o.onboarding) o.onboarding = { done: true, fecha: today };
        await Store().wipe(); await Store().importSeed(o); location.reload();
      });
      fr.readAsText(el.files[0]); el.value = ""; return;
    }
    if (el.dataset && el.dataset.f !== undefined && el.dataset.i !== undefined && A.res) {
      const f = A.res.filas[Number(el.dataset.i)], k = el.dataset.f; if (!f) return;
      if (k === "importe") { const n = num(el.value); f[k] = n == null ? 0 : n; if (n == null && el.value.trim()) toast("Importe no válido", true); } else if (k === "vinc") f[k] = num(el.value); else f[k] = el.value;
      if (k === "tipo" || k === "cuenta" || k === "cat") { if (k === "tipo" && f.tipo === "Gasto" && f.importe > 0) f.importe = -f.importe; render(); }
      return;
    }
    if (el.dataset && el.dataset.mf) { const k2 = el.dataset.mf; S.mf[k2] = el.type === "checkbox" ? el.checked : el.value; S.mf.n = 40; render(); return; }
    if (el.id === "iv_mes") { ES.invMes = el.value; render(); return; }
    const k = e.target.dataset && e.target.dataset.k; if (!k) return;
    if (k === "saldoMes") S.saldoHoy = false;
    const v = e.target.value; S[k] = /^\d+$/.test(v) && k !== "igYear" && k !== "anioYear" && k !== "casaYear" ? Number(v) : v;
    if (["igYear", "anioYear"].includes(k)) S[k] = Number(v);
    if (k === "casaYear" && v !== "Todo") S[k] = Number(v);
    render();
  });
  let lastW = window.innerWidth;
  window.addEventListener("resize", () => { clearTimeout(window.__rz); window.__rz = setTimeout(() => { const ae = document.activeElement; if (window.innerWidth !== lastW && !(ae && /INPUT|TEXTAREA|SELECT/.test(ae.tagName))) { lastW = window.innerWidth; render(); } }, 250); });
  window.__fin = { get eng() { return eng; }, S, render, A, ES, refresh: refreshAll };
  render();
  if ("serviceWorker" in navigator && location.protocol.startsWith("http")) navigator.serviceWorker.register("sw.js").catch(() => {});
})();
