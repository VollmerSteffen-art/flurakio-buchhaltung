// Rechnungen schreiben (06.12.2026): Firmendaten, Kunden, Entwürfe, festschreiben, herunterladen. Kein Versand über den Server.
const RF = { zugferd: "ZUGFeRD", xrechnung: "XRechnung + PDF" };
const RZ = { d: null };
const WARN_ANSEHEN = "Bitte beachten: Dieses PDF nicht über „Drucken“ → „Als PDF sichern“ neu speichern und nicht in einem anderen Programm bearbeiten.\n\n" +
  "Dabei geht die eingebettete E-Rechnung verloren, die Datei ist danach keine gültige E-Rechnung mehr.\n\n" +
  "Zum Verschicken und Aufbewahren immer „Herunterladen“ nehmen. Ein Papierausdruck ist nur eine Lesekopie.\n\nTrotzdem ansehen?";
const dl = pfad => "/datei/" + pfad.split("/").map(encodeURIComponent).join("/") + "?download=1";
const fmtChip = f => `<span class="chip" style="--f:${f === "zugferd" ? "var(--mint)" : f === "xrechnung" ? "var(--cyan)" : "var(--lila)"}">${esc(RF[f] || f)}</span>`;

async function seiteRechnungen(el) {
  el = el || $("#inhalt");
  RZ.d = await api("/api/rechnungen");
  const d = RZ.d, kd = id => d.kunden.find(k => k.id === id) || {};
  const summeE = e => e.positionen.reduce((s, p) => s + Math.round((+p.menge || 0) * Math.round((+p.preis || 0) * 100) * (100 - (+p.rabatt || 0)) / 100), 0);
  el.innerHTML = `
    ${d.firma_fehlt.length ? `<div class="glas flaeche abstand" style="border-left:4px solid var(--orange)"><h2>Erst Ihre Firmendaten eintragen</h2>
      <p>Diese Angaben müssen auf jeder Rechnung stehen: ${d.firma_fehlt.map(x => esc(x.replace("Meine Firmendaten: ", ""))).join(", ")}.</p>
      <button class="knopf haupt" id="rFirma2">Meine Firmendaten</button></div>` : ""}
    ${(d.warnungen || []).map(w => `<div class="glas flaeche abstand" style="border-left:4px solid var(--orange)"><h2>Achtung E-Rechnung</h2><p>${esc(w)}</p>
      <button class="knopf" data-firma>Meine Firmendaten</button></div>`).join("")}
    <div class="filter"><button class="knopf haupt" id="rNeu">+ Neue Rechnung</button><button class="knopf" id="rKunden">Kunden (${d.kunden.length})</button>
      <button class="knopf" id="rFirma">Meine Firmendaten</button></div>
    <p class="quelle" style="margin:-6px 0 14px">Verschickt wird nichts über dieses Programm. Sie laden die fertige Rechnung herunter und schicken sie selbst per Mail.
      Standardformat: ${esc(RF[d.firma.format] || "ZUGFeRD")}, je Kunde und je Rechnung umstellbar.</p>
    <div class="glas flaeche abstand"><h2>Entwürfe<small>noch ohne Nummer, änderbar</small></h2>
      ${d.entwuerfe.length ? `<table class="tabelle"><thead><tr><th>Kunde</th><th>Datum</th><th>Format</th><th class="z">Netto</th><th></th></tr></thead><tbody>
      ${d.entwuerfe.map(e => `<tr><td>${esc(kd(e.kunde_id).name || "?")}${e.art === "storno" ? `<div class="quelle">Stornorechnung zu ${esc(e.bezug)}</div>` : ""}</td><td>${deDatum(e.datum)}</td>
        <td>${fmtChip(e.format)}</td><td class="z">${eur((e.art === "storno" ? -1 : 1) * summeE(e))}</td>
        <td><div style="display:flex;flex-wrap:wrap;gap:6px;justify-content:flex-end"><button class="knopf klein" data-re="bearbeiten" data-id="${e.id}">Bearbeiten</button>
        <button class="knopf klein" data-re="vorschau" data-id="${e.id}">Vorschau</button>
        <button class="knopf klein gruen" data-re="fest" data-id="${e.id}">Festschreiben …</button>
        <button class="knopf klein rot" data-re="weg" data-id="${e.id}" title="Entwurf löschen">×</button></div></td></tr>`).join("")}</tbody></table>` : `<div class="leer">Keine Entwürfe</div>`}</div>
    <div class="glas flaeche"><h2>Geschriebene Rechnungen<small>festgeschrieben, unveränderbar, als Einnahme abgelegt</small></h2>
      ${d.liste.length ? `<div style="overflow-x:auto"><table class="tabelle"><thead><tr><th>Nummer</th><th>Kunde</th><th>Datum</th><th>Format</th><th class="z">Brutto</th><th>Status</th><th></th></tr></thead><tbody>
      ${[...d.liste].reverse().map(r => `<tr class="${r.storniert ? "storno" : ""}"><td style="white-space:nowrap"><b>${esc(r.rechnungsnr)}</b><div class="quelle">Beleg ${esc(r.nr)}${r.bezug ? " · Storno zu " + esc(r.bezug) : ""}${r.storno_von ? " · storniert durch " + esc(r.storno_von) : ""}</div></td>
        <td>${esc(r.kunde.name)}<div class="quelle">${esc(r.kunde.kundennr)}</div></td><td>${deDatum(r.datum)}</td><td>${fmtChip(r.format)}</td>
        <td class="z">${eur(r.brutto_ct)}</td><td><span class="chip" style="--f:${FARBE[r.status] || "var(--lila)"}">${esc(r.status)}</span></td>
        <td><div style="display:flex;flex-wrap:wrap;gap:6px;justify-content:flex-end"><a class="knopf klein haupt" href="${dl(r.datei)}" title="Die gespeicherte Datei, unverändert">Herunterladen${r.format === "xrechnung" ? " (XML)" : " (PDF)"}</a>
        ${r.lesefassung ? `<a class="knopf klein" href="/api/rechnung/lesefassung?nr=${encodeURIComponent(r.rechnungsnr)}&download=1">Lesefassung</a>` : ""}
        <button class="knopf klein" data-re="ansehen" data-nr="${esc(r.rechnungsnr)}">Ansehen</button>
        ${r.art === "rechnung" && !r.storno_von ? `<button class="knopf klein rot" data-re="storno" data-nr="${esc(r.rechnungsnr)}">Storno …</button>` : ""}</div></td></tr>`).join("")}</tbody></table></div>` : `<div class="leer">Noch keine Rechnungen geschrieben</div>`}</div>`;
  $("#rNeu").onclick = () => d.kunden.length ? rechnungEditor() : (meldung("Bitte zuerst einen Kunden anlegen.", true), kundenDialog());
  $("#rKunden").onclick = () => kundenDialog();
  $("#rFirma").onclick = firmaDialog; if ($("#rFirma2")) $("#rFirma2").onclick = firmaDialog; document.querySelectorAll("[data-firma]").forEach(b => b.onclick = firmaDialog);
  $$("[data-re]", el).forEach(b => b.onclick = () => ({
    bearbeiten: () => rechnungEditor(d.entwuerfe.find(e => e.id === b.dataset.id)),
    vorschau: () => pdfAnsicht("/api/rechnung/vorschau?id=" + b.dataset.id, "Vorschau des Entwurfs", "Noch ohne Nummer und ohne eingebettete E-Rechnung. Nicht verschicken.",
      [["Festschreiben", () => festschreiben(b.dataset.id, true)]]),
    fest: () => festschreiben(b.dataset.id),
    weg: async () => { if (confirm("Entwurf löschen? (Er hat noch keine Nummer, es entsteht keine Lücke.)")) { await api("/api/rechnung/entwurf_loeschen", { id: b.dataset.id }); seiteRechnungen(); } },
    ansehen: () => { const r = d.liste.find(x => x.rechnungsnr === b.dataset.nr);
      pdfAnsicht(r.format === "xrechnung" ? "/api/rechnung/lesefassung?nr=" + encodeURIComponent(r.rechnungsnr) : "/datei/" + r.datei.split("/").map(encodeURIComponent).join("/"),
        r.rechnungsnr + (r.format === "xrechnung" ? " (Lesefassung)" : ""), WARN_ANSEHEN.split("\n\n")[0], [], dl(r.datei)); },
    storno: () => stornoRechnung(b.dataset.nr),
  })[b.dataset.re]());
}

function firmaDialog() {
  const f = RZ.d.firma, i = (k, t, extra = "") => `<label>${t}<input id="f_${k}" value="${esc(f[k] || "")}" ${extra}></label>`;
  const d = dialog("Meine Firmendaten", `<p class="quelle">Stehen als Absender auf jeder Rechnung. Pflicht: Name, Anschrift, Steuernummer oder USt-IdNr., IBAN.
    Änderungen gelten nur für neue Rechnungen.</p><div class="felder">
    ${i("firma", "Name der Firma *")}${i("absender_name", "Ansprechperson")}${i("strasse", "Straße und Hausnummer *")}${i("plz", "PLZ *", 'maxlength="5" inputmode="numeric"')}${i("ort", "Ort *")}
    ${i("telefon", "Telefon")}${i("email", "E-Mail (Pflicht für XRechnung)", 'type="email"')}${i("steuernr", "Steuernummer")}${i("ustid", "USt-IdNr.")}
    ${i("bank_inhaber", "Kontoinhaber (leer = Firma)")}${i("bank_iban", "IBAN *")}${i("bank_bic", "BIC")}${i("bank_name", "Bank")}
    ${i("ust_satz", "Umsatzsteuersatz in %", 'inputmode="decimal"')}${i("zahlungsziel", "Zahlungsziel in Tagen", 'inputmode="numeric"')}
    <label>Standardformat für neue Kunden<select id="f_format">${Object.entries(RF).map(([k, v]) => `<option value="${k}" ${f.format === k ? "selected" : ""}>${v}${k === "zugferd" ? " (empfohlen)" : ""}</option>`).join("")}</select></label>
    <label class="ganz"><span><input type="checkbox" id="f_kleinunternehmer" ${f.kleinunternehmer ? "checked" : ""}> Kleinunternehmer (§ 19 UStG, keine Umsatzsteuer auf der Rechnung)</span></label>
    ${i("kleinunternehmer_text", "Hinweistext Kleinunternehmer (leer = Standardtext)")}</div>`,
    `<button class="knopf" data-zu>Abbrechen</button><button class="knopf haupt" id="ok">Speichern</button>`);
  $("#ok", d).onclick = async () => {
    const x = {}; $$("[id^=f_]", d).forEach(e => x[e.id.slice(2)] = e.type === "checkbox" ? e.checked : e.value);
    try { await api("/api/rechnung/firma", x); d.close(); meldung("Firmendaten gespeichert."); seiteRechnungen(); } catch (e) { meldung(e.message, true); }
  };
}

function kundenDialog(k) {
  const ks = RZ.d.kunden, i = (f, t, extra = "") => `<label>${t}<input id="k_${f}" value="${esc((k || {})[f] || "")}" ${extra}></label>`;
  const d = dialog(k ? "Kunde bearbeiten" : "Kunden", `${!k && ks.length ? `<table class="tabelle"><tbody>${ks.map(x => `<tr><td><b>${esc(x.name)}</b><div class="quelle">${esc(x.kundennr)} · ${esc([x.strasse, x.plz, x.ort].filter(Boolean).join(", "))}</div></td>
      <td>${fmtChip(x.format)}</td><td class="z"><button class="knopf klein" data-kb="${x.id}">Bearbeiten</button></td></tr>`).join("")}</tbody></table><h3 style="margin-top:14px">Neuer Kunde</h3>` : ""}
    <div class="felder">${i("name", "Name *")}${i("zusatz", "Zusatz (z. B. z. Hd.)")}${i("strasse", "Straße und Hausnummer *")}${i("plz", "PLZ *", 'maxlength="5" inputmode="numeric"')}${i("ort", "Ort *")}
    ${i("email", "E-Mail (Pflicht für XRechnung)", 'type="email"')}${i("leitweg_id", "Leitweg-ID (nur Behörden)")}
    <label>Rechnungsformat<select id="k_format">${Object.entries(RF).map(([f, v]) => `<option value="${f}" ${((k || {}).format || RZ.d.firma.format) === f ? "selected" : ""}>${v}</option>`).join("")}</select></label></div>
    <p class="quelle">ZUGFeRD: ein PDF, in dem die E-Rechnung steckt (passt für fast alle Firmen). XRechnung + PDF: für Behörden und Kunden, die ausdrücklich XRechnung verlangen.</p>`,
    `<button class="knopf" data-zu>Schließen</button><button class="knopf haupt" id="ok">${k ? "Speichern" : "Kunde anlegen"}</button>`);
  $$("[data-kb]", d).forEach(b => b.onclick = () => kundenDialog(ks.find(x => x.id === b.dataset.kb)));
  $("#ok", d).onclick = async () => {
    const x = { id: (k || {}).id }; $$("[id^=k_]", d).forEach(e => x[e.id.slice(2)] = e.value);
    try { await api("/api/rechnung/kunde", x); meldung("Kunde gespeichert."); await seiteRechnungen(); kundenDialog(); } catch (e) { meldung(e.message, true); }
  };
}

function rechnungEditor(e) {
  const D = RZ.d; e = e || { kunde_id: D.kunden[0].id, datum: heute(), leistungsdatum: heute(), format: "", bereich: D.bereiche[0], positionen: [{ menge: "1", einheit: "Stück" }], text: "" };
  const kopt = D.kunden.map(k => `<option value="${k.id}" ${k.id === e.kunde_id ? "selected" : ""}>${esc(k.name)} (${esc(k.kundennr)})</option>`).join("");
  const d = dialog(e.id ? "Entwurf bearbeiten" : "Neue Rechnung", `<div class="felder">
    <label>Kunde *<select id="eK">${kopt}</select></label>
    <label>Format der E-Rechnung<select id="eF">${Object.entries(RF).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select><span class="quelle" id="eFi"></span></label>
    <label>Rechnungsdatum<input type="date" id="eD" value="${esc(e.datum)}"></label><label>Fällig am (leer = Zahlungsziel)<input type="date" id="eFr" value="${esc(e.frist || "")}"></label>
    <label>Leistungsdatum * (oder Zeitraum)<input type="date" id="eL" value="${esc(e.leistungsdatum || "")}"></label>
    <label>Leistungszeitraum von / bis<span style="display:flex;gap:6px"><input type="date" id="eZv" value="${esc(e.zeitraum_von || "")}"><input type="date" id="eZb" value="${esc(e.zeitraum_bis || "")}"></span></label>
    <label>Bereich (Einnahmen-Ordner)<select id="eB">${D.bereiche.map(b => `<option ${b === e.bereich ? "selected" : ""}>${esc(b)}</option>`).join("")}</select></label></div>
    <table class="tabelle" id="eP"><thead><tr><th>Bezeichnung *</th><th style="width:70px">Menge</th><th style="width:90px">Einheit</th><th style="width:100px">Preis netto €</th><th style="width:70px">Rabatt %</th><th></th></tr></thead><tbody></tbody></table>
    <p><button class="knopf klein" id="eNeu">+ Position</button> <span class="quelle" id="eS"></span></p>
    <div class="felder"><label class="ganz">Text unter den Positionen (freiwillig)<textarea id="eT" rows="2">${esc(e.text || "")}</textarea></label></div><div id="eFehlt" class="quelle"></div>`,
    `<button class="knopf" data-zu>Abbrechen</button><button class="knopf haupt" id="ok">Entwurf speichern</button>`);
  const tb = $("#eP tbody", d);
  const zeile = p => { const tr = document.createElement("tr");
    tr.innerHTML = `<td><input class="pb" value="${esc(p.bezeichnung || "")}"><input class="pbs quelle" placeholder="Beschreibung (freiwillig)" value="${esc(p.beschreibung || "")}"></td>
      <td><input class="pm" inputmode="decimal" value="${esc(String(p.menge || "1").replace(".", ","))}"></td><td><input class="pe" value="${esc(p.einheit || "Stück")}"></td>
      <td><input class="pp" inputmode="decimal" value="${esc(String(p.preis || "").replace(".", ","))}"></td><td><input class="pr" inputmode="decimal" value="${esc(String(p.rabatt && +p.rabatt ? p.rabatt : "").replace(".", ","))}"></td>
      <td><button class="knopf klein rot">×</button></td>`;
    tr.querySelector("button").onclick = () => { tr.remove(); rechne(); }; tr.querySelectorAll("input").forEach(x => x.oninput = rechne); tb.append(tr); };
  const pos = () => $$("tr", tb).map(tr => ({ bezeichnung: tr.querySelector(".pb").value, beschreibung: tr.querySelector(".pbs").value, menge: tr.querySelector(".pm").value.replace(",", "."),
    einheit: tr.querySelector(".pe").value, preis: tr.querySelector(".pp").value.replace(/\./g, "").replace(",", "."), rabatt: tr.querySelector(".pr").value.replace(",", ".") }));
  const rechne = () => { const n = pos().reduce((s, p) => s + Math.round((+p.menge || 0) * Math.round((+p.preis || 0) * 100) * (100 - (+p.rabatt || 0)) / 100), 0);
    $("#eS", d).textContent = "Netto " + eur(n) + " (Vorschau, maßgeblich ist die Rechnung beim Festschreiben)"; };
  const std = () => (D.kunden.find(k => k.id === $("#eK", d).value) || {}).format || D.firma.format;
  const fInfo = () => { const f = $("#eF", d).value; $("#eFi", d).innerHTML = (f === "zugferd" ? "Ein PDF mit eingebetteter E-Rechnung." : "XML-Datei plus PDF-Lesefassung.") + (f !== std() ? ` <b style="color:var(--orange)">Abweichend von der Vorgabe des Kunden (${RF[std()]}).</b>` : ""); };
  $("#eF", d).value = e.format || std(); $("#eF", d).onchange = fInfo; $("#eK", d).onchange = () => { if (!e.id) $("#eF", d).value = std(); fInfo(); }; fInfo();
  e.positionen.forEach(zeile); rechne(); $("#eNeu", d).onclick = () => { zeile({}); rechne(); };
  $("#ok", d).onclick = async () => {
    try {
      const r = await api("/api/rechnung/entwurf", { id: e.id, kunde_id: $("#eK", d).value, format: $("#eF", d).value, datum: $("#eD", d).value, frist: $("#eFr", d).value,
        leistungsdatum: $("#eL", d).value, zeitraum_von: $("#eZv", d).value, zeitraum_bis: $("#eZb", d).value, bereich: $("#eB", d).value, text: $("#eT", d).value, positionen: pos() });
      d.close(); meldung(r.fehlt.length ? "Entwurf gespeichert. Vor dem Festschreiben fehlt noch: " + r.fehlt.join("; ") : "Entwurf gespeichert, vollständig."); seiteRechnungen();
    } catch (x) { meldung(x.message, true); }
  };
}

// PDF-Ansicht im Programm (18.12.2026): jedes PDF erst hier ansehen. knoepfe = [[Text, Funktion]], der erste ist der Hauptknopf
function pdfAnsicht(url, titel, hinweis, knoepfe, download) {
  const d = dialog(esc(titel), `${hinweis ? `<p class="quelle" style="margin:0 0 10px">${esc(hinweis)}</p>` : ""}<iframe class="vorschau" style="height:72vh" src="${url}#navpanes=0&view=FitH"></iframe>`,
    `<button class="knopf" data-zu>Schließen</button>${download ? `<a class="knopf" href="${download}">Herunterladen</a>` : ""}${knoepfe.map((k, i) => `<button class="knopf ${i ? "" : "gruen"}" data-pk="${i}">${esc(k[0])}</button>`).join("")}`);
  d.querySelectorAll("[data-pk]").forEach(b => b.onclick = () => { d.close(); knoepfe[+b.dataset.pk][1](); });
  return d;
}

async function festschreiben(id, gesehen) {
  const e = RZ.d.entwuerfe.find(x => x.id === id), f = await api("/api/rechnung/fehlt?id=" + id);
  if (f.fehlt.length) return dialog("Noch nicht vollständig", `<p>Vor dem Festschreiben fehlt noch:</p><ul>${f.fehlt.map(x => `<li>${esc(x)}</li>`).join("")}</ul>`, `<button class="knopf" data-zu>OK</button>`);
  if (!gesehen) return pdfAnsicht("/api/rechnung/vorschau?id=" + id, "Erst ansehen: Vorschau der Rechnung", "So wird die Rechnung aussehen, beim Festschreiben bekommt sie ihre Nummer.",
    [["Passt, weiter zum Festschreiben", () => festschreiben(id, true)]]);   // Regel 18.12.2026: immer erst die PDF-Ansicht
  const d = dialog("Rechnung festschreiben", `${(RZ.d.warnungen || []).map(w => `<p style="border-left:4px solid var(--orange);padding-left:10px"><b>Achtung:</b> ${esc(w)}</p>`).join("")}<p>Danach ist die Rechnung endgültig:</p><ul>
    <li>Format: ${fmtChip(e.format)} ${e.format === "zugferd" ? "(ein PDF mit eingebetteter E-Rechnung)" : "(XML-Datei ist die Rechnung, dazu ein PDF zum Lesen)"}</li>
    <li>Sie bekommt die nächste freie Nummer. Nummer, Inhalt und Format lassen sich nicht mehr ändern.</li>
    <li>Die Datei wird mit Prüfsumme als Einnahme „offen“ abgelegt und bleibt Byte für Byte gleich, auch bei jedem späteren Herunterladen.</li>
    <li>Fehler korrigieren Sie danach nur mit einer Stornorechnung.</li></ul>`,
    `<button class="knopf" data-zu>Abbrechen</button><button class="knopf gruen" id="ok">Endgültig festschreiben</button>`);
  $("#ok", d).onclick = async () => {
    try {
      const r = await api("/api/rechnung/festschreiben", { id });
      dialog(`${esc(r.rechnungsnr)} ist festgeschrieben`, `<p>Abgelegt als Beleg ${esc(r.nr)} (${fmtChip(r.format)}).</p>
        <p><b>Jetzt herunterladen und selbst per Mail an den Kunden schicken.</b> Die Datei unverändert anhängen, nicht neu drucken oder umwandeln.</p>
        ${r.format === "xrechnung" ? "<p class=\"quelle\">Schicken Sie die XML-Datei. Die PDF-Lesefassung können Sie zusätzlich mitschicken.</p>" : ""}`,
        `<a class="knopf haupt" href="${dl(r.datei)}">${r.format === "xrechnung" ? "XML herunterladen" : "PDF herunterladen"}</a>
        ${r.lesefassung ? `<a class="knopf" href="/api/rechnung/lesefassung?nr=${encodeURIComponent(r.rechnungsnr)}&download=1">Lesefassung (PDF)</a>` : ""}<button class="knopf" data-zu>Fertig</button>`);
      await laden(); if (S.seite === "rechnungen") seiteRechnungen();
    } catch (x) { meldung(x.message, true); }
  };
}

async function stornoRechnung(nr) {
  if (!confirm(`Zu ${nr} eine Stornorechnung anlegen?\n\nSie entsteht als Entwurf mit denselben Positionen und negativen Beträgen. Erst beim Festschreiben bekommt sie eine eigene Nummer (SR-…). Die ursprüngliche Rechnung bleibt unverändert erhalten.`)) return;
  try { await api("/api/rechnung/storno", { rechnungsnr: nr }); meldung("Stornorechnung als Entwurf angelegt."); seiteRechnungen(); } catch (x) { meldung(x.message, true); }
}
