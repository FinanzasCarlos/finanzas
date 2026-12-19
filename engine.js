/* Motor de cálculo de Finanzas: replica la lógica del Excel (Resumen, Inversiones, Hipoteca). */
(function (root) {
  "use strict";
  const MESES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
  const NO_GASTO = new Set(["Ingreso", "Traspaso", "Agrupado"]);
  const EXCL = ["Casa - Entrada inicial", "Casa - Amortización"]; // inversión, no es gasto
  const COMPRA = ["Casa - Entrada inicial", "Casa - ITP", "Casa - Notaría", "Casa - Registro", "Casa - Gestoría",
    "Casa - Tasación", "Casa - Comisión agencia", "Casa - Reforma"];
  const GASTOS_INI = COMPRA.slice(1);
  const OPER = ["Casa - Comunidad", "Casa - IBI y Basuras", "Casa - Seguro de hogar", "Casa - Seguro de vida", "Casa - Luz", "Casa - Agua", "Casa - Mantenimiento", "Casa - Gestiones"];
  const CASA_LINES = [
    ["Comunidad", ["Casa - Comunidad"]], ["IBI y basuras", ["Casa - IBI y Basuras"]], ["Seguro de hogar", ["Casa - Seguro de hogar"]],
    ["Seguro de vida", ["Casa - Seguro de vida"]], ["Suministros (luz y agua)", ["Casa - Luz", "Casa - Agua"]],
    ["Mantenimiento", ["Casa - Mantenimiento"]], ["Gestiones", ["Casa - Gestiones"]], ["Intereses hipoteca", ["Casa - Intereses"]],
    ["Gastos iniciales de compra", GASTOS_INI],
  ];

  const r2 = (x) => Math.round((x + Number.EPSILON) * 100) / 100;
  const pad = (n) => String(n).padStart(2, "0");
  const ymd = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
  const eom = (y, m) => ymd(y, m, new Date(Date.UTC(y, m, 0)).getUTCDate()); // m 1..12
  const ymOf = (iso) => iso.slice(0, 7);
  const addMonths = (ym, k) => { let [y, m] = ym.split("-").map(Number); m += k; y += Math.floor((m - 1) / 12); m = ((m - 1) % 12 + 12) % 12 + 1; return `${y}-${pad(m)}`; };
  const monthsBetween = (a, b) => { const out = []; for (let x = a; x <= b; x = addMonths(x, 1)) out.push(x); return out; };
  const eomYm = (ym) => { const [y, m] = ym.split("-").map(Number); return eom(y, m); };

  function Engine(db) {
    this.db = db;
    this.datos = db.datos.slice().sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : a.id - b.id));
    this.cuentas = db.cuentas;
    this.noSuma = new Set(db.cuentas.filter((c) => !c.suma).map((c) => c.cuenta));
    this.listas = db.listas;
    this.compraFecha = db.hipoteca.compra;
  }
  const P = Engine.prototype;

  /* ---------- sumas básicas ---------- */
  P.sum = function (pred) { let s = 0; for (const d of this.datos) if (pred(d)) s += d.importe; return s; };
  P.gastoCat = function (cats, desde, hasta) { // positivo = gasto
    const set = new Set(Array.isArray(cats) ? cats : [cats]);
    return -this.sum((d) => set.has(d.cat) && !NO_GASTO.has(d.tipo) && d.fecha >= desde && d.fecha <= hasta);
  };
  P.ingresoCat = function (cat, desde, hasta) {
    if (cat === "Ingreso Cobee") return -this.sum((d) => d.cuenta === "Cobee" && d.fecha >= desde && d.fecha <= hasta);
    return this.sum((d) => d.cat === cat && d.tipo === "Ingreso" && d.fecha >= desde && d.fecha <= hasta);
  };

  /* ---------- saldos ---------- */
  P.saldoCuenta = function (cuenta, hasta) {
    const c = this.cuentas.find((x) => x.cuenta === cuenta);
    let s = this.sum((d) => d.cuenta === cuenta && d.fecha <= hasta) + (c ? c.inicial : 0);
    const f = this.db.fianza;
    if (cuenta === "Imagin Ahorro" && f && f.desde && hasta >= f.desde) s -= f.importe;
    return r2(s);
  };
  P.saldoTotal = function (hasta) { // suma de cuentas que suman, con fianza
    let s = 0;
    for (const c of this.cuentas) if (c.suma) s += this.saldoCuenta(c.cuenta, hasta);
    return r2(s);
  };

  /* ---------- inversiones: series por inversión ---------- */
  P.invSeries = function () {
    if (this._inv) return this._inv;
    const { invMeta, invAport, invValor } = this.db;
    const out = {};
    for (const m of invMeta) out[m.nombre] = { meta: m, aport: {}, valor: {} };
    for (const a of invAport) if (out[a.inv]) out[a.inv].aport[a.mes] = (out[a.inv].aport[a.mes] || 0) + a.importe;
    for (const v of invValor) if (out[v.inv]) out[v.inv].valor[v.mes] = v.valor;
    this._inv = out; return out;
  };
  // Estado de una inversión a fin del mes ym. Regla: solo cuenta lo aportado hasta el último mes con valor informado.
  P.invEstado = function (nombre, ym, opts) {
    const s = this.invSeries()[nombre]; opts = opts || {};
    const vm = Object.keys(s.valor).filter((k) => k <= ym).sort();
    const ultimoValorMes = vm.length ? vm[vm.length - 1] : null;
    const valorReal = ultimoValorMes ? s.valor[ultimoValorMes] : 0;
    // Todas las aportaciones hasta ym cuentan. Las posteriores al último valor se suman al valor como valor provisional
    // (así no aparece una pérdida falsa hasta que se informe el valor real del mes).
    let neto = 0, bruto = 0, pendiente = 0;
    for (const k of Object.keys(s.aport)) {
      if (k <= ym) { neto += s.aport[k]; if (s.aport[k] > 0) bruto += s.aport[k]; if (!ultimoValorMes || k > ultimoValorMes) pendiente += s.aport[k]; }
    }
    const prov = !opts.hastaAportado;
    return { valor: r2(prov ? valorReal + pendiente : valorReal), valorReal, neto: r2(neto), bruto: r2(bruto), pendiente: prov ? r2(pendiente) : 0, ultimoValorMes };
  };
  P.invEstadoExcel = function (nombre, ym) { // criterio del Excel (aportado hasta el mes elegido)
    const e = this.invEstado(nombre, ym, { hastaAportado: ym });
    return e;
  };
  P.invClasifica = function (m, ym) {
    const fin = eomYm(ym);
    const cerrada = m.estado === "Cerrada" && m.fin && m.fin <= fin;
    const activa = !cerrada && m.inicio && m.inicio <= fin;
    return cerrada ? "cerrada" : activa ? "activa" : "futura";
  };
  P.latentePorCuenta = function (ym, excel) { // plusvalía latente (valor − neto aportado) por cuenta
    const out = {}, S = this.invSeries();
    for (const n of Object.keys(S)) {
      const m = S[n].meta; const e = excel ? this.invEstadoExcel(n, ym) : this.invEstado(n, ym);
      out[m.cuenta] = (out[m.cuenta] || 0) + (e.valor > 0 ? e.valor - e.neto : 0);
    }
    return out;
  };
  P.plusvaliaTotal = function (ym) { const o = this.latentePorCuenta(ym); return r2(Object.values(o).reduce((a, b) => a + b, 0)); };

  /* ---------- hipoteca ---------- */
  P.capitalPendiente = function (hasta) {
    const h = this.db.hipoteca;
    if (hasta < h.compra) return 0;
    let cap = h.capital;
    for (const c of h.cuotas) { if (c.fecha <= hasta) cap = c.pendiente; else break; }
    return cap;
  };
  P.valorVivienda = function (hasta) { return hasta >= this.db.hipoteca.compra ? this.db.hipoteca.valorMercado : 0; };

  /* ---------- Saldo y patrimonio ---------- */
  P.saldoPatrimonio = function (hasta, excel) {
    const ym = ymOf(hasta);
    const lat = this.latentePorCuenta(ym, !!excel);
    const grupos = [];
    for (const c of this.cuentas) if (c.suma && !grupos.find((g) => g.grupo === c.grupo)) grupos.push({ grupo: c.grupo, tipo: c.tipo, saldo: 0 });
    for (const c of this.cuentas) if (c.suma) grupos.find((g) => g.grupo === c.grupo).saldo += this.saldoCuenta(c.cuenta, hasta);
    for (const g of grupos) { g.saldo = r2(g.saldo); g.plusvalia = r2(lat[g.grupo] || 0); g.actualizado = r2(g.saldo + g.plusvalia); }
    const bancos = grupos.filter((g) => g.tipo !== "Inversión"), invs = grupos.filter((g) => g.tipo === "Inversión");
    const tot = (a, k) => r2(a.reduce((s, x) => s + x[k], 0));
    const saldoCuentas = tot(bancos, "saldo"), saldoInv = tot(invs, "saldo");
    const saldo = r2(saldoCuentas + saldoInv), actualizado = r2(tot(bancos, "actualizado") + tot(invs, "actualizado"));
    const entrada = -this.sum((d) => d.cat === "Casa - Entrada inicial" && !NO_GASTO.has(d.tipo) && d.fecha <= hasta);
    const amort = -this.sum((d) => d.cat === "Casa - Amortización" && !NO_GASTO.has(d.tipo) && d.fecha <= hasta);
    const valor = this.valorVivienda(hasta), capital = this.capitalPendiente(hasta);
    return {
      bancos, invs, saldoCuentas, saldoInv, saldo, actualizado, plusvalia: r2(actualizado - saldo),
      casa: { entrada: r2(entrada), amort: r2(amort), valor, capital: r2(capital), equity: r2(valor - capital) },
      opcion1: r2(actualizado + entrada + amort), coste: r2(saldo + entrada + amort), opcion2: r2(actualizado + valor - capital),
      liquido: tot(bancos, "saldo"), invertido: tot(invs, "actualizado"),
    };
  };
  P.serieSaldo = function (desdeYm, hastaYm) {
    return monthsBetween(desdeYm, hastaYm).map((ym) => {
      const sp = this.saldoPatrimonio(eomYm(ym));
      return { ym, saldo: sp.saldo, actualizado: sp.actualizado, opcion1: sp.opcion1, coste: sp.coste, opcion2: sp.opcion2, liquido: sp.liquido, invertido: sp.invertido, casa: sp.casa.entrada + sp.casa.amort };
    });
  };

  /* ---------- presupuestos ---------- */
  P.presupuesto = function (l, desde, hasta, meses) {
    if (l.presupuesto == null) return 0;
    const c = l.presupuesto, p = l.period;
    if (p === "Solo año completo") return meses === 12 ? c : 0;
    if (p === "Puntual") {
      const y = Number(desde.slice(0, 4));
      const mov = this.sum((d) => d.cat === l.cat && d.fecha >= `${y}-01-01` && d.fecha <= `${y}-12-31`);
      return meses === 12 && Math.abs(mov) > 1e-9 ? c : 0;
    }
    return c * (p === "Anual" ? meses / 12 : meses) + (meses === 12 ? Number(l.extra || 0) : 0);
  };

  /* ---------- Ingresos y gastos del periodo ---------- */
  P.periodo = function (desde, hasta) {
    const meses = (Number(hasta.slice(0, 4)) - Number(desde.slice(0, 4))) * 12 + Number(hasta.slice(5, 7)) - Number(desde.slice(5, 7)) + 1;
    const pre = (l) => this.presupuesto(l, desde, hasta, meses);
    const ingresos = this.listas.filter((l) => l.grupo === "Ingreso").map((l) => ({ cat: l.cat, presupuesto: pre(l), real: this.ingresoCat(l.cat, desde, hasta) }));
    const mk = (grupo) => this.listas.filter((l) => l.grupo === grupo).map((l) => ({ cat: l.cat, presupuesto: pre(l), real: this.gastoCat(l.cat, desde, hasta) }));
    const fijos = mk("Fijo"), variables = mk("Variable");
    const preCasa = (cats) => (hasta < this.compraFecha ? 0 : cats.reduce((s, c) => { const l = this.listas.find((x) => x.cat === c); return s + (l ? pre(l) : 0); }, 0));
    const casa = CASA_LINES.map(([label, cats]) => ({ cat: label, cats, presupuesto: preCasa(cats), real: this.gastoCat(cats, desde, hasta) }));
    const memo = EXCL.map((c) => ({ cat: c, presupuesto: hasta < this.compraFecha ? 0 : preCasa([c]), real: this.gastoCat(c, desde, hasta) }));
    const tot = (a, k) => a.reduce((s, x) => s + x[k], 0);
    const ingTot = tot(ingresos, "real"), fijosT = tot(fijos, "real"), varT = tot(variables, "real"), casaT = tot(casa, "real");
    const sinCat = this.gastoCat("Sin categorizar", desde, hasta);
    const todos = -this.sum((d) => !NO_GASTO.has(d.tipo) && d.fecha >= desde && d.fecha <= hasta) + sinCat;
    const entAm = memo.reduce((s, x) => s + x.real, 0);
    const gastosTotal = todos - entAm; // el Excel resta entrada+amortización de los gastos
    const otras = gastosTotal - fijosT - varT - casaT;
    const resultado = ingTot - gastosTotal;
    return {
      desde, hasta, meses, ingresos, fijos, variables, casa, memo,
      tot: { ingresos: ingTot, ingresosPre: tot(ingresos, "presupuesto"), fijos: fijosT, fijosPre: tot(fijos, "presupuesto"), variables: varT, variablesPre: tot(variables, "presupuesto"), casa: casaT, casaPre: tot(casa, "presupuesto") },
      pyg: { ingresos: ingTot, fijos: fijosT, variables: varT, casa: casaT, otras, gastos: gastosTotal, resultado, ahorro: ingTot ? resultado / ingTot : 0, entradaAmort: entAm, resultadoCaja: resultado - entAm, sinCategorizar: sinCat },
    };
  };

  /* ---------- evolución mensual ---------- */
  P.mes = function (ym) {
    const d = ym + "-01", h = eomYm(ym);
    const ing = this.sum((x) => x.tipo === "Ingreso" && x.fecha >= d && x.fecha <= h)
      - this.sum((x) => x.tipo === "Ingreso" && x.cat === "Sin categorizar" && x.fecha >= d && x.fecha <= h)
      - this.sum((x) => x.cuenta === "Cobee" && x.fecha >= d && x.fecha <= h);
    const H = this.gastoCat(EXCL, d, h);
    const gas = -this.sum((x) => !NO_GASTO.has(x.tipo) && x.fecha >= d && x.fecha <= h)
      + this.sum((x) => x.cat === "Sin categorizar" && !NO_GASTO.has(x.tipo) && x.fecha >= d && x.fecha <= h) - H;
    return { ym, ingresos: ing, gastos: gas, resultado: ing - gas, ahorro: ing ? (ing - gas) / ing : 0, entradaAmort: H, resultadoCaja: ing - gas - H };
  };
  P.evolucionAnio = function (year) {
    const rows = []; let prev = this.saldoTotal(ymd(year - 1, 12, 31));
    for (let m = 1; m <= 12; m++) {
      const ym = `${year}-${pad(m)}`, r = this.mes(ym);
      r.saldo = this.saldoTotal(eomYm(ym)); r.dif = r2(r.saldo - prev - r.resultadoCaja); prev = r.saldo; rows.push(r);
    }
    return rows;
  };
  P.primerMes = function () { return ymOf(this.datos[0].fecha); };
  P.ultimoMes = function () { return ymOf(this.datos[this.datos.length - 1].fecha); };

  /* ---------- categorías, evolutivos ---------- */
  P.categoriasGasto = function () { return this.listas.filter((l) => ["Fijo", "Variable", "Casa"].includes(l.grupo) && !EXCL.includes(l.cat)); };
  P.topGasto = function (desde, hasta, n) {
    return this.categoriasGasto().map((l) => ({ cat: l.cat, grupo: l.grupo, valor: this.gastoCat(l.cat, desde, hasta) }))
      .filter((x) => x.valor > 0).sort((a, b) => b.valor - a.valor).slice(0, n || 10);
  };
  // serie mensual de ingresos o gastos, filtrando por "todos" | grupo | categoría
  P.serieFlujo = function (tipo, filtro, desdeYm, hastaYm) {
    const meses = monthsBetween(desdeYm, hastaYm);
    let acc = 0;
    return meses.map((ym) => {
      const d = ym + "-01", h = eomYm(ym);
      let v;
      if (tipo === "ingresos") {
        if (!filtro || filtro === "Todos") v = this.mes(ym).ingresos;
        else v = this.ingresoCat(filtro, d, h);
      } else {
        if (!filtro || filtro === "Todos") v = this.mes(ym).gastos;
        else if (["Fijo", "Variable", "Casa"].includes(filtro)) {
          const cats = this.categoriasGasto().filter((l) => l.grupo === filtro).map((l) => l.cat);
          v = this.gastoCat(cats, d, h);
        } else v = this.gastoCat(filtro, d, h);
      }
      acc += v; return { ym, valor: v, acum: acc };
    });
  };

  /* ---------- inversiones ---------- */
  P.inversiones = function (ym) {
    const S = this.invSeries(); const filas = []; let ultimoGlobal = null;
    for (const n of Object.keys(S)) {
      const m = S[n].meta, e = this.invEstado(n, ym), est = this.invClasifica(m, ym);
      if (e.ultimoValorMes && (!ultimoGlobal || e.ultimoValorMes > ultimoGlobal)) ultimoGlobal = e.ultimoValorMes;
      const ben = est === "cerrada" ? -e.neto + e.valor : e.valor - e.neto;
      filas.push({ nombre: n, tipo: m.tipo, plataforma: m.plataforma, cuenta: m.cuenta, inicio: m.inicio, fin: m.fin, estado: est, ...e,
        beneficio: r2(ben), rentab: e.bruto > 0 ? ben / e.bruto : null,
        aviso: est === "activa" && (!e.ultimoValorMes || e.ultimoValorMes < ym) ? e.ultimoValorMes : null });
    }
    const act = filas.filter((f) => f.estado === "activa"), cer = filas.filter((f) => f.estado === "cerrada");
    const s = (a, k) => r2(a.reduce((t, x) => t + x[k], 0));
    return {
      ym, filas, activas: act, cerradas: cer, ultimoValorGlobal: ultimoGlobal,
      kpi: { capital: s(act, "neto"), valor: s(act, "valor"), latente: r2(s(act, "valor") - s(act, "neto")), total: r2(s(act, "valor") - s(act, "neto") + s(cer, "beneficio")), pendiente: s(act, "pendiente") },
    };
  };
  P.reparto = function (ym, por) { // % por inversión o por tipo, sobre valor actual de activas
    const inv = this.inversiones(ym).activas.filter((f) => f.valor > 0); const m = {};
    for (const f of inv) { const k = por === "tipo" ? f.tipo : f.nombre; m[k] = (m[k] || 0) + f.valor; }
    const tot = Object.values(m).reduce((a, b) => a + b, 0);
    return Object.entries(m).map(([k, v]) => ({ etiqueta: k, valor: r2(v), pct: tot ? v / tot : 0 })).sort((a, b) => b.valor - a.valor);
  };
  P.serieInversiones = function (desdeYm, hastaYm) {
    return monthsBetween(desdeYm, hastaYm).map((ym) => {
      const k = this.inversiones(ym).kpi; return { ym, valor: k.valor, aportado: k.capital, beneficio: k.latente };
    });
  };

  /* ---------- casa ---------- */
  P.casa = function (desde, hasta, ref) { // ref: fecha para capital pendiente/valor (por defecto = hasta)
    ref = ref || hasta;
    const h = this.db.hipoteca; const g = (c) => this.gastoCat(c, desde, hasta);
    const ingresos = this.ingresoCat("Alquiler casa", desde, hasta);
    const oper = OPER.map((c) => ({ cat: c, valor: g(c) }));
    const operT = oper.reduce((s, x) => s + x.valor, 0);
    const fin = [{ cat: "Casa - Intereses", valor: g("Casa - Intereses") }, { cat: "Casa - Amortización", valor: g("Casa - Amortización") }];
    const finT = fin.reduce((s, x) => s + x.valor, 0);
    const resultado = ingresos - operT - finT;
    const ini = COMPRA.map((c) => ({ cat: c, valor: this.gastoCat(c, "0000-01-01", "9999-12-31") }));
    const iniT = ini.reduce((s, x) => s + x.valor, 0);
    const cap = this.capitalPendiente(ref), valor = this.valorVivienda(ref);
    const pagado = h.precio - cap;
    return {
      ingresos, oper, operT, fin, finT, resultado, ini, iniT, capital: cap, valor, precio: h.precio,
      pagado, pctPagado: h.precio ? pagado / h.precio : 0, equity: valor - cap, rentab: iniT ? resultado / iniT : 0,
      entradaPagada: ini[0].valor, amortAcum: this.gastoCat("Casa - Amortización", "0000-01-01", hasta),
    };
  };
  P.serieCasa = function (desdeYm, hastaYm) {
    return monthsBetween(desdeYm, hastaYm).map((ym) => {
      const d = ym + "-01", h = eomYm(ym);
      const ing = this.ingresoCat("Alquiler casa", d, h);
      const gas = this.gastoCat(OPER.concat(["Casa - Intereses", "Casa - Amortización"]), d, h);
      return { ym, ingresos: ing, gastos: gas };
    });
  };

  const api = { Engine, MESES, eomYm, addMonths, monthsBetween, r2, ymOf, ymd, eom, COMPRA, OPER, EXCL, CASA_LINES };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.FinEngine = api;
})(typeof window !== "undefined" ? window : globalThis);
