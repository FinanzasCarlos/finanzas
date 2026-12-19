/* Gráficos SVG sin dependencias. */
(function (root) {
  "use strict";
  const nf0 = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 0 });
  const nf2 = new Intl.NumberFormat("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const eur = (v) => nf2.format(v) + " €";
  const eur0 = (v) => nf0.format(v) + " €";
  const pct = (v, d = 1) => (isNaN(v) ? "–" : (v * 100).toFixed(d).replace(".", ",") + " %");
  const MES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
  const lblYm = (ym) => MES[Number(ym.slice(5, 7)) - 1] + " " + ym.slice(2, 4);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  function niceTicks(min, max, n) {
    if (min === max) { max = min + 1; }
    const span = max - min, raw = span / n, mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const norm = raw / mag, step = (norm < 1.5 ? 1 : norm < 3 ? 2 : norm < 7 ? 5 : 10) * mag;
    const lo = Math.floor(min / step) * step, hi = Math.ceil(max / step) * step, t = [];
    for (let v = lo; v <= hi + step / 2; v += step) t.push(Math.round(v * 1e6) / 1e6);
    return t;
  }
  const short = (v) => { const a = Math.abs(v); return a >= 1e6 ? nf0.format(v / 1e6) + " M" : a >= 1e4 ? nf0.format(v / 1e3) + " k" : nf0.format(v); };

  function frame(el, h) {
    el.classList.add("chart"); el.innerHTML = "";
    const W = Math.max(280, el.clientWidth || 340);
    return { W, H: h };
  }
  function legend(el, items) {
    const d = document.createElement("div"); d.className = "legend";
    d.innerHTML = items.map((i) => `<span><i style="background:${i.color}"></i>${esc(i.name)}</span>`).join("");
    el.appendChild(d);
  }
  function placeTip(t, x, W) { t.style.display = "block"; t.style.top = "4px"; const w = t.offsetWidth; t.style.left = Math.max(4, Math.min(W - w - 4, x > W / 2 ? x - w - 10 : x + 10)) + "px"; }
  function tip(el) { const t = document.createElement("div"); t.className = "tip"; t.style.display = "none"; el.appendChild(t); return t; }

  /* ---- líneas (series con mismo eje X) ---- */
  function line(el, o) {
    const { W, H } = frame(el, o.height || 230), padL = 44, padR = 10, padT = 10, padB = 24;
    const n = o.x.length; if (!n) { el.innerHTML = '<p class="muted">Sin datos</p>'; return; }
    let all = []; o.series.forEach((s) => s.data.forEach((v) => v != null && all.push(v)));
    const ticks = niceTicks(Math.min(0, ...all) === 0 && Math.min(...all) >= 0 ? Math.min(...all) * 0.9 : Math.min(...all), Math.max(...all), 4);
    const lo = ticks[0], hi = ticks[ticks.length - 1];
    const X = (i) => padL + (n === 1 ? (W - padL - padR) / 2 : (i * (W - padL - padR)) / (n - 1)), Y = (v) => padT + (H - padT - padB) * (1 - (v - lo) / (hi - lo || 1));
    let svg = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">`;
    ticks.forEach((t) => { svg += `<line x1="${padL}" x2="${W - padR}" y1="${Y(t)}" y2="${Y(t)}" class="grid"/><text x="${padL - 6}" y="${Y(t) + 4}" text-anchor="end" class="ax">${short(t)}</text>`; });
    const step = Math.ceil(n / Math.max(2, Math.floor((W - padL) / 52)));
    o.x.forEach((l, i) => { if (i % step === 0 || i === n - 1 && n < 3) svg += `<text x="${X(i)}" y="${H - 6}" text-anchor="middle" class="ax">${esc(l)}</text>`; });
    o.series.forEach((s) => {
      let d = ""; s.data.forEach((v, i) => { if (v != null) d += (d ? "L" : "M") + X(i).toFixed(1) + " " + Y(v).toFixed(1); });
      svg += `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="2.2" stroke-linejoin="round" ${s.dash ? 'stroke-dasharray="5 4"' : ""}/>`;
      if (n <= 40) s.data.forEach((v, i) => { if (v != null) svg += `<circle cx="${X(i)}" cy="${Y(v)}" r="2.2" fill="${s.color}"/>`; });
    });
    svg += `<line id="cur" x1="0" x2="0" y1="${padT}" y2="${H - padB}" class="cur" style="display:none"/><rect x="${padL}" y="0" width="${W - padL - padR}" height="${H}" fill="transparent" class="hit"/></svg>`;
    el.insertAdjacentHTML("beforeend", svg); legend(el, o.series); const t = tip(el);
    const cur = el.querySelector("#cur"), hit = el.querySelector(".hit");
    const move = (ev) => {
      const r = el.querySelector("svg").getBoundingClientRect(), x = (ev.touches ? ev.touches[0].clientX : ev.clientX) - r.left;
      const i = Math.max(0, Math.min(n - 1, Math.round(((x - padL) / (W - padL - padR)) * (n - 1))));
      cur.setAttribute("x1", X(i)); cur.setAttribute("x2", X(i)); cur.style.display = "";
      t.innerHTML = `<b>${esc(o.x[i])}</b>` + o.series.map((s) => `<div><i style="background:${s.color}"></i>${esc(s.name)}: ${s.data[i] == null ? "–" : (o.fmt || eur0)(s.data[i])}</div>`).join("");
      placeTip(t, X(i), W);
    };
    hit.addEventListener("pointermove", move); hit.addEventListener("pointerdown", move);
    hit.addEventListener("pointerleave", () => { t.style.display = "none"; cur.style.display = "none"; });
  }

  /* ---- barras verticales agrupadas (admite negativos) + línea opcional en eje derecho ---- */
  function bars(el, o) {
    const { W, H } = frame(el, o.height || 230), padL = 44, padR = o.line ? 38 : 10, padT = 10, padB = 24, n = o.x.length;
    if (!n) { el.innerHTML = '<p class="muted">Sin datos</p>'; return; }
    let all = [0]; o.series.forEach((s) => s.data.forEach((v) => all.push(v)));
    if (o.stack) { all = [0]; for (let i = 0; i < n; i++) { all.push(o.series.reduce((a, s) => a + Math.max(0, s.data[i] || 0), 0)); all.push(o.series.reduce((a, s) => a + Math.min(0, s.data[i] || 0), 0)); } }
    const ticks = niceTicks(Math.min(...all), Math.max(...all), 4), lo = ticks[0], hi = ticks[ticks.length - 1];
    const Y = (v) => padT + (H - padT - padB) * (1 - (v - lo) / (hi - lo || 1)), cw = (W - padL - padR) / n;
    const k = o.stack ? 1 : o.series.length, bw = Math.max(2, Math.min(26, (cw * 0.78) / k));
    let svg = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">`;
    ticks.forEach((t) => { svg += `<line x1="${padL}" x2="${W - padR}" y1="${Y(t)}" y2="${Y(t)}" class="${t === 0 ? "zero" : "grid"}"/><text x="${padL - 6}" y="${Y(t) + 4}" text-anchor="end" class="ax">${short(t)}</text>`; });
    o.x.forEach((l, i) => {
      const cx = padL + cw * i + cw / 2; let pos = 0, neg = 0;
      o.series.forEach((s, j) => {
        const v = s.data[i] || 0; let x = cx - (k * bw) / 2 + (o.stack ? 0 : j * bw), y0, y1;
        if (o.stack) { if (v >= 0) { y0 = Y(pos + v); y1 = Y(pos); pos += v; } else { y0 = Y(neg); y1 = Y(neg + v); neg += v; } } else { y0 = Y(Math.max(v, 0)); y1 = Y(Math.min(v, 0)); }
        svg += `<rect x="${x.toFixed(1)}" y="${y0.toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(0.5, y1 - y0).toFixed(1)}" rx="2" fill="${s.color}"/>`;
      });
      if (i % Math.ceil(n / Math.max(2, Math.floor((W - padL) / 40))) === 0) svg += `<text x="${cx}" y="${H - 6}" text-anchor="middle" class="ax">${esc(l)}</text>`;
    });
    let lineS = "";
    if (o.line) {
      const lv = o.line.data, lmin = Math.min(0, ...lv), lmax = Math.max(0.01, ...lv), LY = (v) => padT + (H - padT - padB) * (1 - (v - lmin) / (lmax - lmin || 1));
      let d = ""; lv.forEach((v, i) => { d += (d ? "L" : "M") + (padL + cw * i + cw / 2).toFixed(1) + " " + LY(v).toFixed(1); });
      lineS = `<path d="${d}" fill="none" stroke="${o.line.color}" stroke-width="2"/>`;
      [lmin, lmax].forEach((t) => { lineS += `<text x="${W - padR + 4}" y="${LY(t) + 4}" class="ax">${pct(t, 0)}</text>`; });
    }
    svg += lineS + `<rect x="${padL}" y="0" width="${W - padL - padR}" height="${H}" fill="transparent" class="hit"/></svg>`;
    el.insertAdjacentHTML("beforeend", svg); legend(el, o.series.concat(o.line ? [{ name: o.line.name, color: o.line.color }] : []));
    const t = tip(el), hit = el.querySelector(".hit");
    const move = (ev) => {
      const r = el.querySelector("svg").getBoundingClientRect(), x = (ev.touches ? ev.touches[0].clientX : ev.clientX) - r.left;
      const i = Math.max(0, Math.min(n - 1, Math.floor((x - padL) / cw)));
      t.innerHTML = `<b>${esc(o.x[i])}</b>` + o.series.map((s) => `<div><i style="background:${s.color}"></i>${esc(s.name)}: ${(o.fmt || eur0)(s.data[i] || 0)}</div>`).join("") + (o.line ? `<div><i style="background:${o.line.color}"></i>${esc(o.line.name)}: ${pct(o.line.data[i])}</div>` : "");
      placeTip(t, padL + cw * i + cw / 2, W);
    };
    hit.addEventListener("pointermove", move); hit.addEventListener("pointerdown", move);
    hit.addEventListener("pointerleave", () => (t.style.display = "none"));
  }

  /* ---- barras horizontales (ranking) ---- */
  function hbars(el, o) {
    const rows = o.rows; if (!rows.length) { el.innerHTML = '<p class="muted">Sin datos</p>'; return; }
    const W = Math.max(280, el.clientWidth || 340), rh = 26, H = rows.length * rh + 6, lw = Math.min(130, W * 0.38), max = Math.max(...rows.map((r) => r.valor)) || 1;
    let svg = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">`;
    rows.forEach((r, i) => {
      const y = 3 + i * rh, w = ((W - lw - 78) * r.valor) / max;
      svg += `<text x="0" y="${y + 16}" class="ax lab">${esc(r.cat.length > 20 ? r.cat.slice(0, 19) + "…" : r.cat)}</text><rect x="${lw}" y="${y + 3}" width="${Math.max(2, w)}" height="${rh - 9}" rx="3" fill="${r.color || o.color || "#2A7F86"}"/><text x="${lw + Math.max(2, w) + 5}" y="${y + 16}" class="ax val">${eur0(r.valor)}</text>`;
    });
    el.classList.add("chart"); el.innerHTML = svg + "</svg>";
  }

  /* ---- donut ---- */
  const PAL = ["#2A7F86", "#1F3A5F", "#D49A00", "#7B5EA7", "#C0504D", "#4F9D69", "#E07B39", "#5B8DB8", "#9AA5B1", "#B5651D", "#3D8361", "#8E6C8A"];
  function donut(el, o) {
    el.classList.add("chart"); el.innerHTML = "";
    const rows = o.rows; if (!rows.length) { el.innerHTML = '<p class="muted">Sin datos</p>'; return; }
    const S = 170, R = 78, r = 50, cx = S / 2, cy = S / 2, tot = rows.reduce((a, b) => a + b.valor, 0) || 1;
    let a0 = -Math.PI / 2, svg = `<svg width="${S}" height="${S}" viewBox="0 0 ${S} ${S}" class="donut">`;
    rows.forEach((x, i) => {
      x.color = x.color || PAL[i % PAL.length]; const a1 = a0 + (x.valor / tot) * Math.PI * 2 * 0.99999, large = a1 - a0 > Math.PI ? 1 : 0;
      const p = (rad, a) => [cx + rad * Math.cos(a), cy + rad * Math.sin(a)].map((v) => v.toFixed(2)).join(" ");
      svg += `<path d="M${p(R, a0)} A${R} ${R} 0 ${large} 1 ${p(R, a1)} L${p(r, a1)} A${r} ${r} 0 ${large} 0 ${p(r, a0)} Z" fill="${x.color}"/>`; a0 += (x.valor / tot) * Math.PI * 2;
    });
    svg += `<text x="${cx}" y="${cy - 2}" text-anchor="middle" class="dc1">${o.center1 || ""}</text><text x="${cx}" y="${cy + 14}" text-anchor="middle" class="dc2">${o.center2 || ""}</text></svg>`;
    const list = rows.map((x) => `<li><i style="background:${x.color}"></i><span>${esc(x.etiqueta)}</span><b>${pct(x.valor / tot, 1)}</b><em>${eur0(x.valor)}</em></li>`).join("");
    el.innerHTML = `<div class="donutwrap">${svg}<ul class="dlist">${list}</ul></div>`;
  }

  root.FinCharts = { line, bars, hbars, donut, eur, eur0, pct, lblYm, esc, PAL, nf0, nf2 };
})(window);
