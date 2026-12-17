/* Interfaz de la app de finanzas (fase 1: paneles de lectura + copia de seguridad). */
(function () {
  "use strict";
  const { Engine, MESES, eomYm, addMonths, monthsBetween, r2 } = window.FinEngine;
  const C = window.FinCharts, { eur, eur0, pct, lblYm, esc } = C;
  const eng = new Engine(window.SEED);
  const today = new Date().toISOString().slice(0, 10);
  const first = eng.primerMes(), last = eng.ultimoMes();
  const years = []; for (let y = Number(first.slice(0, 4)); y <= Number(last.slice(0, 4)); y++) years.push(y);
  const LY = Number(last.slice(0, 4)), LM = Number(last.slice(5, 7));

  const S = Object.assign({
    tab: "saldo", sub: { gastos: "periodo", inv: "bolsa" },
    saldoMes: last, saldoDesde: addMonths(last, -23), saldoHasta: last, opcion: "coste",
    igYear: LY, igDesde: 1, igHasta: LM, anioYear: LY,
    evDesde: addMonths(last, -11), evHasta: last, evIng: "Todos", evGas: "Todos", evAcum: true,
    invMes: last, invRep: "inversion", invDesde: addMonths(last, -23), invHasta: last,
    casaYear: "Todo", casaDesde: 1, casaHasta: 12, hipVer: "todas",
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

  /* ================= SALDO Y PATRIMONIO ================= */
  function vSaldo() {
    const hasta = eomYm(S.saldoMes), sp = eng.saldoPatrimonio(hasta), k = sp.casa;
    const casaCoste = k.entrada + k.amort, casaMerc = k.equity, coste = S.opcion === "coste";
    const patr = coste ? sp.coste : sp.opcion2;
    let h = `<div class="filters"><label>Mes ${mInput("saldoMes", S.saldoMes)}</label></div>`;
    h += `<div class="kpis">${kpi("Saldo actual", eur0(sp.saldo))}${kpi("Saldo actualizado", eur0(sp.actualizado), "", "con plusvalías de inversiones")}${kpi("Patrimonio · a coste", eur0(sp.coste), "", "lo que has puesto")}${kpi("Patrimonio · a mercado", eur0(sp.opcion2), "", "saldo + valor − hipoteca")}</div>`;
    h += card("Composición del patrimonio", seg("opcion", [["coste", "A coste"], ["mercado", "A mercado"]], S.opcion) +
      chart("c_comp", (el) => C.donut(el, { rows: [{ etiqueta: "Dinero líquido", valor: Math.max(0, sp.liquido), color: "#2A7F86" }, { etiqueta: coste ? "Inversiones (aportado)" : "Inversiones (valor actual)", valor: Math.max(0, coste ? sp.saldoInv : sp.invertido), color: "#D49A00" }, { etiqueta: coste ? "Casa (pagado)" : "Casa (valor − hipoteca)", valor: Math.max(0, coste ? casaCoste : casaMerc), color: "#1F3A5F" }], center1: eur0(patr), center2: "patrimonio" })));
    const rowsB = sp.bancos.map((g) => tr([esc(g.grupo), eur(g.saldo), eur(g.actualizado), money(g.plusvalia)]));
    const rowsI = sp.invs.map((g) => tr([esc(g.grupo), eur(g.saldo), eur(g.actualizado), money(g.plusvalia)]));
    h += card("Saldos por cuenta", tbl(["Cuenta", "Saldo", "Actualizado", "Plusvalía"],
      rowsB.concat([tr(["Total cuentas", eur(sp.saldoCuentas), eur(sp.saldoCuentas), ""], "tot")], rowsI,
        [tr(["Total inversiones", eur(sp.saldoInv), eur(sp.saldoInv + sp.plusvalia), money(sp.plusvalia)], "tot"), tr(["SALDO TOTAL", eur(sp.saldo), eur(sp.actualizado), money(sp.plusvalia)], "big")])) +
      `<p class="muted">Imagin Ahorro no incluye la fianza del inquilino (se edita en Cuentas).</p>`);
    h += card("Patrimonio", tbl(["Concepto", ""], [
      tr(["Dinero líquido (cuentas)", eur(sp.saldoCuentas)]), tr(["+ Inversiones (lo aportado)", eur(sp.saldoInv)]), tr(["+ Entrada inicial pagada", eur(k.entrada)]), tr(["+ Amortización acumulada", eur(k.amort)]), tr(["Patrimonio · a coste", eur(sp.coste)], "tot"),
      tr(["Dinero líquido (cuentas)", eur(sp.saldoCuentas)]), tr(["+ Inversiones (valor actual)", eur(sp.invertido)]), tr(["+ Valor de mercado de la vivienda", eur(k.valor)]), tr(["− Capital pendiente de hipoteca", eur(k.capital)]), tr(["Patrimonio · a mercado", eur(sp.opcion2)], "tot")]));
    h += card("Evolución del saldo y patrimonio", `<div class="filters"><label>Desde ${mInput("saldoDesde", S.saldoDesde)}</label><label>Hasta ${mInput("saldoHasta", S.saldoHasta)}</label></div>` +
      chart("c_evo", (el) => { const s = eng.serieSaldo(S.saldoDesde, S.saldoHasta); C.line(el, { x: s.map((r) => lblYm(r.ym)), series: [
        { name: "Saldo", color: "#2A7F86", data: s.map((r) => r.saldo) }, { name: "Saldo actualizado", color: "#5B8DB8", data: s.map((r) => r.actualizado), dash: true },
        { name: "Patrimonio · coste", color: "#1F3A5F", data: s.map((r) => r.coste) }, { name: "Patrimonio · mercado", color: "#D49A00", data: s.map((r) => r.opcion2) }] }); }));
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
    const p = eng.periodo(desde, hasta), y = p.pyg;
    h += `<div class="kpis">${kpi("Ingresos", eur0(y.ingresos), "pos", "presup. " + eur0(p.tot.ingresosPre))}${kpi("Gastos", eur0(y.gastos), "neg", "presup. " + eur0(p.tot.fijosPre + p.tot.variablesPre + p.tot.casaPre))}</div>`;
    h += `<section class="card result ${y.resultado >= 0 ? "gain" : "loss"}"><span>RESULTADO DEL PERIODO</span><b>${eur(y.resultado)}</b><small>% de ahorro: ${pct(y.ahorro)}</small></section>`;
    h += card("Cuenta de resultados", tbl(["", "Importe", "% ingresos"], [
      tr(["Ingresos", `<span class="pos">${eur(y.ingresos)}</span>`, ""]),
      ...[["− Gastos fijos", y.fijos], ["− Gastos variables", y.variables], ["− Gastos casa", y.casa], ["− Otras categorías", y.otras]].map(([l, v]) => tr([l, `<span class="neg">${eur(-v)}</span>`, y.ingresos ? pct(v / y.ingresos) : "–"])),
      tr(["TOTAL GASTOS", `<span class="neg">${eur(y.gastos)}</span>`, y.ingresos ? pct(y.gastos / y.ingresos) : "–"], "tot"),
      tr(["Resultado (ingresos − gastos)", money(y.resultado), pct(y.ahorro)], "tot"),
      tr(["− Entrada + amortización casa (inversión)", `<span class="neg">${eur(-y.entradaAmort)}</span>`, ""]),
      tr(["RESULTADO DE CAJA", money(y.resultadoCaja), ""], "big")]) + `<p class="muted">La entrada y la amortización de la casa son inversión: no cuentan como gasto.</p>`);
    h += card("Ingresos", tBlock("Categoría", p.ingresos, p.tot.ingresos, p.tot.ingresosPre, { ingreso: true }));
    h += card("Gastos fijos", tBlock("Categoría", p.fijos, p.tot.fijos, p.tot.fijosPre));
    h += card("Gastos variables", tBlock("Categoría", p.variables, p.tot.variables, p.tot.variablesPre));
    h += card("Gastos de la casa", tBlock("Concepto", p.casa, p.tot.casa, p.tot.casaPre) +
      tbl(["Inversión en vivienda (no es gasto)", "Presup.", "Pagado"], p.memo.map((m) => tr([m.cat.replace("Casa - ", ""), m.presupuesto ? eur(m.presupuesto) : "–", eur(m.real)]))));
    h += card("Top 10 categorías de gasto", chart("c_top", (el) => C.hbars(el, { rows: eng.topGasto(desde, hasta, 10).map((x) => ({ cat: x.cat, valor: x.valor, color: x.grupo === "Casa" ? "#1F3A5F" : x.grupo === "Fijo" ? "#2A7F86" : "#D49A00" })) })) +
      `<div class="legend"><span><i style="background:#2A7F86"></i>Fijo</span><span><i style="background:#D49A00"></i>Variable</span><span><i style="background:#1F3A5F"></i>Casa</span></div>`);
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

  function vGastos() {
    const sub = S.sub.gastos;
    return seg("sub.gastos", [["periodo", "Periodo"], ["anual", "Resumen anual"], ["evol", "Evolutivos"]], sub) + (sub === "periodo" ? vPeriodo() : sub === "anual" ? vAnual() : vEvolutivos());
  }

  /* ================= INVERSIONES ================= */
  function vBolsa() {
    const inv = eng.inversiones(S.invMes), k = inv.kpi;
    let h = `<div class="filters"><label>Mes ${mInput("invMes", S.invMes)}</label></div>`;
    const sinValor = inv.activas.filter((f) => f.aviso !== null || f.pendiente);
    const avisos = inv.activas.filter((f) => f.aviso !== null);
    if (avisos.length) h += warn(`Valores no actualizados hasta ${lblYm(S.invMes)}: se usa el último valor disponible (${avisos.slice(0, 4).map((f) => esc(f.nombre) + " " + (f.aviso ? lblYm(f.aviso) : "sin valor")).join(", ")}${avisos.length > 4 ? "…" : ""}).`);
    const pend = inv.activas.filter((f) => f.pendiente);
    if (pend.length) h += `<div class="info">ℹ Aportaciones registradas pero aún sin valorar (no se muestran hasta actualizar el valor): ${pend.map((f) => esc(f.nombre) + " " + eur(f.pendiente)).join(", ")}.</div>`;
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
  function vCasa() {
    const [d, hh, ym0, ym1] = casaRango(), c = eng.casa(d, hh, S.casaYear === "Todo" ? today : hh), hip = window.SEED.hipoteca;
    let h = `<div class="filters"><label>Año ${ySel("casaYear", S.casaYear, true)}</label>${S.casaYear !== "Todo" ? `<label>Desde ${mSel("casaDesde", S.casaDesde)}</label><label>Hasta ${mSel("casaHasta", S.casaHasta)}</label>` : ""}</div>`;
    h += `<div class="kpis">${kpi("Capital pendiente", eur0(c.capital))}${kpi("Pagado de la casa", eur0(c.pagado), "", pct(c.pctPagado) + " del precio")}${kpi("Resultado del periodo", eur0(c.resultado), cls(c.resultado))}${kpi("Rentabilidad s/ inversión inicial", pct(c.rentab), cls(c.rentab))}</div>`;
    const money1 = (v) => eur(v);
    h += card("Resultado del periodo", tbl(["", "Importe"], [
      tr(["INGRESOS (alquiler)", `<span class="pos">${eur(c.ingresos)}</span>`], "tot"),
      ...c.oper.filter((x) => Math.abs(x.valor) > 0.004).map((x) => tr([x.cat.replace("Casa - ", ""), `<span class="neg">${eur(-x.valor)}</span>`])),
      tr(["GASTOS OPERATIVOS", `<span class="neg">${eur(-c.operT)}</span>`], "tot"),
      ...c.fin.map((x) => tr([x.cat.replace("Casa - ", ""), `<span class="neg">${eur(-x.valor)}</span>`])),
      tr(["FINANCIACIÓN", `<span class="neg">${eur(-c.finT)}</span>`], "tot"),
      tr(["RESULTADO ANTES DE IMPUESTOS", money(c.resultado)], "big")]));
    h += card("Inversión inicial (acumulada)", tbl(["Concepto", "Importe"], c.ini.filter((x) => Math.abs(x.valor) > 0.004).map((x) => tr([x.cat.replace("Casa - ", ""), eur(x.valor)])).concat([tr(["TOTAL", eur(c.iniT)], "tot")])) +
      `<p class="muted">Solo la entrada y la amortización son inversión; ITP, notaría, etc. son gastos iniciales.</p>`);
    h += card("Posición de la vivienda", tbl(["Concepto", "Importe"], [tr(["Precio de compra", eur(c.precio)]), tr(["Capital pendiente hipoteca", eur(c.capital)]), tr(["Pagado del precio", eur(c.pagado)]), tr(["Valor de mercado actual", eur(c.valor)]), tr(["Equity (valor − capital)", money(c.equity)], "tot")]));
    h += card("Precio: pagado vs pendiente", chart("c_prec", (el) => C.donut(el, { rows: [{ etiqueta: "Pagado", valor: Math.max(0, c.pagado), color: "#2A7F86" }, { etiqueta: "Pendiente", valor: Math.max(0, c.capital), color: "#D6DEE6" }], center1: pct(c.pctPagado), center2: "pagado" })));
    const compra = window.SEED.hipoteca.compra.slice(0, 7);
    h += card("Ingresos y gastos por mes", chart("c_cm", (el) => { const a = ym0 < compra ? compra : ym0, s = eng.serieCasa(a, ym1 > last ? last : ym1); C.bars(el, { x: s.map((r) => lblYm(r.ym)), series: [{ name: "Ingresos", color: "#2E7D32", data: s.map((r) => r.ingresos) }, { name: "Gastos + financiación", color: "#C62828", data: s.map((r) => r.gastos) }] }); }) +
      `<p class="muted">Desde la compra (${lblYm(compra)}). Todo en positivo para comparar.</p>`);
    return h;
  }

  function vHipoteca() {
    const hip = window.SEED.hipoteca, cuotas = hip.cuotas.filter((c) => c.cuota != null);
    const pag = cuotas.filter((c) => c.fecha <= today), nPag = pag.length, int = pag.reduce((a, c) => a + c.interes, 0), am = pag.reduce((a, c) => a + c.amort, 0);
    const pend = nPag ? pag[pag.length - 1].pendiente : hip.capital;
    let h = `<div class="kpis">${kpi("Capital inicial", eur0(hip.capital))}${kpi("Capital pendiente", eur0(pend))}${kpi("Cuotas pagadas", nPag + " / " + cuotas.length)}${kpi("Cuota actual", cuotas[Math.min(nPag, cuotas.length - 1)] ? eur(cuotas[Math.min(nPag, cuotas.length - 1)].cuota) : "–")}</div>`;
    h += card("Intereses y amortización pagados", tbl(["", "Importe"], [tr(["Intereses pagados", eur(int)]), tr(["Capital amortizado", eur(am)]), tr(["Total pagado en cuotas", eur(int + am)], "tot")]));
    h += card("Capital pendiente a lo largo de la hipoteca", chart("c_hp", (el) => { const s = cuotas.filter((_, i) => i % 6 === 0); C.line(el, { x: s.map((c) => lblYm(c.fecha.slice(0, 7))), series: [{ name: "Capital pendiente", color: "#1F3A5F", data: s.map((c) => c.pendiente) }] }); }));
    h += card("Cuota: intereses vs amortización (cada año)", chart("c_hq", (el) => {
      const byY = {}; cuotas.forEach((c) => { const y = c.fecha.slice(0, 4); byY[y] = byY[y] || { i: 0, a: 0 }; byY[y].i += c.interes; byY[y].a += c.amort; });
      const ys = Object.keys(byY).slice(0, 31); C.bars(el, { stack: true, x: ys, series: [{ name: "Amortización", color: "#2A7F86", data: ys.map((y) => byY[y].a) }, { name: "Intereses", color: "#C62828", data: ys.map((y) => byY[y].i) }] });
    }));
    const rows = cuotas.slice(0, 120).map((c) => `<tr class="${c.fecha <= today ? "paid" : ""}"><td>${lblYm(c.fecha.slice(0, 7))}</td><td class="r">${eur(c.cuota)}</td><td class="r">${eur(c.interes)}</td><td class="r">${eur(c.amort)}</td><td class="r">${eur(c.pendiente)}</td></tr>`);
    h += card("Cuotas", `<div class="tw"><table><thead><tr><th>Mes</th><th class="r">Cuota</th><th class="r">Interés</th><th class="r">Amort.</th><th class="r">Pendiente</th></tr></thead><tbody>${rows.join("")}</tbody></table></div><p class="muted">En gris, las cuotas ya pagadas (día 1 de cada mes). Se muestran las primeras 120.</p>`);
    return h;
  }

  function vInv() {
    const sub = S.sub.inv;
    return seg("sub.inv", [["bolsa", "Inversiones"], ["casa", "Casa"], ["hip", "Hipoteca"]], sub) + (sub === "bolsa" ? vBolsa() : sub === "casa" ? vCasa() : vHipoteca());
  }

  /* ================= INPUTS / AÑADIR (próximas fases) ================= */
  function download(name, text, type) {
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
  function vInputs() {
    let h = card("Inputs (fase 2)", `<p>Aquí podrás editar cuentas, presupuestos, categorías, datos de la hipoteca y el valor de mercado de la casa.</p><p class="muted">Se activa en la siguiente fase, cuando la base de datos esté conectada.</p>`);
    h += card("Copia de seguridad", `<p>Tu base de datos completa se puede sacar siempre a un fichero que abre Excel (columnas A:M de Datos, separador «;», coma decimal).</p><div class="btns"><button class="btn" data-act="csv">Exportar Datos (.csv)</button><button class="btn sec" data-act="json">Exportar todo (.json)</button></div>`);
    h += card("Cuentas", tbl(["Cuenta", "Tipo", "Suma", "Saldo inicial"], window.SEED.cuentas.map((c) => tr([esc(c.cuenta), esc(c.tipo || ""), c.suma ? "Sí" : "No", eur(c.inicial)]))));
    return h;
  }
  function vAnadir() {
    return card("Añadir movimiento (fase 3)", `<p>Aquí grabarás un audio: la app lo transcribirá, interpretará el movimiento con tu histórico (concepto con el mismo formato que meses anteriores, traspasos con sus dos filas, reembolsos, Cobee, dietas, aportaciones y valores de inversiones) y te mostrará la ficha para confirmar antes de guardar.</p>
      <ul class="muted"><li>Dietas pendientes: se anotará un «Otros ingresos» negativo.</li><li>Aportaciones de inversión: se registran en la fecha real y no se muestran en Inversiones hasta valorar.</li></ul>`);
  }

  /* ================= render ================= */
  const TABS = [["saldo", "Saldo", "◎", vSaldo], ["gastos", "Gastos", "▥", vGastos], ["inv", "Inversión", "↗", vInv], ["inputs", "Inputs", "⚙", vInputs], ["anadir", "Añadir", "＋", vAnadir]];
  function render() {
    const t = TABS.find((x) => x[0] === S.tab) || TABS[0]; jobs.length = 0;
    const sc = window.scrollY;
    $("#view").innerHTML = `<h1>${t[1] === "Gastos" ? "Ingresos y gastos" : t[1] === "Inv" ? "Inversiones" : t[1]}</h1>` + t[3]();
    $("#tabs").innerHTML = TABS.map((x) => `<button data-tab="${x[0]}" class="${x[0] === S.tab ? "on" : ""}"><span>${x[2]}</span>${x[1]}</button>`).join("");
    jobs.forEach((j) => { try { j(); } catch (e) { console.error(e); } });
    window.scrollTo(0, sc); save();
  }
  document.addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.tab) { S.tab = b.dataset.tab; render(); window.scrollTo(0, 0); }
    else if (b.dataset.seg) { const [a, k] = b.dataset.seg.split("."); if (k) S[a][k] = b.dataset.v; else S[a] = b.dataset.v; render(); }
    else if (b.dataset.chip) { S.igYear = LY; if (b.dataset.chip === "mes") { S.igDesde = LM; S.igHasta = LM; } else { S.igDesde = 1; S.igHasta = 12; } render(); }
    else if (b.dataset.act === "csv") exportDatos();
    else if (b.dataset.act === "json") download("finanzas_backup.json", JSON.stringify(window.SEED), "application/json");
  });
  document.addEventListener("change", (e) => {
    const k = e.target.dataset && e.target.dataset.k; if (!k) return;
    const v = e.target.value; S[k] = /^\d+$/.test(v) && k !== "igYear" && k !== "anioYear" && k !== "casaYear" ? Number(v) : v;
    if (["igYear", "anioYear"].includes(k)) S[k] = Number(v);
    if (k === "casaYear" && v !== "Todo") S[k] = Number(v);
    render();
  });
  window.addEventListener("resize", () => { clearTimeout(window.__rz); window.__rz = setTimeout(render, 200); });
  window.__fin = { eng, S, render };
  render();
  if ("serviceWorker" in navigator && location.protocol.startsWith("http")) navigator.serviceWorker.register("sw.js").catch(() => {});
})();
