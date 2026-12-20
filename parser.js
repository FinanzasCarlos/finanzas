/* Intérprete de frases (dictadas o escritas) -> filas de Datos. Sin IA externa: usa tu histórico. */
(function (root) {
  "use strict";
  const MES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
  const DIAS = ["domingo", "lunes", "martes", "miercoles", "jueves", "viernes", "sabado"];
  const STOP = new Set(("a al con de del el en la las lo los un una y o por para que me mi mis he hemos han ha se le les su sus es son fue pague pagado pago pagamos gaste gastado gasto compre comprado compra " +
    "euros euro eur hoy ayer anteayer dia mes desde hacia cuenta tarjeta ya como mas muy esto eso este esa esos").split(" "));
  const pad = (n) => String(n).padStart(2, "0");
  const r2 = (x) => Math.round((x + Number.EPSILON) * 100) / 100;

  function norm(s) { // misma longitud que el original: minúsculas y sin tildes
    let o = ""; s = String(s || "").normalize("NFC");
    for (let i = 0; i < s.length; i++) { const d = s[i].normalize("NFD")[0] || s[i]; o += d.toLowerCase(); }
    return o;
  }
  const addDays = (iso, k) => { const d = new Date(iso + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + k); return d.toISOString().slice(0, 10); };
  const daysIn = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
  const ymNum = (iso) => Number(iso.slice(0, 4)) * 12 + Number(iso.slice(5, 7)) - 1;
  const fromYmNum = (n) => ({ y: Math.floor(n / 12), m: (n % 12) + 1 });
  const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

  function tokens(s) {
    const MESSET = new Set(MES);
    return norm(s).replace(/[^a-z0-9&]+/g, " ").split(" ").filter((t) => t && !STOP.has(t) && !MESSET.has(t) && !/^\d+$/.test(t) && !/^\d+[.,]\d+$/.test(t));
  }

  /* ---------- índice del histórico ---------- */
  function buildIndex(datos) {
    const docs = [], df = new Map();
    for (const r of datos) {
      if (!r.concepto || r.cuenta === "(ajuste)" || r.concepto.startsWith("Ajuste")) continue;
      if (!["Gasto", "Ingreso", "Reembolso", "Traspaso"].includes(r.tipo)) continue;
      const t = new Set(tokens(r.concepto)); if (!t.size) continue;
      docs.push({ r, t }); for (const x of t) df.set(x, (df.get(x) || 0) + 1);
    }
    const N = docs.length, idf = (x) => Math.log((N + 1) / ((df.get(x) || 0) + 1)) + 1;
    for (const d of docs) { let s = 0; for (const x of d.t) s += idf(x) ** 2; d.n = Math.sqrt(s); }
    function best(qTokens, filter, k) {
      const q = new Set(qTokens); if (!q.size) return [];
      let qn = 0; for (const x of q) qn += idf(x) ** 2; qn = Math.sqrt(qn);
      const out = [];
      for (const d of docs) {
        if (filter && !filter(d.r)) continue;
        let dot = 0; for (const x of q) if (d.t.has(x)) dot += idf(x) ** 2;
        if (dot > 0) { const cos = dot / (qn * d.n), cov = dot / (qn * qn); out.push({ r: d.r, cos, score: 0.5 * cos + 0.5 * cov }); }
      }
      out.sort((a, b) => b.score - a.score || b.r.id - a.r.id);
      return out.slice(0, k || 5);
    }
    return { best, docs };
  }

  /* ---------- fecha ---------- */
  function parseFecha(n, hoy) {
    let m, span = null, fecha = hoy;
    if ((m = n.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/))) {
      const y = m[3] ? (m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3])) : Number(hoy.slice(0, 4));
      fecha = `${y}-${pad(m[2])}-${pad(m[1])}`; span = [m.index, m.index + m[0].length];
    } else if ((m = n.match(new RegExp("\\b(\\d{1,2})\\s+(?:de\\s+)?(" + MES.join("|") + ")(?:\\s+(?:de\\s+|del\\s+)?(\\d{4}|\\d\\.\\d{3})(?!\\s*(?:euros?|eur\\b|\\u20ac)))?")))) {
      fecha = `${m[3] ? m[3].replace(".", "") : hoy.slice(0, 4)}-${pad(MES.indexOf(m[2]) + 1)}-${pad(m[1])}`; span = [m.index, m.index + m[0].length];
    } else if ((m = n.match(/\bantes de ayer\b|\banteayer\b/))) { fecha = addDays(hoy, -2); span = [m.index, m.index + m[0].length]; }
    else if ((m = n.match(/\bayer\b/))) { fecha = addDays(hoy, -1); span = [m.index, m.index + m[0].length]; }
    else if ((m = n.match(/\bhoy\b/))) { fecha = hoy; span = [m.index, m.index + m[0].length]; }
    else if ((m = n.match(new RegExp("\\b(?:el )?(" + DIAS.slice(1).concat(DIAS[0]).join("|") + ")(?: pasado)?\\b")))) {
      const want = DIAS.indexOf(m[1]); let d = new Date(hoy + "T12:00:00Z").getUTCDay(), back = (d - want + 7) % 7 || 7;
      fecha = addDays(hoy, -back); span = [m.index, m.index + m[0].length];
    } else if ((m = n.match(/\bel (?:dia )?(\d{1,2})\b(?! de| euro|\s*[.,]\d| ?\u20ac)/))) {
      let y = Number(hoy.slice(0, 4)), mo = Number(hoy.slice(5, 7)); const day = Number(m[1]);
      if (day >= 1 && day <= 31) {
        if (`${y}-${pad(mo)}-${pad(day)}` > hoy) { mo--; if (mo < 1) { mo = 12; y--; } }
        fecha = `${y}-${pad(mo)}-${pad(Math.min(day, daysIn(y, mo)))}`; span = [m.index, m.index + m[0].length];
      }
    }
    return { fecha, span };
  }

  /* ---------- importes ---------- */
  function toNum(s) {
    s = String(s);
    if (s.includes(".") && s.includes(",")) return Number(s.replace(/\./g, "").replace(",", "."));
    if (s.includes(",")) return Number(s.replace(",", "."));
    if (/^\d{1,3}(\.\d{3})+$/.test(s)) return Number(s.replace(/\./g, ""));
    return Number(s);
  }
  function parseImportes(n) {
    const out = [], re = /(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)(?:\s*con\s*(\d{1,2})\b)?(\s*(?:euros?|eur\b|\u20ac))?/g; let m;
    while ((m = re.exec(n))) {
      let v = toNum(m[1]); if (m[2] && !/[.,]/.test(m[1])) v = Number(m[1] + "." + m[2].padStart(2, "0"));
      out.push({ v, euro: !!m[3], start: m.index, end: m.index + m[0].length });
    }
    return out;
  }

  /* ---------- cuentas e inversiones ---------- */
  function findCuentas(n, cuentas) {
    const aliases = [];
    for (const c of cuentas) {
      if (c.cuenta === "(ajuste)") continue;
      const nm = norm(c.cuenta); aliases.push([nm, c.cuenta]);
      if (c.cuenta === "Imagin 1") aliases.push(["imagin", "Imagin 1"]);
      if (c.cuenta === "Trade Republic") aliases.push(["trade", "Trade Republic"]);
      if (c.cuenta === "CaixaBank Inversiones") aliases.push(["caixabank", "CaixaBank Inversiones"], ["caixa", "CaixaBank Inversiones"]);
    }
    aliases.sort((a, b) => b[0].length - a[0].length);
    const taken = [], out = [];
    for (const [al, name] of aliases) {
      const re = new RegExp("(^|[^a-z0-9])(" + esc(al) + ")(?![a-z0-9])", "g"); let m;
      while ((m = re.exec(n))) {
        const s = m.index + m[1].length, e = s + al.length;
        if (taken.some(([a, b]) => s < b && e > a)) continue;
        taken.push([s, e]);
        let cuenta = name;
        if (name === "Imagin 1" && /ahorro/.test(n.slice(e, e + 9))) { cuenta = "Imagin Ahorro"; taken[taken.length - 1][1] = e + 9; }
        if (name === "Trade Republic" && /^\s*inversion/.test(n.slice(e, e + 14))) cuenta = "Trade Republic Inversiones";
        out.push({ cuenta, start: s, end: taken[taken.length - 1][1] });
      }
    }
    return out.sort((a, b) => a.start - b.start);
  }
  function findInv(n, metas, cuentasMencionadas) {
    const PLAT = ["trade republic", "revolut", "myinvestor", "caixabank", "bit2me", "abanca"];
    const found = [];
    for (const m of metas) {
      const full = norm(m.nombre), plat = norm(m.plataforma || "");
      let base = full.replace(/\s+tr$/, "").replace(new RegExp("\\s*" + esc(plat) + "$"), "").trim();
      const cands = [...new Set([full, full.replace(/\s+tr$/, ""), base].filter((x) => x.length >= 3))];
      for (const al of cands) {
        const rx = al.split("").map((ch) => (/[a-z0-9]/.test(ch) ? ch : "[^a-z0-9]*")).join("[^a-z0-9]*").replace(/(\[\^a-z0-9\]\*){2,}/g, "[^a-z0-9]*");
        const re = new RegExp("(^|[^a-z0-9])(" + rx + ")(?![a-z0-9])"); const mm = re.exec(n);
        if (mm) { found.push({ meta: m, start: mm.index + mm[1].length, end: mm.index + mm[1].length + mm[2].length, len: al.length }); break; }
      }
    }
    if (!found.length) return null;
    found.sort((a, b) => b.len - a.len);
    const top = found[0], same = found.filter((f) => f.start === top.start && f.end === top.end || (f.start < top.end && f.end > top.start));
    let pick = same, ambiguo = false;
    if (same.length > 1) {
      const sc = same.map((f) => {
        const p = norm(f.meta.plataforma || ""), c = norm(f.meta.cuenta || "");
        let s = (f.meta.estado === "Activa" ? 1 : 0) + (f.len);
        if (p && n.includes(p) && PLAT.includes(p)) s += 50;
        if (cuentasMencionadas.some((a) => norm(a.cuenta) === c)) s += 50;
        if (/\btr\b/.test(n) && /\btr$/.test(norm(f.meta.nombre))) s += 30;
        return { f, s };
      }).sort((a, b) => b.s - a.s);
      pick = [sc[0].f]; ambiguo = sc.length > 1 && sc[0].s - sc[1].s < 20;
    }
    const f = pick[0]; return { meta: f.meta, start: Math.min(...same.map((x) => x.start)), end: Math.max(...same.map((x) => x.end)), ambiguo };
  }

  /* ---------- plantillas de concepto con mes ---------- */
  const MESRX = new RegExp("(\\()?\\b(" + MES.join("|") + ")(\\s+de)?\\s+(\\d{4})\\b(\\))?", "i");
  function shiftConcepto(tpl, fechaTpl, fechaNueva, mesExplicito) {
    const m = tpl.match(MESRX); if (!m) return tpl;
    const cm = MES.indexOf(m[2].toLowerCase()), cy = Number(m[4]);
    let target;
    if (mesExplicito != null) target = mesExplicito; else target = ymNum(fechaNueva) + ((cy * 12 + cm) - ymNum(fechaTpl));
    const { y, m: mo } = fromYmNum(target);
    let name = MES[mo - 1]; if (m[2][0] === m[2][0].toUpperCase()) name = cap(name);
    const rep = (m[1] || "") + name + (m[3] || "") + " " + y + (m[5] || "");
    return tpl.replace(MESRX, rep);
  }
  const mesExplicito = (n, hoy) => { const m = n.match(new RegExp("\\b(?:de |en |del |mes de |correspondiente a )?(" + MES.join("|") + ")(?: de (\\d{4})| (\\d{4}))?\\b")); return m ? { m: MES.indexOf(m[1]), y: Number(m[2] || m[3] || 0) } : null; };

  /* ---------- interpretación ---------- */
  function interpretar(texto, ctx) {
    const hoy = ctx.hoy, datos = ctx.datos, cuentas = ctx.cuentas, metas = ctx.invMeta || [];
    const idx = buildIndex(datos), cats = new Set(ctx.listas.map((l) => l.cat));
    const filas = [], avisos = [], invAport = [], invValor = [];
    const TARJ = (cuentas || []).filter((c) => c.tipo === "Tarjeta sin saldo").map((c) => c.cuenta), esT = (nm) => TARJ.includes(nm), T0 = TARJ[0] || "", tarjN = TARJ.map((t) => norm(t));
    const MESK = T0 ? "mes " + norm(T0).replace(/[.*+?^${}()|[\]\\]/g, "\\$&") : "", mesAlt = MESK ? "|" + MESK : "";
    const modoCuenta = (() => { const c = {}; datos.slice(-150).forEach((r) => { if (r.tipo === "Gasto" && !esT(r.cuenta)) c[r.cuenta] = (c[r.cuenta] || 0) + 1; }); return Object.entries(c).sort((a, b) => b[1] - a[1])[0]?.[0] || (cuentas.find((c) => c.tipo === "Banco") || {}).cuenta || ""; })();
    let tcount = 0;
    const FILL = new Set("quiero queria anadir apuntar anotar registrar poner meter apunta apuntame anade anota anotame pon ponme mete registra registrame nuevo nueva movimiento gasto ingreso tipo categoria concepto importe cuenta tarjeta esto es fue sido seria era este esta otro otra he hemos hoy ayer anteayer euros euro eur".split(" "));
    const catsMen = ctx.listas.filter((l) => l.rol !== "ingresoTarjeta" && !/^ingreso (cobee|tarjeta)/i.test(l.cat) && l.cat !== "Sin categorizar").map((l) => ({ l, name: norm(l.cat.replace(/^Casa - /, "")) })).filter((x) => x.name.length >= 4 && !/^otros?$/.test(x.name));
    function catMention(nn) {
      let best = null;
      for (const x of catsMen) {
        const m = new RegExp("(^|[^a-z0-9])(" + esc(x.name) + "s?)(?![a-z0-9])").exec(nn);
        if (m && (!best || x.name.length > best.len)) best = { l: x.l, start: m.index + m[1].length, end: m.index + m[1].length + m[2].length, len: x.name.length };
      }
      return best;
    }
    function matchCat(v) { // categoría dicha en voz alta -> categoría de Listas
      v = norm(v).trim(); if (!v) return null; let best = null;
      const vt = v.split(/\s+/).filter((w) => w.length > 2);
      for (const l of ctx.listas) {
        const full = norm(l.cat), short = norm(l.cat.replace(/^Casa - /, "")); let sc = 0;
        if (v === full || v === short) sc = 100; else if (full.includes(v) || short.includes(v) || v.includes(short)) sc = 50 + Math.min(v.length, short.length);
        else { const ct = short.split(/\s+/); const hit = vt.filter((w) => ct.some((c) => c.startsWith(w.slice(0, 5)) || w.startsWith(c.slice(0, 5)))).length; sc = vt.length ? (hit / Math.max(vt.length, ct.length)) * 40 : 0; }
        if (sc >= 20 && (!best || sc > best.sc)) best = { l, sc };
      }
      return best ? best.l : null;
    }
    function parseCampos(seg0, n0) {
      const re = new RegExp("\\b(concepto|categoria|tipo|cuenta|importe|fecha|mes cobee" + mesAlt + ")\\b\\s*[:,]?\\s*", "g"), marks = []; let m;
      while ((m = re.exec(n0))) marks.push({ k: m[1] === MESK ? "mes cobee" : m[1], s: m.index, e: m.index + m[0].length });
      if (!marks.some((x) => x.k === "concepto" || x.k === "categoria" || x.k === "tipo")) return null;
      const out = {}, cl = (t) => t.replace(/[\s,.;:]+$/, "").replace(/\s+y$/i, "").trim();
      marks.forEach((x, i) => { const end = i + 1 < marks.length ? marks[i + 1].s : seg0.length; out[x.k] = { n: cl(n0.slice(x.e, end)), o: cl(seg0.slice(x.e, end)), s: x.e, e: end }; });
      return out;
    }

    const pieces = String(texto || "").split(/(?<=[.!?;])\s+|\n+|\s+(?:y luego|y despues|y después|ademas|además|tambien|también)\s+/i).map((x) => x.trim()).filter(Boolean);
    const segs = []; let cur = "";
    pieces.forEach((p, i) => {
      cur = cur ? cur + " " + p : p;
      const nc = norm(cur), d0 = parseFecha(nc, hoy), rest = d0.span ? nc.slice(0, d0.span[0]) + " " + nc.slice(d0.span[1]) : nc;
      const nextKey = i + 1 < pieces.length && new RegExp("^(importe|concepto|categoria|tipo|cuenta|origen|destino|mes cobee" + mesAlt + ")\\b").test(norm(pieces[i + 1]));
      if (/\d/.test(rest) && !nextKey) { segs.push(cur); cur = ""; }
    });
    if (cur.trim()) { if (segs.length) segs[segs.length - 1] += " " + cur; }
    if (!segs.length) avisos.push("No he encontrado ningún importe en el texto. Escribe, por ejemplo: «ayer pagué 45,30 euros en Mercadona con Imagin».");

    function mk(o) {
      const f = Object.assign({ fecha: hoy, mesCobee: "", cuenta: "", tipo: "Gasto", cat: "", concepto: "", importe: 0, vinc: null, vincLocal: null, grupoKey: null, revisar: "", filaOrig: null, catAnt: "", _nota: "" }, o);
      f.importe = r2(f.importe); filas.push(f); return f;
    }
    const fmtEur = (v) => v.toFixed(2).replace(".", ",") + " €";

    for (const seg of segs) {
      const n = norm(seg), removed = [];
      const fd = parseFecha(n, hoy); if (fd.span) removed.push(fd.span);
      const nd = fd.span ? n.slice(0, fd.span[0]) + " ".repeat(fd.span[1] - fd.span[0]) + n.slice(fd.span[1]) : n;
      const st = parseCampos(seg, nd);
      if (st) ['concepto', 'categoria', 'fecha', 'mes cobee'].forEach((k) => { if (st[k]) removed.push([st[k].s, st[k].e]); });
      const cuAll = findCuentas(n, cuentas), seenC = new Set(), cu = cuAll.filter((c) => !seenC.has(c.cuenta) && seenC.add(c.cuenta));
      const valVerb0 = /\b(valor|vale|valen|cierre|valoracion|tengo|esta en|saldo)\b/.test(n);
      let inv = findInv(n, metas, cu); if (inv && inv.meta.estado === "Cerrada" && !valVerb0) inv = null;
      if (inv) removed.push([inv.start, inv.end]);
      // importes (sin los trozos ya consumidos)
      let nn = n.split("").map((ch, i) => (removed.some(([a, b]) => i >= a && i < b) || cuAll.some((c) => i >= c.start && i < c.end) ? " " : ch)).join("");
      const imps = parseImportes(nn).filter((x) => x.v > 0);
      if (!imps.length) { avisos.push(`«${seg}»: no veo el importe.`); continue; }
      const ik = nn.search(/\bimporte\b/), main = (ik >= 0 && imps.find((x) => x.start >= ik)) || imps.find((x) => x.euro) || imps[0];
      const importe = main.v; removed.push([main.start, main.end]);

      const reemb = /\b(me|nos)\s+(lo\s+|la\s+)?(devuelv|reembols|ha devuelto|han devuelto|devolvi|pag[ao]n? (?:su|la) parte)|\breembols|\bdevoluc|\bme (ha|han) devuelto|\bdevolvi/.test(n);
      const dietas = /dieta/.test(n);
      let gastoVerb = /\b(pague|pagado|pago|gaste|compre|compra|comi|cene|desayune|almorce|invite|adelante|me cobraron|cargo)\b/.test(n) || (reemb && /\b(cena|comida|almuerzo|desayuno|pedido)/.test(n)) || (reemb && /\bme (lo |la )?(devuelve|devuelven|devolvera|devolveran)\b/.test(n));
      if (/\b(ha|han) devuelto|devolvi/.test(n)) gastoVerb = false;
      const ingresoVerb = /\b(cobre|cobro|me (han )?(ingresado|ingresaron|pagado|pagaron|transferido|transfirieron|abonado|abonaron)|nomina|ingreso|ingrese|me ha(n)? dado|intereses|me llega|abono)/.test(n);
      const aporVerb = /\b(aport|invert|invirt|meti|meto|inversion)/.test(n);
      const valVerb = /\b(valor|vale|valen|cierre|valoracion|tengo|esta en|saldo)\b/.test(n);
      const trasVerb = /\b(traspas|transfer|pase|paso|movi|muev|mover|mande|mando|envie|envio|ingrese|meto|meti|pongo|puse)/.test(n);
      const invMention = /\ba (?:mis |la parte de |la cuenta de |la seccion de |mi parte de )?(?:inversion(?:es)?|invertir)\b/.test(n);
      const cobee = tarjN.some((t) => n.includes(t)) || cu.some((c) => esT(c.cuenta));

      if (gastoVerb && reemb) { const rm = n.match(/\s*(y\s+)?(me|nos)\s+(lo\s+|la\s+)?(devuelv|reembols|ha devuelto|han devuelto|devolvi)/); if (rm) removed.push([rm.index, n.length]); }
      // quitar cuentas (con preposición previa) del texto de concepto
      cuAll.forEach((c) => { let s = c.start; const pre = n.slice(Math.max(0, s - 30), s).match(/(?:(?:con|de|desde|en|a|por|hacia|mi|origen|destino)\s+)?(?:(?:la|mi|el|tu)\s+)?(?:(?:tarjeta|cuenta)\s+(?:de\s+)?)?$/); if (pre) s -= pre[0].length; removed.push([s, c.end]); });

      const limpio = (extra) => {
        const rem = removed.concat(extra || []);
        let t = seg.split("").map((ch, i) => (rem.some(([a, b]) => i >= a && i < b) ? "\u0001" : ch)).join("").replace(/\u0001+/g, " ");
        t = t.replace(/(?<![\wáéíóúñ])(me han|me ha|ingresad[oa]s?|ingres[oó]|cobr[eé]|abonad[oa]s?|transferid[oa]s?|devuelt[oa]s?|devolvi[oó]|devolvieron|reembols\w*|pagu[eé]|pagado|pago|gast[eé]|compr[eé]|(?:a cargo de|pendiente de|por|de) dietas?)(?![\wáéíóúñ])/gi, " ");
        const PREP = new Set("de en con a por para el la los las un una del al y que como o".split(" "));
        const clauses = t.split(/[,;]+/).map((c) => {
          let w = c.split(/\s+/).filter((x) => x && !FILL.has(norm(x).replace(/[^a-z0-9&]/g, "")));
          const isP = (x) => PREP.has(norm(x).replace(/[^a-z0-9&]/g, ""));
          while (w.length && isP(w[0])) w.shift(); while (w.length && isP(w[w.length - 1])) w.pop();
          return w;
        }).filter((w) => w.length);
        let w = [].concat(...clauses).map((x) => x.replace(/[.:]+$/, "")); if (w.length > 5) w = w.slice(0, 5);
        return cap(w.join(" "));
      };
      const cmen = catMention(nd); // categoría nombrada en voz alta (p. ej. «restaurantes»)
      const limpioSinCat = () => { const c = cmen && cmen.l.grupo !== "Ingreso" ? limpio([[cmen.start, cmen.end]]) : ""; return c || limpio(); };

      /* --- dictado estructurado: «cuenta Cobee, tipo ingreso, categoría otros ingresos, concepto comida BBVA, importe menos 9,30» --- */
      {
        if (st) {
          const tm = { ingreso: "Ingreso", gasto: "Gasto", reembolso: "Reembolso", agrupado: "Agrupado", ajuste: "Ajuste" };
          const antes = st.concepto ? nd.slice(0, st.concepto.s) : nd, mt = !st.tipo ? antes.match(/\b(traspaso|gasto|ingreso|reembolso)\b/) : null;
          const tword = st.tipo ? st.tipo.n.split(/\s+/)[0] : (mt ? mt[1] : null), tipo = tword ? tm[tword] : null;
          if (/^traspas/.test(tword || "") || (!tword && /\b(origen|destino)\b/.test(nd))) { /* los traspasos siguen el camino normal */ }
          else {
            let rev = "";
            const impTxt = st.importe ? st.importe.n : nd, ii = parseImportes(impTxt).filter((x) => x.v > 0)[0];
            const mag = ii ? ii.v : importe, neg = /(^|[^a-z0-9])(menos|negativ\w*)(?![a-z])|(^|\s)-\s?\d/.test(impTxt);
            const tp = tipo || "Gasto";
            let cuenta = st.cuenta ? (findCuentas(st.cuenta.n, cuentas)[0] || {}).cuenta : (cu[0] || {}).cuenta;
            if (!cuenta) { cuenta = modoCuenta; rev = "Sí"; avisos.push(`«${seg}»: no has dicho la cuenta; he puesto ${cuenta}.`); }
            let concepto = st.concepto ? cap(st.concepto.o) : limpioSinCat();
            let cat = st.categoria ? (matchCat(st.categoria.n) || {}).cat : (cmen && cmen.l.grupo !== "Ingreso" ? cmen.l.cat : null);
            if (st.categoria && !cat) { avisos.push(`No reconozco la categoría «${st.categoria.o}»; elígela en la ficha.`); rev = "Sí"; }
            if (!cat) { const bt = idx.best(tokens(concepto), (r) => r.tipo === tp, 1)[0]; if (bt && bt.score >= 0.45) cat = bt.r.cat; else if (tp === "Ingreso") cat = "Otros ingresos"; else { cat = "Sin categorizar"; rev = "Sí"; } }
            let mesCobee = "";
            if (esT(cuenta)) { const mv = st["mes cobee"] ? mesExplicito(st["mes cobee"].n, hoy) : mesExplicito(nd.replace(/\b(concepto|categoria|tipo)\b.*/, ""), hoy); mesCobee = mv ? `${mv.y || fd.fecha.slice(0, 4)}-${pad(mv.m + 1)}` : fd.fecha.slice(0, 7); }
            const imp = tp === "Gasto" ? -mag : (neg ? -mag : mag);
            mk({ fecha: fd.fecha, mesCobee, cuenta, tipo: tp, cat, concepto, importe: imp, revisar: rev });
            continue;
          }
        }
      }
      /* --- ingreso en negativo (dietas / otros ingresos que se restan) --- */
      {
        const catIng = ctx.listas.filter((l) => l.grupo === "Ingreso" && l.rol !== "ingresoTarjeta" && !/^ingreso (cobee|tarjeta)/i.test(l.cat)).find((l) => n.includes(norm(l.cat)));
        const negCue = /\b(menos|negativ\w*|rest\w*|minor\w*|descont\w*|reduc\w*|disminu\w*)/.test(n);
        const posIng = /\bme (han |ha )?(ingres|pag|transfer|abon)|\bcobr/.test(n);
        if (catIng && !inv && (negCue || (cobee && !posIng))) {
          const ci = n.indexOf(norm(catIng.cat)); removed.push([ci, ci + catIng.cat.length]);
          let c0 = limpio().replace(/(?<![a-záéíóúñ])(como|que|los|las|ingresos?|minor\w*|rest\w*|menos|negativ\w*|reduc\w*|descont\w*|disminu\w*|a|de|por|y)(?![a-záéíóúñ])/gi, " ").replace(/\s+/g, " ").trim();
          const concepto = cap(c0) || "Resta de ingresos", cn = dietas ? `Dieta pendiente: ${concepto}` : concepto;
          if (cobee) {
            const me = mesExplicito(nd, hoy); let rev = "";
            const mesCobee = me ? `${me.y || fd.fecha.slice(0, 4)}-${pad(me.m + 1)}` : fd.fecha.slice(0, 7);
            mk({ fecha: fd.fecha, mesCobee, cuenta: T0, tipo: "Ingreso", cat: catIng.cat, concepto, importe: -importe, revisar: rev, _nota: "" });
            avisos.push(`${T0} ${fmtEur(importe)}: una sola fila (${T0}, Ingreso, «${catIng.cat}», negativo). Cuenta como ingreso de la tarjeta, resta de «${catIng.cat}» y no es gasto. Mes: ${mesCobee}.`);
          } else {
            const cuenta = (cu[0] || {}).cuenta || modoCuenta;
            mk({ fecha: fd.fecha, cuenta, tipo: "Ingreso", cat: catIng.cat, concepto: cn, importe: -importe, revisar: cu[0] ? "" : "Sí", _nota: "ingreso en negativo" });
            avisos.push(`Resta ${fmtEur(importe)} de «${catIng.cat}» en ${cuenta}.`);
          }
          continue;
        }
      }
      /* --- valor de inversión --- */
      if (inv && valVerb && !/aport|invert|invirt/.test(n)) {
        const mesRef = fd.span ? fd.fecha.slice(0, 7) : hoy.slice(0, 7);
        invValor.push({ inv: inv.meta.nombre, mes: mesRef, valor: importe });
        if (inv.ambiguo) avisos.push(`«${inv.meta.nombre}»: había varias inversiones con ese nombre; he elegido ésta, compruébalo.`);
        continue;
      }
      /* --- aportación a inversión --- */
      if (inv && (aporVerb || (trasVerb && cu.length)) && !(valVerb && !aporVerb)) {
        const cuentaInv = inv.meta.cuenta;
        let origen = (cu.find((c) => c.cuenta !== cuentaInv) || {}).cuenta, revisar = "", nota = "";
        const tmpl = datos.slice().reverse().find((r) => r.tipo === "Traspaso" && r.cuenta === cuentaInv && r.importe > 0);
        if (!origen && tmpl) { const par = datos.find((r) => r.grupo === tmpl.grupo && r.id !== tmpl.id); if (par) origen = par.cuenta; }
        if (!origen) { origen = modoCuenta; revisar = "Sí"; nota = "origen del dinero supuesto"; }
        const me = mesExplicito(nd, hoy);
        let concepto = null;
        if (tmpl) { // plantilla: último traspaso a esa cuenta con ese nombre de inversión
          const nm = tokens(inv.meta.nombre)[0];
          const t2 = datos.slice().reverse().find((r) => r.tipo === "Traspaso" && r.cuenta === cuentaInv && r.importe > 0 && nm && norm(r.concepto).includes(nm));
          if (t2) concepto = shiftConcepto(t2.concepto, t2.fecha, fd.fecha, me ? (me.y || Number(fd.fecha.slice(0, 4))) * 12 + me.m : ymNum(fd.fecha));
        }
        if (!concepto) { const { y, m } = fromYmNum(ymNum(fd.fecha)); concepto = `Inversión ${inv.meta.nombre.replace(/\s+TR$/, "")} ${cap(MES[m - 1])} ${y}`; }
        const gk = "t" + (++tcount);
        mk({ fecha: fd.fecha, cuenta: origen, tipo: "Traspaso", concepto, importe: -importe, grupoKey: gk, revisar, _nota: nota });
        mk({ fecha: fd.fecha, cuenta: cuentaInv, tipo: "Traspaso", concepto, importe: importe, grupoKey: gk, revisar, _nota: nota, inv: inv.meta.nombre });
        avisos.push(`Aportación a ${inv.meta.nombre}: ${fmtEur(importe)} (suma al capital de Inversiones; el beneficio no cambia hasta que dictes el valor de fin de mes).`);
        if (inv.ambiguo) avisos.push(`«${inv.meta.nombre}»: había varias inversiones con ese nombre; compruébalo.`);
        if (revisar) avisos.push(`No me has dicho de qué cuenta sale el dinero: he supuesto ${origen}.`);
        continue;
      }
      /* --- traspaso entre cuentas --- */
      if (cu.length === 1 && invMention && trasVerb && !reemb) {
        const dst = cuentas.find((c) => c.tipo === "Inversión" && c.cuenta !== cu[0].cuenta && norm(c.cuenta).startsWith(norm(cu[0].cuenta)));
        if (dst) { cu.push({ cuenta: dst.cuenta, start: n.length, end: n.length, forced: true }); }
      }
      if (cu.length >= 2 && trasVerb && !reemb) {
        let o = null, d = null;
        if (cu[1] && cu[1].forced) { o = cu[0].cuenta; d = cu[1].cuenta; }
        for (const c of cu) {
          const pre = n.slice(Math.max(0, c.start - 10), c.start);
          if (!o && !(cu[1] && cu[1].forced) && /\b(desde|de|origen)\s+(mi\s+)?(cuenta\s+)?(de\s+)?$/.test(pre)) o = c.cuenta;
          else if (!d && !(cu[1] && cu[1].forced) && /\b(a|hacia|en|para|destino)\s+(mi\s+)?(cuenta\s+)?(de\s+)?$/.test(pre)) d = c.cuenta;
        }
        if (d && !o) { const x = cu.find((c) => c.cuenta !== d); if (x) o = x.cuenta; }
        if (o && !d) { const x = cu.find((c) => c.cuenta !== o); if (x) d = x.cuenta; }
        let rev = "";
        if (!o || !d || o === d) { o = cu[0].cuenta; d = cu[1].cuenta; rev = "Sí"; avisos.push(`Traspaso «${seg}»: no tengo claro cuál es origen y cuál destino; he puesto ${o} → ${d}.`); }
        const q = tokens(nn.replace(/traspas\w*|transfer\w*/g, " ")); let concepto = null;
        const bt = idx.best(q.concat(tokens(o + " " + d)), (r) => r.tipo === "Traspaso", 1)[0];
        if (bt && bt.score >= 0.6) { const me = mesExplicito(nd, hoy); concepto = shiftConcepto(bt.r.concepto, bt.r.fecha, fd.fecha, me ? (me.y || Number(fd.fecha.slice(0, 4))) * 12 + me.m : null); }
        if (!concepto) concepto = `Traspaso ${o} a ${d}`;
        if (st && st.concepto) concepto = cap(st.concepto.o);
        const gk = "t" + (++tcount);
        const tipoC = (nm) => (cuentas.find((c) => c.cuenta === nm) || {}).tipo;
        const invDe = (nm) => { if (tipoC(nm) !== "Inversión") return undefined; const l = metas.filter((m) => m.cuenta === nm && m.estado !== "Cerrada"); return l.length === 1 ? l[0].nombre : ""; };
        const r1 = mk({ fecha: fd.fecha, cuenta: o, tipo: "Traspaso", concepto, importe: -importe, grupoKey: gk, revisar: rev, inv: invDe(o) });
        const r2_ = mk({ fecha: fd.fecha, cuenta: d, tipo: "Traspaso", concepto, importe: importe, grupoKey: gk, revisar: rev, inv: invDe(d) });
        [r1, r2_].forEach((f) => { if (f.inv === "") avisos.push(`El traspaso toca ${f.cuenta}: elige a qué inversión corresponde (o «No es aportación»).`); else if (f.inv) avisos.push(`Traspaso con ${f.cuenta}: se contará como ${f.importe > 0 ? "aportación a" : "retirada de"} ${f.inv}.`); });
        continue;
      }
      /* --- reembolso (sin gasto en la misma frase) --- */
      if (reemb && !gastoVerb) {
        const q = tokens(limpio());
        const prev = datos.filter((r) => r.tipo === "Gasto" && r.cuenta !== "(ajuste)" && r.fecha >= addDays(fd.fecha, -120) && r.fecha <= fd.fecha);
        const cand = prev.map((r) => { const qt = new Set(q), dt = tokens(r.concepto); const common = dt.filter((x) => qt.has(x)).length; return { r, s: (common / Math.max(1, Math.min(dt.length, q.length || 1))) + (Math.abs(-r.importe - importe) < 0.01 ? 0.6 : 0) }; })
          .filter((c) => c.s >= 0.5).sort((a, b) => b.s - a.s || b.r.id - a.r.id)[0];
        const cuenta = (cu[0] || {}).cuenta || (cand ? cand.r.cuenta : modoCuenta); let rev = cu[0] ? "" : "Sí";
        let cat = cand ? cand.r.cat : "", vinc = cand ? cand.r.id : null;
        if (!cand) { rev = "Sí"; avisos.push(`Reembolso «${seg}»: no encuentro el gasto que reduce; indica el nº de movimiento en «Vinculado a».`); }
        const bt = idx.best(q, (r) => r.tipo === "Reembolso", 1)[0]; let concepto = null;
        if (bt && bt.score >= 0.55) { const me = mesExplicito(nd, hoy); concepto = shiftConcepto(bt.r.concepto, bt.r.fecha, fd.fecha, me ? (me.y || Number(fd.fecha.slice(0, 4))) * 12 + me.m : null); if (!cand) cat = bt.r.cat; }
        if (!concepto) concepto = "Reembolso " + (limpio() || (cand ? cand.r.concepto : ""));
        if (!cat) { cat = "Sin categorizar"; rev = "Sí"; }
        mk({ fecha: fd.fecha, cuenta, tipo: "Reembolso", cat, concepto: concepto.trim(), importe, vinc, revisar: rev, _nota: cand ? `reduce #${cand.r.id} ${cand.r.concepto}` : "" });
        continue;
      }
      /* --- ingreso --- */
      if ((ingresoVerb || dietas) && !gastoVerb || (dietas && /\b(ingres|cobr|abon|transfer)/.test(n))) {
        const q = tokens(limpio()); let bt = cu[0] ? idx.best(q, (r) => r.tipo === "Ingreso" && r.cuenta === cu[0].cuenta, 1)[0] : null;
        if (!bt || bt.score < 0.45) bt = idx.best(q, (r) => r.tipo === "Ingreso", 1)[0];
        const cuenta = (cu[0] || {}).cuenta || (bt && bt.score >= 0.5 ? bt.r.cuenta : modoCuenta);
        let rev = cu[0] || (bt && bt.score >= 0.5) ? "" : "Sí";
        let cat = bt && bt.score >= 0.45 ? bt.r.cat : (dietas ? "Otros ingresos" : "Otros ingresos"); if (!(bt && bt.score >= 0.45)) rev = "Sí";
        let concepto;
        if (bt && bt.score >= 0.45) { const me = mesExplicito(nd, hoy); concepto = shiftConcepto(bt.r.concepto, bt.r.fecha, fd.fecha, me ? (me.y || Number(fd.fecha.slice(0, 4))) * 12 + me.m : null); if (bt.cos < 0.8 && !MESRX.test(bt.r.concepto)) concepto = limpio() || bt.r.concepto; }
        else concepto = limpio() || "Ingreso";
        mk({ fecha: fd.fecha, cuenta, tipo: "Ingreso", cat, concepto, importe, revisar: rev });
        continue;
      }
      /* --- gasto (por defecto) --- */
      {
        const lp = limpioSinCat(), q = tokens(lp.length > 1 ? lp : nn); const bt = idx.best(q, (r) => r.tipo === "Gasto", 3);
        const top = bt[0], ok = top && top.score >= 0.45;
        if (ok) { const v = {}; bt.filter((x) => x.score >= 0.45).forEach((x) => { v[x.r.cat] = (v[x.r.cat] || 0) + x.score; }); const bc = Object.entries(v).sort((a, b) => b[1] - a[1])[0][0]; top.cat = bc; }
        let cuenta = cobee ? T0 : (cu[0] || {}).cuenta, rev = "";
        if (!cuenta) { if (top && top.score >= 0.6) cuenta = top.r.cuenta; else { cuenta = modoCuenta; rev = "Sí"; avisos.push(`«${seg}»: no has dicho la cuenta; he puesto ${cuenta}.`); } }
        const catM = cmen && cmen.l.grupo !== "Ingreso" ? cmen.l.cat : null;
        let cat = catM || (ok ? top.cat : "Sin categorizar"); if (!ok && !catM) { rev = "Sí"; avisos.push(`«${seg}»: no encuentro nada parecido en tu histórico; revisa la categoría.`); }
        if (!cats.has(cat) && cat !== "Sin categorizar") { rev = "Sí"; }
        let concepto;
        if (ok && (top.cos >= 0.8 || MESRX.test(top.r.concepto))) { const me = mesExplicito(nd, hoy); concepto = shiftConcepto(top.r.concepto, top.r.fecha, fd.fecha, me ? (me.y || Number(fd.fecha.slice(0, 4))) * 12 + me.m : null); }
        else concepto = lp || (ok ? top.r.concepto : "Gasto");
        let mesCobee = "";
        if (esT(cuenta)) { const me = mesExplicito(nd, hoy); mesCobee = me ? `${me.y || fd.fecha.slice(0, 4)}-${pad(me.m + 1)}` : fd.fecha.slice(0, 7); }
        /* dietas pendientes de cobrar */
        if (dietas && !reemb) {
          const cn = `Dieta pendiente: ${concepto}`;
          if (esT(cuenta)) {
            mk({ fecha: fd.fecha, mesCobee, cuenta: T0, tipo: "Ingreso", cat: "Otros ingresos", concepto, importe: -importe, revisar: rev });
          } else mk({ fecha: fd.fecha, cuenta, tipo: "Ingreso", cat: "Otros ingresos", concepto: cn, importe: -importe, revisar: rev });
          avisos.push(`Dieta: restada de «Otros ingresos» (${fmtEur(importe)}); no cuenta como gasto.`);
          continue;
        }
        const g = mk({ fecha: fd.fecha, mesCobee, cuenta, tipo: "Gasto", cat, concepto, importe: -importe, revisar: rev });
        if (reemb) { // "pagué X y me lo devuelve Y"
          const resto = imps.filter((x) => x !== main), half = /\bla mitad\b/.test(n);
          const rv = half ? r2(importe / 2) : (resto[0] ? resto[0].v : importe);
          const bt2 = idx.best(q, (r) => r.tipo === "Reembolso", 1)[0];
          const cr = bt2 && bt2.score >= 0.45 ? shiftConcepto(bt2.r.concepto, bt2.r.fecha, fd.fecha, null) : "Reembolso " + concepto;
          mk({ fecha: fd.fecha, cuenta: esT(cuenta) ? modoCuenta : cuenta, tipo: "Reembolso", cat, concepto: cr, importe: rv, vincLocal: filas.indexOf(g), revisar: "Sí", _nota: "confirma quién reembolsa y cuánto" });
        }
      }
    }
    /* duplicados */
    filas.forEach((f) => {
      if (f.cuenta === "(ajuste)") return;
      const d = datos.find((r) => r.fecha === f.fecha && r.cuenta === f.cuenta && Math.abs(r.importe - f.importe) < 0.005);
      if (d) { f._dup = d.id; avisos.push(`Posible duplicado: ${f.fecha} ${f.cuenta} ${fmtEur(f.importe)} ya existe (#${d.id} «${d.concepto}»).`); }
    });
    filas.forEach((f) => { if (f.revisar === "Sí" && !f._nota) f._nota = "revisar"; });
    return { filas, avisos, invAport, invValor };
  }

  /* ejemplos del histórico parecidos a un texto (sin importes) para dárselos a la IA */
  function similares(texto, datos, k) {
    const idx = buildIndex(datos), res = idx.best(tokens(texto), null, (k || 10) * 4), seen = new Set(), out = [];
    for (const x of res) { const key = x.r.concepto + "|" + x.r.cat; if (seen.has(key)) continue; seen.add(key); out.push(x.r); if (out.length >= (k || 10)) break; }
    return out;
  }
  root.FinParser = { interpretar, norm, shiftConcepto, parseFecha, parseImportes, similares, tokens };
  if (typeof module !== "undefined" && module.exports) module.exports = root.FinParser;
})(typeof window !== "undefined" ? window : globalThis);
