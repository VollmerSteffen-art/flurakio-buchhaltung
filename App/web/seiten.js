// Seiten: Übersicht, Listen (Ausgaben, Einnahmen), Offen, Export.
const imJahr = (b, feld) => (b[feld] || "").slice(0, 4) === S.jahr;
const bezahltImJahr = art => gueltig().filter(b => b.art === art && b.status === "bezahlt" && imJahr(b, "zahldatum"));
const summe = (l, k = "netto_ct") => l.reduce((a, b) => a + b[k], 0);
const anwKurz = a => (a || "").replace(/^Flurakio_Softwareentwicklung_/, "").replace(/_/g, " ");

function kpi(titel, wert, unter, farbe, ic, klasse = "") {
  return `<div class="glas kpi" style="--f:${farbe}"><div class="kopfz"><span class="sym"><i class="ic ic-${ic}"></i></span>${titel}</div>
    <div class="wert ${klasse}">${wert}</div><div class="unter">${unter}</div></div>`;
}

function monatsReihe(liste, feld) {
  const w = Array(12).fill(0);
  liste.forEach(b => { w[Number(b[feld].slice(5, 7)) - 1] += b.netto_ct; });
  return w;
}

function seiteUebersicht(el) {
  const ein = bezahltImJahr("einnahme"), aus = bezahltImJahr("ausgabe");
  const gewinn = summe(ein) - summe(aus), zahllast = summe(ein, "ust_ct") - summe(aus, "ust_ct");
  const offenA = gueltig().filter(b => b.art === "ausgabe" && b.status === "offen");
  const offenE = gueltig().filter(b => b.art === "einnahme" && b.status === "offen");
  const ueberA = offenA.filter(b => tageOffen(b) > 0).length, ueberE = offenE.filter(b => tageOffen(b) > 0).length;
  const we = monatsReihe(ein, "zahldatum"), wa = monatsReihe(aus, "zahldatum");
  const ausJahr = gueltig().filter(b => b.art === "ausgabe" && imJahr(b, "rechnungsdatum"));
  el.innerHTML = `
    <div class="raster r4">
      ${kpi("Einnahmen " + S.jahr, eur(summe(ein)), "netto, bezahlt · " + ein.length + " Rechnungen", "var(--mint)", "ein")}
      ${kpi("Ausgaben " + S.jahr, eur(summe(aus)), "netto, bezahlt · " + aus.length + " Belege", "var(--pfirsich)", "aus")}
      ${kpi("Überschuss " + S.jahr, eur(gewinn), "Einnahmen minus Ausgaben, netto", gewinn >= 0 ? "var(--gruen)" : "var(--rot)", "chart", gewinn >= 0 ? "plus" : "minus")}
      ${kpi("USt-Zahllast " + S.jahr, eur(zahllast), "eingenommene USt minus Vorsteuer", "var(--buero)", "euro")}
    </div>
    <div class="raster r21 abstand">
      <div class="glas flaeche"><h2>Einnahmen und Ausgaben ${S.jahr}<small>netto, nach Zahlungsdatum</small></h2>
        ${legende([["Einnahmen", "var(--mint)"], ["Ausgaben", "var(--pfirsich)"], ["Überschuss", "var(--buero)"]])}
        ${balkenMonate([{ name: "Einnahmen", farbe: "var(--mint)", werte: we }, { name: "Ausgaben", farbe: "var(--pfirsich)", werte: wa }],
          { name: "Überschuss", farbe: "var(--buero)", werte: we.map((v, i) => v - wa[i]) })}</div>
      <div class="raster" style="align-content:start">
        ${kpi("Offene Rechnungen", eur(summe(offenA, "brutto_ct")), offenA.length + " offen · " + ueberA + " überfällig", "var(--orange)", "uhr", ueberA ? "warn" : "")}
        ${kpi("Offene Einnahmen", eur(summe(offenE, "brutto_ct")), offenE.length + " offen · " + ueberE + " überfällig", "var(--lila)", "ein", ueberE ? "warn" : "")}
      </div>
    </div>
    <div class="raster r2 abstand">
      <div class="glas flaeche"><h2>Ausgaben nach Kategorie<small>${S.jahr}, netto, nach Rechnungsdatum</small></h2>${ring(summeNach(ausJahr, b => b.kategorie), "Ausgaben")}</div>
      <div class="glas flaeche"><h2>Ausgaben nach Lieferant<small>${S.jahr}, netto</small></h2>${hbalken(summeNach(ausJahr, b => b.partner).slice(0, 8))}</div>
    </div>
    <div class="glas flaeche abstand"><h2>Zuletzt erfasst</h2>${belegTabelle([...S.belege].reverse().slice(0, 8))}</div>`;
}

function belegTabelle(liste, mitAktion = true) {
  if (!liste.length) return `<div class="leer">Keine Belege</div>`;
  const z = liste.map(b => `<tr class="${b.storniert ? "storno" : ""}">
    <td><a data-akt="ansehen" data-nr="${b.nr}">${b.nr}</a><div style="margin-top:3px">${artChip(b)}${b.eigene_rechnung ? ` <span class="quelle">${esc(b.eigene_rechnung)}</span>` : ""}</div></td><td>${deDatum(b.rechnungsdatum)}</td>
    <td>${esc(b.partner)}<div class="quelle">${esc(b.rechnungsnr)}</div></td>
    <td>${b.art === "ausgabe" ? `<span class="chip" style="--f:var(--pfirsich)">${esc(b.kategorie || "Ausgabe")}</span>` : `<span class="chip" style="--f:var(--lila)">${esc(anwKurz(b.anwendung))}</span>`}</td>
    <td><span class="chip" style="--f:${b.storniert ? "var(--rot)" : FARBE[b.status]}">${b.storniert ? "storniert" : b.status}</span>
      <div class="quelle">${b.zahldatum ? deDatum(b.zahldatum) : b.faellig ? "fällig " + deDatum(b.faellig) : ""}</div></td>
    <td class="z">${eur(b.netto_ct)}</td><td class="z">${eur(b.brutto_ct)}</td>
    ${mitAktion ? `<td class="z" style="white-space:nowrap">${!b.storniert && b.status === "offen" ? `<button class="knopf klein gruen" data-akt="bezahlen" data-nr="${b.nr}">Bezahlt</button> ` : ""}
      ${!b.storniert ? `<button class="knopf klein" data-akt="stornieren" data-nr="${b.nr}">Storno</button>` : ""}</td>` : ""}</tr>`).join("");
  const g = liste.filter(b => !b.storniert);
  return `<table class="tabelle"><thead><tr><th>Beleg</th><th>Datum</th><th>Lieferant / Kunde</th><th>Zuordnung</th><th>Status</th>
    <th class="z">Netto</th><th class="z">Brutto</th>${mitAktion ? "<th></th>" : ""}</tr></thead><tbody>${z}</tbody>
    <tfoot><tr><td colspan="5">Summe (ohne Storno)</td><td class="z">${eur(summe(g))}</td><td class="z">${eur(summe(g, "brutto_ct"))}</td>${mitAktion ? "<td></td>" : ""}</tr></tfoot></table>`;
}

const LF = { monat: "", suche: "", anw: "", status: "" };
function seiteListe(art) {
  const el = $("#inhalt"), kunden = art === "kunden";
  let l = S.belege.filter(b => b.art === (kunden ? "einnahme" : "ausgabe") && imJahr(b, "rechnungsdatum"));
  if (!kunden) l = l.filter(b => b.status === "bezahlt" || b.storniert);
  if (LF.monat) l = l.filter(b => b.rechnungsdatum.slice(5, 7) === LF.monat);
  if (kunden && LF.anw) l = l.filter(b => b.anwendung === LF.anw);
  if (kunden && LF.status) l = l.filter(b => b.status === LF.status);
  if (LF.suche) l = l.filter(b => (b.partner + b.rechnungsnr + b.nr + b.kategorie).toLowerCase().includes(LF.suche.toLowerCase()));
  el.innerHTML = `<div class="filter">
      <select id="fM"><option value="">Alle Monate ${S.jahr}</option>${MONATE.map((m, i) => `<option value="${String(i + 1).padStart(2, "0")}">${m} ${S.jahr}</option>`).join("")}</select>
      ${kunden ? `<select id="fA"><option value="">Alle Anwendungen</option>${S.anwendungen.map(a => `<option value="${esc(a)}">${esc(anwKurz(a))}</option>`).join("")}</select>
        <select id="fS"><option value="">offen und bezahlt</option><option value="offen">nur offen</option><option value="bezahlt">nur bezahlt</option></select>
        <button class="knopf klein" id="neuAnw">+ Neue Anwendung</button>` : ""}
      <input id="fT" placeholder="Suchen …" style="flex:1;min-width:180px"></div>
    ${kunden ? "" : `<p class="quelle" style="margin:-6px 0 14px">Bezahlte Ausgaben, Ordner Ausgaben/${S.jahr}/${S.jahr}_MM. Offene stehen unter „Offen“.</p>`}
    <div class="glas flaeche">${belegTabelle(l)}</div>`;
  $("#fM").value = LF.monat; $("#fT").value = LF.suche;
  $("#fM").onchange = e => { LF.monat = e.target.value; seiteListe(art); };
  $("#fT").onchange = e => { LF.suche = e.target.value; seiteListe(art); };
  if (kunden) {
    $("#fA").value = LF.anw; $("#fS").value = LF.status;
    $("#fA").onchange = e => { LF.anw = e.target.value; seiteListe(art); };
    $("#fS").onchange = e => { LF.status = e.target.value; seiteListe(art); };
    $("#neuAnw").onclick = neueAnwendung;
  }
}

function neueAnwendung() {
  const d = dialog("Neue Anwendung", `<div class="felder"><label class="ganz">Name der Anwendung
    <input id="an" placeholder="z. B. Handwerksanwendung"></label></div><p class="quelle">Ordner heißt dann
    <i>Name</i>, darin pro Monat …_Einnahmen_2026_12.</p>`,
    `<button class="knopf" data-zu>Abbrechen</button><button class="knopf haupt" id="ok">Anlegen</button>`);
  $("#ok", d).onclick = async () => {
    try { const r = await api("/api/anwendung", { name: $("#an").value }); d.close(); meldung("Angelegt: " + r.name); laden(); }
    catch (e) { meldung(e.message, true); }
  };
}

function faelligTabelle(liste, farbe) {
  if (!liste.length) return `<div class="leer">Nichts offen</div>`;
  const grenzen = [[-1e9, 0, "Noch nicht fällig"], [1, 30, "1–30 Tage"], [31, 60, "31–60"], [61, 90, "61–90"], [91, 1e9, "über 90"]];
  const zeilen = summeNach(liste, b => b.partner, () => 0).map(([p]) => {
    const w = grenzen.map(([a, z]) => summe(liste.filter(b => b.partner === p && tageOffen(b) >= a && tageOffen(b) <= z), "brutto_ct"));
    return [p, w];
  });
  const max = Math.max(...zeilen.flatMap(z => z[1]));
  return `<table class="tabelle"><thead><tr><th>Lieferant / Kunde</th>${grenzen.map(g => `<th class="z">${g[2]}</th>`).join("")}<th class="z">Gesamt</th></tr></thead>
    <tbody>${zeilen.map(([p, w]) => `<tr><td>${esc(p)}</td>${w.map((v, i) => `<td class="z">${heat(v, max, i ? "255,84,104" : farbe)}</td>`).join("")}
    <td class="z"><b>${eur(w.reduce((a, b) => a + b, 0))}</b></td></tr>`).join("")}</tbody></table>`;
}

function seiteOffen(el) {
  const oa = gueltig().filter(b => b.art === "ausgabe" && b.status === "offen");
  const oe = gueltig().filter(b => b.art === "einnahme" && b.status === "offen");
  el.innerHTML = `<p class="quelle" style="margin:-6px 0 14px">Alle offenen Rechnungen, jahresübergreifend. Tage zählen ab Fälligkeit, ohne Fälligkeit ab Rechnungsdatum.</p>
    <div class="glas flaeche"><h2>Rechnungen, die ich noch bezahlen muss<small>Ordner Offen/Jahr/offen_Jahr_Monat</small></h2>${faelligTabelle(oa, "245,165,36")}</div>
    <div class="glas flaeche abstand">${belegTabelle(oa)}</div>
    <div class="glas flaeche abstand"><h2>Einnahmen, die noch nicht bezahlt sind</h2>${faelligTabelle(oe, "196,181,253")}</div>
    <div class="glas flaeche abstand">${belegTabelle(oe)}</div>`;
}

function seiteExport(el) {
  el.innerHTML = `<div class="raster r2">
    <div class="glas flaeche"><h2>Jahres-Export für den Steuerberater</h2>
      <p class="quelle">Belegliste und Zusammenfassung ${S.jahr} als CSV (Semikolon, deutsches Zahlenformat, öffnet in Excel und Numbers) und als PDF zum Lesen und Ablegen.
      Ablage in Export_Steuerberater/${S.jahr}. Zusammenfassung nach Zahlungsdatum (Einnahmen-Überschuss-Rechnung).</p>
      <button class="knopf haupt" id="exp"><i class="ic ic-export"></i>CSV und PDF ${S.jahr} erstellen</button><div id="expErg" class="abstand"></div></div>
    <div class="glas flaeche"><h2>Sicherung und Umzug</h2>
      <p class="quelle">Die Sicherung packt den ganzen Datenordner in eine ZIP-Datei neben dem Datenordner. Für den Umzug auf einen
      neuen Mac den Ordner <b>${esc(S.daten)}</b> und den Programmordner kopieren.</p>
      <button class="knopf" id="sich">Sicherung erstellen</button> <button class="knopf" id="pruef">Alles prüfen</button>
      <button class="knopf" id="finder">Datenordner öffnen</button><div id="sichErg" class="abstand"></div></div></div>
    <div id="datevKarte"></div><div id="journalKarte"></div>`;
  datevKarte($("#datevKarte")).catch(e => meldung(e.message, true));
  journalKarte($("#journalKarte"), false).catch(e => meldung(e.message, true));
  $("#exp").onclick = async () => {
    try { const r = await api("/api/export", { jahr: S.jahr });
      $("#expErg").innerHTML = r.dateien.map(d => `<div><a href="/datei/${d.split("/").map(encodeURIComponent).join("/")}" download style="color:var(--buero)">${esc(d)}</a></div>`).join(""); meldung("CSV und PDF erstellt."); }
    catch (e) { meldung(e.message, true); }
  };
  $("#sich").onclick = async () => { const r = await api("/api/sicherung", {}); $("#sichErg").innerHTML = `<div class="hinweis">Gesichert: ${esc(r.datei)}</div>`; };
  $("#pruef").onclick = async () => {
    const r = await api("/api/pruefen");
    $("#sichErg").innerHTML = r.fehler.length ? `<div class="hinweis" style="border-color:var(--rot)">${r.fehler.map(esc).join("<br>")}</div>`
      : `<div class="hinweis"><b class="plus">Alles in Ordnung.</b> Journal unverändert, alle ${S.belege.length} Dateien stimmen mit ihrer Prüfsumme überein.</div>`;
  };
  $("#finder").onclick = () => api("/api/finder", { pfad: "" });
}
