// Auswertung: Zeitraum frei wählen, Ausgaben / Einnahmen / beides, netto oder brutto, Basis Zahlung oder Rechnung.
const AW = { von: "", bis: "", ansicht: "beides", betrag: "netto", basis: "zahlung" };

function zeitraum(art) {
  const j = Number(S.jahr), m = new Date().getMonth(), z = n => String(n).padStart(2, "0");
  const ende = (jj, mm) => new Date(jj, mm, 0).getDate();
  if (art === "monat") return [`${j}-${z(m + 1)}-01`, `${j}-${z(m + 1)}-${ende(j, m + 1)}`];
  if (art === "quartal") { const q = Math.floor(m / 3) * 3; return [`${j}-${z(q + 1)}-01`, `${j}-${z(q + 3)}-${ende(j, q + 3)}`]; }
  if (art === "vorjahr") return [`${j - 1}-01-01`, `${j - 1}-12-31`];
  return [`${j}-01-01`, `${j}-12-31`];
}

function seiteAuswertung(el) {
  if (!AW.von) [AW.von, AW.bis] = zeitraum("jahr");
  const feld = AW.basis === "zahlung" ? "zahldatum" : "rechnungsdatum";
  const k = AW.betrag === "netto" ? "netto_ct" : "brutto_ct";
  const imZr = b => b[feld] && b[feld] >= AW.von && b[feld] <= AW.bis;
  const basis = gueltig().filter(b => (AW.basis === "rechnung" || b.status === "bezahlt") && imZr(b));
  const ein = basis.filter(b => b.art === "einnahme"), aus = basis.filter(b => b.art === "ausgabe");
  const offenNicht = AW.basis === "zahlung" ? gueltig().filter(b => b.status === "offen" && b.rechnungsdatum >= AW.von && b.rechnungsdatum <= AW.bis).length : 0;
  const zeigeE = AW.ansicht !== "ausgaben", zeigeA = AW.ansicht !== "einnahmen";

  // Monate im Zeitraum
  const monate = [];
  for (let j = +AW.von.slice(0, 4), m = +AW.von.slice(5, 7); `${j}-${String(m).padStart(2, "0")}` <= AW.bis.slice(0, 7) && monate.length < 60; m === 12 ? (j++, m = 1) : m++)
    monate.push(`${j}-${String(m).padStart(2, "0")}`);
  const reihe = l => monate.map(m => l.filter(b => b[feld].slice(0, 7) === m).reduce((a, b) => a + b[k], 0));
  const re = reihe(ein), ra = reihe(aus);
  const reihen = [];
  if (zeigeE) reihen.push({ name: "Einnahmen", farbe: "var(--mint)", werte: re });
  if (zeigeA) reihen.push({ name: "Ausgaben", farbe: "var(--pfirsich)", werte: ra });
  const lin = AW.ansicht === "beides" ? { name: "Überschuss", farbe: "var(--buero)", werte: re.map((v, i) => v - ra[i]) } : null;
  const beschr = monate.map(m => MONATE[Number(m.slice(5)) - 1] + (monate.length > 12 ? " " + m.slice(2, 4) : ""));
  const se = summe(ein, k), sa = summe(aus, k), ust = summe(ein, "ust_ct") - summe(aus, "ust_ct");
  const wort = AW.betrag === "netto" ? "netto" : "brutto";

  const seg = (name, werte) => `<div class="seg" data-feld="${name}">${werte.map(([w, t]) => `<button data-w="${w}" class="${AW[name] === w ? "an" : ""}">${t}</button>`).join("")}</div>`;
  el.innerHTML = `<div class="glas flaeche"><div class="filter" style="margin:0">
      <label class="quelle">von <input type="date" id="von" value="${AW.von}"></label>
      <label class="quelle">bis <input type="date" id="bis" value="${AW.bis}"></label>
      <div class="seg" id="schnell"><button data-z="monat">Monat</button><button data-z="quartal">Quartal</button><button data-z="jahr">Jahr ${S.jahr}</button><button data-z="vorjahr">Vorjahr</button></div>
    </div><div class="filter" style="margin:12px 0 0">
      ${seg("ansicht", [["ausgaben", "Ausgaben"], ["einnahmen", "Einnahmen"], ["beides", "Beides gegengerechnet"]])}
      ${seg("betrag", [["netto", "Netto (ohne Steuer)"], ["brutto", "Brutto (mit Steuer)"]])}
      ${seg("basis", [["zahlung", "nach Zahlungsdatum (EÜR)"], ["rechnung", "nach Rechnungsdatum"]])}
    </div></div>
    <div class="raster r4 abstand">
      ${zeigeE ? kpi("Einnahmen", eur(se), wort + " · " + ein.length + " Rechnungen", "var(--mint)", "ein") : ""}
      ${zeigeA ? kpi("Ausgaben", eur(sa), wort + " · " + aus.length + " Belege", "var(--pfirsich)", "aus") : ""}
      ${AW.ansicht === "beides" ? kpi("Gewinn / Überschuss", eur(summe(ein) - summe(aus)), "immer netto gerechnet", summe(ein) - summe(aus) >= 0 ? "var(--gruen)" : "var(--rot)", "chart", summe(ein) - summe(aus) >= 0 ? "plus" : "minus") : ""}
      ${AW.ansicht === "beides" ? kpi("USt-Zahllast", eur(ust), "USt " + eur(summe(ein, "ust_ct")) + " − Vorsteuer " + eur(summe(aus, "ust_ct")), "var(--buero)", "euro") : ""}
    </div>
    ${offenNicht ? `<div class="hinweis">${offenNicht} offene Rechnung(en) aus diesem Zeitraum zählen noch nicht mit, weil sie nicht bezahlt sind.</div>` : ""}
    <div class="glas flaeche abstand"><h2>Verlauf<small>${wort}, ${AW.basis === "zahlung" ? "nach Zahlungsdatum" : "nach Rechnungsdatum"}</small></h2>
      ${legende(reihen.map(r => [r.name, r.farbe]).concat(lin ? [["Überschuss", "var(--buero)"]] : []))}${balkenMonate(reihen, lin, beschr)}</div>
    <div class="raster r2 abstand">
      ${zeigeA ? `<div class="glas flaeche"><h2>Ausgaben nach Kategorie</h2>${ring(summeNach(aus, b => b.kategorie, b => b[k]), "Ausgaben")}</div>` : ""}
      ${zeigeE ? `<div class="glas flaeche"><h2>Einnahmen nach Anwendung</h2>${ring(summeNach(ein, b => anwKurz(b.anwendung), b => b[k]), "Einnahmen")}</div>` : ""}
    </div>
    <div class="glas flaeche abstand"><h2>Belege im Zeitraum</h2>${belegTabelle([...(zeigeE ? ein : []), ...(zeigeA ? aus : [])].sort((a, b) => a[feld] < b[feld] ? -1 : 1), false)}</div>`;

  $("#von").onchange = e => { AW.von = e.target.value; seiteAuswertung(el); };
  $("#bis").onchange = e => { AW.bis = e.target.value; seiteAuswertung(el); };
  $$("#schnell button").forEach(b => b.onclick = () => { [AW.von, AW.bis] = zeitraum(b.dataset.z); seiteAuswertung(el); });
  $$(".seg[data-feld] button").forEach(b => b.onclick = () => { AW[b.parentNode.dataset.feld] = b.dataset.w; seiteAuswertung(el); });
}
