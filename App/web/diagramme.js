// Diagramme als SVG, ohne Bibliothek.
const PASTELL = Array.from({ length: 12 }, (_, i) => `var(--p${i + 1})`);   // Farben je Hell/Dunkel in app.css

function achse(max) {
  if (!(max > 0)) return [10000, 40000];  // keine Daten: Achse 0 bis 400 € (vorher Schritt 0 = Endlosschleife)
  const roh = max / 4, p = Math.pow(10, Math.floor(Math.log10(roh)));
  const schritt = [1, 2, 2.5, 5, 10].map(f => f * p).find(s => s >= roh);
  return [schritt, Math.ceil(max / schritt) * schritt];
}

// Monatsbalken: reihen = [{name, farbe, werte[12]}], linie = {name, farbe, werte[12]} (optional)
function balkenMonate(reihen, linie, beschriftung = MONATE) {
  const B = 760, H = 270, L = 64, R = 12, O = 14, U = 30;
  const n = beschriftung.length, alle = reihen.flatMap(r => r.werte).concat(linie ? linie.werte : []);
  const maxW = Math.max(0, ...alle), minW = Math.min(0, ...alle);
  // Schritt aus dem größeren Ausschlag, Achse in ganzen Schritten (vorher z. B. -40 €, 460 €, 960 €)
  const [schritt, leer] = achse(Math.max(maxW, -minW));
  const oben = maxW > 0 ? Math.ceil(maxW / schritt) * schritt : (minW < 0 ? 0 : leer);
  const unten = minW < 0 ? -Math.ceil(-minW / schritt) * schritt : 0;
  const y = v => O + (oben - v) / (oben - unten || 1) * (H - O - U);
  const fb = (B - L - R) / n, bw = Math.min(16, (fb - 10) / reihen.length);
  let s = `<svg viewBox="0 0 ${B} ${H}" width="100%" style="max-height:320px;display:block" role="img">`;
  for (let v = unten, n = 0; v <= oben + 1 && n < 20; v += schritt, n++) {
    s += `<line x1="${L}" x2="${B - R}" y1="${y(v)}" y2="${y(v)}" style="stroke:var(${v === 0 ? "--achse" : "--gitter"})"/>`;
    s += `<text x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${eurKurz(v).replace(",00", "")}</text>`;
  }
  beschriftung.forEach((m, i) => {
    const x0 = L + i * fb + (fb - bw * reihen.length) / 2;
    reihen.forEach((r, k) => {
      const v = r.werte[i], y1 = y(Math.max(v, 0)), h = Math.abs(y(v) - y(0));
      s += `<rect x="${x0 + k * bw}" y="${y1}" width="${bw - 2}" height="${Math.max(h, v ? 1.5 : 0)}" rx="3" style="fill:${r.farbe}"><title>${m}: ${r.name} ${eur(v)}</title></rect>`;
    });
    s += `<text x="${L + i * fb + fb / 2}" y="${H - 10}" text-anchor="middle">${m}</text>`;
  });
  if (linie) {
    const pk = linie.werte.map((v, i) => `${L + i * fb + fb / 2},${y(v)}`);
    s += `<polyline points="${pk.join(" ")}" style="fill:none;stroke:${linie.farbe}" stroke-width="2.2" stroke-linejoin="round"/>`;
    pk.forEach((p, i) => { const [cx, cy] = p.split(","); s += `<circle cx="${cx}" cy="${cy}" r="3.4" style="fill:var(--flaeche);stroke:${linie.farbe}" stroke-width="2"><title>${beschriftung[i]}: ${linie.name} ${eur(linie.werte[i])}</title></circle>`; });
  }
  return s + "</svg>";
}

function legende(eintraege) {
  return `<div class="legende">${eintraege.map(([n, f]) => `<span><i style="background:${f}"></i>${esc(n)}</span>`).join("")}</div>`;
}

// Ring mit Legende: teile = [[name, wert]]
function ring(teile, mitte = "") {
  const summe = teile.reduce((a, t) => a + t[1], 0);
  if (!summe) return `<div class="leer">Noch keine Daten</div>`;
  const R = 70, U = 2 * Math.PI * R;
  let off = 0, s = `<svg viewBox="0 0 200 200" width="170" height="170" style="flex:none">`;
  teile.forEach(([n, w], i) => {
    const l = w / summe * U;
    s += `<circle cx="100" cy="100" r="${R}" style="fill:none;stroke:${PASTELL[i % PASTELL.length]}" stroke-width="26"
      stroke-dasharray="${Math.max(l - 2, .5)} ${U}" stroke-dashoffset="${-off}" transform="rotate(-90 100 100)"><title>${esc(n)}: ${eur(w)}</title></circle>`;
    off += l;
  });
  s += `<text x="100" y="96" text-anchor="middle" style="font-size:11px">${esc(mitte)}</text>
    <text x="100" y="116" text-anchor="middle" style="fill:var(--text);font-size:15px;font-weight:800">${eurKurz(summe).replace(/,\d\d €/, " €")}</text></svg>`;
  const leg = teile.map(([n, w], i) => `<div style="display:flex;gap:8px;align-items:center;font-size:12.5px">
    <i style="width:10px;height:10px;border-radius:3px;background:${PASTELL[i % PASTELL.length]};flex:none"></i>
    <span style="flex:1;color:var(--text2)">${esc(n)}</span><b style="font-variant-numeric:tabular-nums">${Math.round(w / summe * 100)} %</b></div>`).join("");
  return `<div style="display:flex;gap:22px;align-items:center">${s}<div style="flex:1;display:grid;gap:7px">${leg}</div></div>`;
}

// Waagerechte Balken: teile = [[name, wert]]
function hbalken(teile, farbe = "var(--pfirsich)") {
  if (!teile.length) return `<div class="leer">Noch keine Daten</div>`;
  const max = Math.max(...teile.map(t => t[1]));
  return `<div style="display:grid;gap:9px">${teile.map(([n, w]) => `
    <div style="display:grid;grid-template-columns:150px 1fr 96px;gap:10px;align-items:center;font-size:12.5px">
      <span style="color:var(--text2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(n)}</span>
      <div style="height:12px;border-radius:6px;background:var(--spur)"><div style="height:100%;width:${w / max * 100}%;border-radius:6px;background:${farbe}"></div></div>
      <b style="text-align:right;font-variant-numeric:tabular-nums">${eur(w)}</b></div>`).join("")}</div>`;
}

// Heat-Zelle für Fälligkeitstabellen
function heat(ct, max, farbe = "245,165,36") {
  if (!ct) return `<span class="heat" style="color:var(--leise)">0</span>`;
  const a = Math.round(14 + 50 * (ct / (max || 1)));
  const f = farbe === "255,84,104" ? "var(--rot)" : "var(--orange)";
  return `<span class="heat" style="background:color-mix(in srgb, ${f} ${a}%, transparent);color:var(--text)">${eur(ct)}</span>`;
}

function summeNach(liste, schluessel, wert = b => b.netto_ct) {
  const m = new Map();
  liste.forEach(b => m.set(schluessel(b) || "ohne Angabe", (m.get(schluessel(b) || "ohne Angabe") || 0) + wert(b)));
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
}
