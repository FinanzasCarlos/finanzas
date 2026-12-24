/* Motor de cálculo de Finanzas: replica la lógica del Excel (Resumen, Inversiones, Hipoteca). */
(function (root) {
  "use strict";
  const MESES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
  const NO_GASTO = new Set(["Ingreso", "Traspaso", "Agrupado"]);
  /* Roles de categoría (lo que el motor necesita saber de cada categoría). Se guardan en listas[].rol;
     para datos antiguos se deducen del nombre. Roles: entrada, amort, intereses, compra (gastos iniciales),
     oper (gasto operativo del inmueble), alquiler (ingreso de inmueble), ingresoTarjeta (ingreso automático de la tarjeta sin saldo). */
  const ROL_NOMBRE = { "Casa - Entrada inicial": "entrada", "Casa - Amortización": "amort", "Casa - Intereses": "intereses", "Casa - ITP": "compra", "Casa - Notaría": "compra", "Casa - Registro": "compra", "Casa - Gestoría": "compra", "Casa - Tasación": "compra", "Casa - Comisión agencia": "compra", "Casa - Reforma": "compra", "Alquiler casa": "alquiler", "Ingreso Cobee": "ingresoTarjeta" };
  const LINEA_NOMBRE = { "Casa - Comunidad": "Comunidad", "Casa - IBI y Basuras": "IBI y basuras", "Casa - Seguro de hogar": "Seguro de hogar", "Casa - Seguro de vida": "Seguro de vida", "Casa - Luz": "Suministros (luz y agua)", "Casa - Agua": "Suministros (luz y agua)", "Casa - Mantenimiento": "Mantenimiento", "Casa - Gestiones": "Gestiones", "Casa - Intereses": "Intereses hipoteca" };
  const rolDe = (l) => l.rol || ROL_NOMBRE[l.cat] || (l.grupo === "Casa" ? "oper" : null);
  const lineaDe = (l) => l.linea || LINEA_NOMBRE[l.cat] || l.cat.replace(/^Casa - /, "");
  const TIPO_TARJETA = "Tarjeta sin saldo";

  /* Datos antiguos → estructura con inmuebles. No toca la base: solo en memoria hasta que el usuario edite. */
  function normalizar(db) {
    if (!Array.isArray(db.inmuebles)) {
      db.inmuebles = db.hipoteca && db.hipoteca.compra ? [{ id: 1, nombre: "Mi vivienda", compra: db.hipoteca.compra, precio: db.hipoteca.precio, valorMercado: db.hipoteca.valorMercado, hipoteca: { capital: db.hipoteca.capital, plazo: db.hipoteca.plazo, cuotas: db.hipoteca.cuotas } }] : [];
    }
    if (!Array.isArray(db.pendientes)) db.pendientes = undefined;
    db.invMeta = db.invMeta || []; db.invAport = db.invAport || []; db.invValor = db.invValor || []; db.listas = db.listas || []; db.cuentas = db.cuentas || [];
    return db;
  }
  /* Cuadro de cuotas (sistema francés, cuota constante). inicio = fecha de la primera cuota (AAAA-MM-DD). */
  function calcCuotas(capital, interesAnual, plazoAnios, inicio) {
    const n = Math.round(plazoAnios * 12), i = interesAnual / 100 / 12;
    const cuota = i ? capital * i / (1 - Math.pow(1 + i, -n)) : capital / n; const out = []; let pend = capital;
    let [y, m, d] = inicio.split("-").map(Number); d = Math.min(d || 1, 28);
    for (let k = 1; k <= n; k++) {
      const ym = (y * 12 + (m - 1)) + (k - 1), yy = Math.floor(ym / 12), mm = (ym % 12) + 1, int = pend * i, am = Math.min(pend, cuota - int); pend = Math.max(0, pend - am);
      out.push({ fecha: `${yy}-${String(mm).padStart(2, "0")}-${String(d).padStart(2, "0")}`, mes: k, cuota, interes: int, amort: am, pendiente: k === n ? 0 : pend });
    }
    return out;
  }

  const r2 = (x) => Math.round((x + Number.EPSILON) * 100) / 100;
  const pad = (n) => String(n).padStart(2, "0");
  const ymd = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
  const eom = (y, m) => ymd(y, m, new Date(Date.UTC(y, m, 0)).getUTCDate()); // m 1..12
  const ymOf = (iso) => iso.slice(0, 7);
  const addMonths = (ym, k) => { let [y, m] = ym.split("-").map(Number); m += k; y += Math.floor((m - 1) / 12); m = ((m - 1) % 12 + 12) % 12 + 1; return `${y}-${pad(m)}`; };
  const monthsBetween = (a, b) => { const out = []; for (let x = a; x <= b; x = addMonths(x, 1)) out.push(x); return out; };
  const eomYm = (ym) => { const [y, m] = ym.split("-").map(Number); return eom(y, m); };

  function Engine(db) {
    normalizar(db); this.db = db;
    this.datos = db.datos.slice().sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : a.id - b.id));
    this.cuentas = db.cuentas;
    this.noSuma = new Set(db.cuentas.filter((c) => !c.suma).map((c) => c.cuenta));
    this.listas = db.listas;
    this.inmuebles = db.inmuebles; this.inmDef = this.inmuebles.length ? this.inmuebles[0].id : null;
    const rl = (r) => this.listas.filter((l) => rolDe(l) === r);
    this.ROL = {}; this.listas.forEach((l) => { this.ROL[l.cat] = rolDe(l); });
    this.ENTRADA = rl("entrada").map((l) => l.cat); this.AMORT = rl("amort").map((l) => l.cat); this.INTERESES = rl("intereses").map((l) => l.cat);
    this.EXCL = this.ENTRADA.concat(this.AMORT);
    this.COMPRA = this.ENTRADA.concat(rl("compra").map((l) => l.cat)); this.GASTOS_INI = rl("compra").map((l) => l.cat);
    this.OPER = rl("oper").map((l) => l.cat); this.ALQ = rl("alquiler").map((l) => l.cat);
    const lineas = []; const addL = (l) => { const k = lineaDe(l); const x = lineas.find((y) => y[0] === k); if (x) x[1].push(l.cat); else lineas.push([k, [l.cat]]); };
    rl("oper").forEach(addL); rl("intereses").forEach(addL);
    this.CASA_LINES = lineas.concat(this.GASTOS_INI.length ? [["Gastos iniciales de compra", this.GASTOS_INI]] : []);
    this.tarj = new Set(db.cuentas.filter((c) => c.tipo === TIPO_TARJETA).map((c) => c.cuenta));
    this.compraFecha = this.inmuebles.length ? this.inmuebles.map((x) => x.compra).sort()[0] : "9999-12-31";
  }
  const P = Engine.prototype;

  /* ---------- sumas básicas ---------- */
  P.sum = function (pred) { let s = 0; for (const d of this.datos) if (pred(d)) s += d.importe; return s; };
  P.inmDe = function (d) { return d.inmueble || this.inmDef; };
  P.gastoCat = function (cats, desde, hasta, inm) { // positivo = gasto (inm: solo de ese inmueble)
    const set = new Set(Array.isArray(cats) ? cats : [cats]);
    return -this.sum((d) => set.has(d.cat) && !NO_GASTO.has(d.tipo) && d.fecha >= desde && d.fecha <= hasta && (!inm || this.inmDe(d) === inm));
  };
  P.ingresoCat = function (cat, desde, hasta, inm) {
    if (this.ROL[cat] === "ingresoTarjeta") return -this.sum((d) => this.tarj.has(d.cuenta) && d.fecha >= desde && d.fecha <= hasta);
    return this.sum((d) => d.cat === cat && d.tipo === "Ingreso" && d.fecha >= desde && d.fecha <= hasta && (!inm || this.inmDe(d) === inm));
  };
  P.ingresoCats = function (cats, desde, hasta, inm) { return cats.reduce((s, c) => s + this.ingresoCat(c, desde, hasta, inm), 0); };
  P.inmueblesSel = function (inm) { return inm ? this.inmuebles.filter((x) => x.id === inm) : this.inmuebles; };

  /* ---------- saldos ---------- */
  P.saldoCuenta = function (cuenta, hasta) {
    const c = this.cuentas.find((x) => x.cuenta === cuenta);
    let s = this.sum((d) => d.cuenta === cuenta && d.fecha <= hasta) + (c ? c.inicial : 0);
    const f = this.db.fianza;
    if (f && f.importe && cuenta === (f.cuenta || "Imagin Ahorro") && f.desde && hasta >= f.desde) s -= f.importe;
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
    const cerrada = (m.estado === "Cerrada" || m.estado === "Vendida") && m.fin && m.fin <= fin;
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
  P.capitalPendiente = function (hasta, inm) {
    let tot = 0;
    for (const x of this.inmueblesSel(inm)) {
      const h = x.hipoteca; if (!h || hasta < x.compra) continue;
      let cap = h.capital; for (const c of h.cuotas) { if (c.fecha <= hasta) cap = c.pendiente; else break; } tot += cap;
    }
    return tot;
  };
  P.valorInmInfo = function (x, hasta) { // valor del inmueble a una fecha: último valor de cierre de mes apuntado hasta ese mes
    if (hasta < x.compra) return { valor: 0, mes: null, origen: "antes" };
    const v = (x.valores || []).slice().sort((p, q) => (p.mes < q.mes ? -1 : 1));
    if (!v.length) return { valor: x.valorMercado || 0, mes: null, origen: "actual" };
    const ym = hasta.slice(0, 7); let r = null; for (const p of v) if (p.mes <= ym) r = p;
    return r ? { valor: r.valor, mes: r.mes, origen: "serie" } : { valor: x.precio || 0, mes: null, origen: "compra" };
  };
  P.valorInm = function (x, hasta) { return this.valorInmInfo(x, hasta).valor; };
  P.valorVivienda = function (hasta, inm) { return this.inmueblesSel(inm).reduce((s, x) => s + this.valorInm(x, hasta), 0); };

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
    const entrada = this.gastoCat(this.ENTRADA, "0000-01-01", hasta);
    const amort = this.gastoCat(this.AMORT, "0000-01-01", hasta);
    /* Coste de la vivienda: lo registrado como entrada + amortización de cada inmueble; si no hay movimientos, lo pagado según su ficha (precio − capital pendiente). */
    let casaCoste = 0;
    if (!this.inmuebles.length) casaCoste = entrada + amort;
    for (const x of this.inmuebles) {
      const mv = this.gastoCat(this.ENTRADA.concat(this.AMORT), "0000-01-01", hasta, x.id);
      casaCoste += mv > 0.005 ? mv : (hasta >= x.compra ? (x.precio || 0) - this.capitalPendiente(hasta, x.id) : 0);
    }
    const valor = this.valorVivienda(hasta), capital = this.capitalPendiente(hasta);
    return {
      bancos, invs, saldoCuentas, saldoInv, saldo, actualizado, plusvalia: r2(actualizado - saldo),
      casa: { entrada: r2(entrada), amort: r2(amort), coste: r2(casaCoste), valor, capital: r2(capital), equity: r2(valor - capital) },
      opcion1: r2(actualizado + casaCoste), coste: r2(saldo + casaCoste), opcion2: r2(actualizado + valor - capital),
      liquido: tot(bancos, "saldo"), invertido: tot(invs, "actualizado"),
    };
  };
  P.serieSaldo = function (desdeYm, hastaYm) {
    return monthsBetween(desdeYm, hastaYm).map((ym) => {
      const sp = this.saldoPatrimonio(eomYm(ym));
      return { ym, saldo: sp.saldo, actualizado: sp.actualizado, opcion1: sp.opcion1, coste: sp.coste, opcion2: sp.opcion2, liquido: sp.liquido, invertido: sp.invertido, casa: sp.casa.coste };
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
  /* Gastos de casa del periodo, de todos los inmuebles o de uno (inm). El presupuesto de cada categoría es por inmueble
     (l.presupuesto) salvo que l.presInm[id] lo cambie para ese inmueble. */
  P.casaPeriodo = function (desde, hasta, inm, meses) {
    meses = meses || ((Number(hasta.slice(0, 4)) - Number(desde.slice(0, 4))) * 12 + Number(hasta.slice(5, 7)) - Number(desde.slice(5, 7)) + 1);
    const sel = this.inmueblesSel(inm).filter((x) => hasta >= x.compra);
    const preCat = (c) => { const l = this.listas.find((x) => x.cat === c); if (!l) return 0; return sel.reduce((s, x) => s + this.presupuesto(l.presInm && l.presInm[x.id] != null ? Object.assign({}, l, { presupuesto: l.presInm[x.id] }) : l, desde, hasta, meses), 0); };
    const casa = this.CASA_LINES.map(([label, cats]) => ({ cat: label, cats, presupuesto: cats.reduce((s, c) => s + preCat(c), 0), real: this.gastoCat(cats, desde, hasta, inm) }));
    const memo = this.EXCL.map((c) => ({ cat: c, presupuesto: preCat(c), real: this.gastoCat(c, desde, hasta, inm) }));
    return { casa, memo, tot: casa.reduce((s, x) => s + x.real, 0), pre: casa.reduce((s, x) => s + x.presupuesto, 0) };
  };

  P.periodo = function (desde, hasta) {
    const meses = (Number(hasta.slice(0, 4)) - Number(desde.slice(0, 4))) * 12 + Number(hasta.slice(5, 7)) - Number(desde.slice(5, 7)) + 1;
    const pre = (l) => this.presupuesto(l, desde, hasta, meses);
    const ingresos = this.listas.filter((l) => l.grupo === "Ingreso").map((l) => ({ cat: l.cat, presupuesto: pre(l), real: this.ingresoCat(l.cat, desde, hasta) }));
    const mk = (grupo) => this.listas.filter((l) => l.grupo === grupo).map((l) => ({ cat: l.cat, presupuesto: pre(l), real: this.gastoCat(l.cat, desde, hasta) }));
    const fijos = mk("Fijo"), variables = mk("Variable");
    const cp = this.casaPeriodo(desde, hasta, null, meses), casa = cp.casa, memo = cp.memo;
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
      - this.sum((x) => this.tarj.has(x.cuenta) && x.fecha >= d && x.fecha <= h);
    const H = this.gastoCat(this.EXCL, d, h);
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
  P.primerMes = function () { return this.datos.length ? ymOf(this.datos[0].fecha) : new Date().toISOString().slice(0, 7); };
  P.ultimoMes = function () { return this.datos.length ? ymOf(this.datos[this.datos.length - 1].fecha) : new Date().toISOString().slice(0, 7); };
  /* módulos: qué apartados tienen datos */
  P.tieneInversiones = function () { return this.db.invMeta.length > 0; };
  P.tieneInmuebles = function () { return this.inmuebles.length > 0; };
  P.tieneHipotecas = function () { return this.inmuebles.some((x) => x.hipoteca); };
  P.tieneTarjeta = function () { return this.tarj.size > 0; };

  /* ---------- categorías, evolutivos ---------- */
  P.categoriasGasto = function () { return this.listas.filter((l) => ["Fijo", "Variable", "Casa"].includes(l.grupo) && !this.EXCL.includes(l.cat)); };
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
  P.casa = function (desde, hasta, ref, inm) { // ref: fecha para capital pendiente/valor; inm: id de inmueble (vacío = todos)
    ref = ref || hasta;
    const g = (c) => this.gastoCat(c, desde, hasta, inm);
    const ingresos = this.ingresoCats(this.ALQ, desde, hasta, inm);
    const oper = this.OPER.map((c) => ({ cat: c, valor: g(c) }));
    const operT = oper.reduce((s, x) => s + x.valor, 0);
    const fin = this.INTERESES.concat(this.AMORT).map((c) => ({ cat: c, valor: g(c) }));
    const finT = fin.reduce((s, x) => s + x.valor, 0);
    const resultado = ingresos - operT - finT;
    const selI = this.inmueblesSel(inm), idsH = new Set(selI.filter((x) => x.hipoteca).map((x) => x.id)), haySinHip = selI.some((x) => !x.hipoteca);
    // la «entrada» de un inmueble sin hipoteca no se cuenta por movimientos: se usa el precio pagado
    const ini = this.COMPRA.map((c) => ({ cat: c, valor: this.ROL[c] === "entrada" && haySinHip ? -this.sum((d) => d.cat === c && !NO_GASTO.has(d.tipo) && idsH.has(this.inmDe(d))) : this.gastoCat(c, "0000-01-01", "9999-12-31", inm) }));
    const iniExtra = selI.filter((x) => !x.hipoteca && ref >= x.compra).reduce((s, x) => s + (x.precio || 0), 0);
    const iniT = ini.reduce((s, x) => s + x.valor, 0) + iniExtra;
    const cap = this.capitalPendiente(ref, inm), valor = this.valorVivienda(ref, inm);
    const sel = this.inmueblesSel(inm).filter((x) => ref >= x.compra), precio = sel.reduce((s, x) => s + (x.precio || 0), 0);
    const pagado = precio - cap;
    return {
      ingresos, oper, operT, fin, finT, resultado, ini, iniExtra, iniT, capital: cap, valor, precio,
      pagado, pctPagado: precio ? pagado / precio : 0, equity: valor - cap, rentab: iniT ? resultado / iniT : 0,
      entradaPagada: this.ENTRADA.length ? ini[0].valor : 0, amortAcum: this.gastoCat(this.AMORT, "0000-01-01", hasta, inm),
    };
  };
  P.serieCasa = function (desdeYm, hastaYm, inm) {
    return monthsBetween(desdeYm, hastaYm).map((ym) => {
      const d = ym + "-01", h = eomYm(ym);
      const ing = this.ingresoCats(this.ALQ, d, h, inm);
      const gas = this.gastoCat(this.OPER.concat(this.INTERESES, this.AMORT), d, h, inm);
      return { ym, ingresos: ing, gastos: gas };
    });
  };

  const api = { Engine, MESES, eomYm, addMonths, monthsBetween, r2, ymOf, ymd, eom, normalizar, calcCuotas, rolDe, lineaDe, TIPO_TARJETA };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.FinEngine = api;
})(typeof window !== "undefined" ? window : globalThis);
