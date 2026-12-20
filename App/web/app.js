// Grundgerüst: Zustand, Server-Aufrufe, Hilfen, Navigation.
const S = { belege: [], anwendungen: [], eingang: [], kategorien: [], jahr: String(new Date().getFullYear()), seite: "uebersicht" };
const $ = (s, w = document) => w.querySelector(s);
const $$ = (s, w = document) => [...w.querySelectorAll(s)];
const FMT = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" });
const eur = ct => FMT.format((ct || 0) / 100);
const eurKurz = ct => Math.abs(ct) >= 1e7 ? (ct / 1e5).toFixed(1).replace(".", ",") + " Tsd. €" : eur(ct);
const deDatum = iso => iso ? `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}` : "";
const heute = () => new Date().toISOString().slice(0, 10);
const esc = t => String(t ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const MONATE = ["Jan", "Feb", "Mär", "Apr", "Mai", "Jun", "Jul", "Aug", "Sep", "Okt", "Nov", "Dez"];
const FARBE = { ausgabe: "var(--pfirsich)", einnahme: "var(--mint)", offen: "var(--orange)", bezahlt: "var(--gruen)" };

function ctAus(text) {
  const t = String(text || "").trim().replace(/[€\s]/g, "");
  if (!t) return null;
  const n = /,\d{1,2}$/.test(t) ? t.replace(/\./g, "").replace(",", ".") : t.replace(/,/g, "");
  const z = Number(n);
  return Number.isFinite(z) ? Math.round(z * 100) : null;
}
const ctText = ct => ct == null ? "" : (ct / 100).toFixed(2).replace(".", ",");

async function api(pfad, daten, roh) {
  const opt = daten === undefined && !roh ? {} : { method: "POST", body: roh || JSON.stringify(daten) };
  const r = await fetch(pfad, opt);
  const j = await r.json();
  if (!r.ok) throw new Error(j.fehler || "Fehler");
  return j;
}

function meldung(text, fehler) {
  const d = document.createElement("div");
  d.textContent = text;
  if (fehler) d.className = "fehler";
  $("#meldung").append(d);
  setTimeout(() => d.remove(), fehler ? 7000 : 4500);
}

const gueltig = () => S.belege.filter(b => !b.storniert);
// Tage seit Fälligkeit (ohne Fälligkeit: seit Rechnungsdatum)
const tageOffen = b => Math.floor((new Date(heute()) - new Date(b.faellig || b.rechnungsdatum)) / 864e5);

const TITEL = { uebersicht: "Übersicht", ausgaben: "Ausgaben", offen: "Offene Rechnungen", kunden: "Einnahmen",
  ordner: "Ordner", auswertung: "Auswertung", export: "Export & Sicherung", rechnungen: "Rechnungen schreiben" };

function zeigen(seite) {
  S.seite = seite || S.seite;
  $$("#menue button").forEach(b => b.classList.toggle("aktiv", b.dataset.seite === S.seite));
  $("#titel").textContent = TITEL[S.seite];
  if (window.MENUE) MENUE.aktiv(S.seite);
  const offen = gueltig().filter(b => b.status === "offen").length;
  $("#zOffen").textContent = offen || "";
  const f = { uebersicht: seiteUebersicht, ausgaben: () => seiteListe("ausgaben"), offen: seiteOffen,
    kunden: () => seiteListe("kunden"), ordner: seiteOrdner, auswertung: seiteAuswertung, export: seiteExport, rechnungen: seiteRechnungen }[S.seite];
  f($("#inhalt"));
}

async function laden() {
  Object.assign(S, await api("/api/stand"));
  const jahre = new Set([String(new Date().getFullYear()), S.jahr]);
  S.belege.forEach(b => { jahre.add(b.rechnungsdatum.slice(0, 4)); if (b.zahldatum) jahre.add(b.zahldatum.slice(0, 4)); });
  $("#jahr").innerHTML = [...jahre].sort().reverse().map(j => `<option ${j === S.jahr ? "selected" : ""}>${j}</option>`).join("");
  zeigen();
}

// Kleine Dialoge (Bezahlt, Storno, Ansehen)
function dialog(titel, rumpf, fuss) {
  $("#dlgInhalt").innerHTML = `<div class="dlg-kopf"><h2>${titel}</h2><button class="x" data-zu>×</button></div>
    <div class="dlg-rumpf">${rumpf}</div>${fuss ? `<div class="dlg-fuss">${fuss}</div>` : ""}`;
  $$("[data-zu]", $("#dlg")).forEach(b => b.onclick = () => $("#dlg").close());
  if (!$("#dlg").open) $("#dlg").showModal();
  return $("#dlg");
}

function vorschauHtml(pfad) {
  const url = "/datei/" + pfad.split("/").map(encodeURIComponent).join("/");
  return /\.(jpe?g|png|heic)$/i.test(pfad) ? `<img class="vorschau" src="${url}">` : `<iframe class="vorschau" src="${url}#navpanes=0&view=FitH"></iframe>`;
}

// Kennzeichen jedes Belegs: E-Rechnung (XML), ZUGFeRD, PDF oder Foto (06.12.2026)
const DART = { zugferd: ["ZUGFeRD", "var(--mint)"], xrechnung: ["XRechnung", "var(--cyan)"], e_xml: ["E-Rechnung XML", "var(--cyan)"], pdf: ["PDF", "var(--lila)"],
  bild: ["Foto", "var(--pfirsich)"], xml: ["XML", "var(--orange)"], kaputt: ["fehlt", "var(--rot)"] };
const artChip = b => { const a = DART[b.dateiart] || ["?", "var(--lila)"];
  return `<span class="chip" style="--f:${a[1]}" title="${esc(b.dateiart_text || "")}${b.e_rechnung ? " · gilt als E-Rechnung" : ""}">${a[0]}</span>`; };

function ansehen(nr) {
  const b = S.belege.find(x => x.nr === nr), xml = /\.xml$/i.test(b.datei), ein = b.dateiart === "zugferd";
  dialog(`${esc(b.nr)} · ${esc(b.partner)}`, (xml ? `<p>Diese Rechnung ist eine XML-Datei (${esc(b.dateiart_text)}). Die XML ist der Beleg, er bleibt unverändert gespeichert.
      ${b.lesefassung ? "Zum Lesen gibt es eine PDF-Lesefassung." : "Zum Lesen mit einem E-Rechnungs-Programm öffnen oder an den Steuerberater geben."}</p>` : vorschauHtml(b.datei)) +
    `<p class="quelle">${artChip(b)} ${esc(b.dateiart_text || "")}${ein ? " · Nicht über „Drucken als PDF“ neu speichern, sonst geht die E-Rechnung verloren. Zum Weitergeben „Herunterladen“ nehmen." : ""}<br>${esc(b.datei)}<br>SHA-256 ${esc(b.sha256)}</p>`,
    `<a class="knopf haupt" href="/datei/${b.datei.split("/").map(encodeURIComponent).join("/")}?download=1" title="Die gespeicherte Datei, Byte für Byte">Herunterladen (unverändert)</a>
     ${b.lesefassung ? `<a class="knopf" href="/api/rechnung/lesefassung?nr=${encodeURIComponent(b.eigene_rechnung)}&download=1">Lesefassung (PDF)</a>` : ""}<button class="knopf" data-finder>Im Finder zeigen</button><button class="knopf" data-zu>Schließen</button>`);
  $("[data-finder]").onclick = () => api("/api/finder", { pfad: b.datei.split("/").slice(0, -1).join("/") });
}

function bezahlen(nr) {
  const d = dialog("Als bezahlt markieren", `<div class="felder"><label class="ganz">Zahlungsdatum
    <input type="date" id="zd" value="${heute()}"></label></div><p class="quelle">Die Datei wandert vom Offen-Ordner in den
    Monatsordner. Belegnummer und Inhalt bleiben gleich.</p>`,
    `<button class="knopf" data-zu>Abbrechen</button><button class="knopf gruen" id="ok">Bezahlt</button>`);
  $("#ok", d).onclick = async () => {
    try { await api("/api/bezahlt", { nr, zahldatum: $("#zd").value }); d.close(); meldung(nr + " ist bezahlt."); laden(); }
    catch (e) { meldung(e.message, true); }
  };
}

function stornieren(nr) {
  const d = dialog("Beleg stornieren", `<p>${esc(nr)} wird als storniert markiert. Die Datei bleibt erhalten, gelöscht wird
    nichts. Danach kannst du die Rechnung richtig neu erfassen.</p><div class="felder"><label class="ganz">Grund
    <input id="sg" placeholder="z. B. Betrag falsch erfasst"></label></div>`,
    `<button class="knopf" data-zu>Abbrechen</button><button class="knopf rot" id="ok">Stornieren</button>`);
  $("#ok", d).onclick = async () => {
    try { await api("/api/storno", { nr, grund: $("#sg").value }); d.close(); meldung(nr + " storniert."); laden(); }
    catch (e) { meldung(e.message, true); }
  };
}

$$("#menue button").forEach(b => b.onclick = () => zeigen(b.dataset.seite));
/* Neues Menü wie in den anderen Flurakio-Programmen (ME05, 13.12.2026). Die Kachelreihe bleibt im HTML, ist aber ausgeblendet. */
var MENUE = FlMenue.start({   // var, damit zeigen() es über window findet
  programm: "Buchhaltung", schluessel: "buchmac_sbzu",
  logo: '<svg viewBox="0 0 94 127"><rect x="0" y="0" width="28" height="28" rx="9" fill="#2A62E0"/><rect x="33" y="0" width="28" height="28" rx="9" fill="#2A62E0"/><rect x="66" y="0" width="28" height="28" rx="9" fill="#2A62E0"/><rect x="0" y="33" width="28" height="28" rx="14" fill="#FF8A3D"/><rect x="0" y="66" width="28" height="28" rx="9" fill="#2A62E0"/><rect x="33" y="66" width="28" height="28" rx="9" fill="#2A62E0"/><rect x="0" y="99" width="28" height="28" rx="9" fill="#2A62E0"/></svg>',
  ik: (n, sz) => n === "hilfe"
    ? `<svg viewBox="0 0 24 24" width="${sz}" height="${sz}" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7M12 17h.01"/></svg>`
    : `<i class="ic ${n}" style="width:${sz}px;height:${sz}px" aria-hidden="true"></i>`,
  neu: { text: "Rechnung scannen", ik: "ic-scan" },
  gruppen: () => [["Täglich", [["uebersicht", "Übersicht", "ic-raster"], ["offen", "Offen", "ic-uhr"], ["kunden", "Einnahmen", "ic-ein"], ["ausgaben", "Ausgaben", "ic-aus"]]],
    ["Schreiben", [["rechnungen", "Rechnungen", "ic-stift"]]],
    ["Auswerten", [["auswertung", "Auswertung", "ic-chart"], ["ordner", "Ordner", "ic-ordner"], ["export", "Export", "ic-export"]]]],
  fuss: () => [["anleitung", "Anleitung", "hilfe"]],
  unten: () => [["uebersicht", "Übersicht", "ic-raster"], ["offen", "Offen", "ic-uhr"], ["ausgaben", "Ausgaben", "ic-aus"]],
  zahlen: () => ({ offen: [gueltig().filter(b => b.status === "offen").length, "o"] }),
  waehle: k => { if (k === "neu") erfassen("ausgabe"); else if (k === "anleitung") anleitung(); else zeigen(k); }
});
MENUE.aktiv(S.seite);
const themaText = () => $("#thema").setAttribute("aria-checked", document.documentElement.dataset.thema === "dunkel" ? "true" : "false");
$("#thema").onclick = () => {
  const t = document.documentElement.dataset.thema === "dunkel" ? "hell" : "dunkel";
  document.documentElement.dataset.thema = t; localStorage.setItem("thema", t); themaText();
};
themaText();
$("#anl").onclick = anleitung;
$("#jahr").onchange = e => { S.jahr = e.target.value; zeigen(); };
$("#kScan").onclick = () => erfassen("ausgabe");
$("#kKunde").onclick = () => erfassen("einnahme");
document.addEventListener("click", e => {
  const t = e.target.closest("[data-akt]");
  if (!t) return;
  ({ ansehen, bezahlen, stornieren })[t.dataset.akt](t.dataset.nr);
});
laden().catch(e => meldung(e.message, true));

// TF04 (09.12.2026): noch nicht erfasste Datei aus dem Eingang nehmen, mit Rückfrage. Erfasste Belege werden weiter nur storniert.
async function eingangLoeschen(name) {
  if (!confirm(`„${name}“ aus dem Eingang löschen?\n\nDas geht nur, solange die Datei noch nicht erfasst ist.`)) return false;
  try { await api("/api/eingang_loeschen", { name }); S.eingang = S.eingang.filter(n => n !== name); meldung("Aus dem Eingang gelöscht: " + name); return true; }
  catch (e) { meldung(e.message, true); return false; }
}

// Regel 18.12.2026: PDFs aus Export und Journal erst im Programm ansehen (pdfAnsicht in rechnungen.js), Herunterladen dort
document.addEventListener("click", e => {
  const a = e.target.closest && e.target.closest('a[download][href*="/datei/"]');
  if (!a || !/\.pdf$/i.test(a.getAttribute("href")) || typeof pdfAnsicht !== "function") return;
  e.preventDefault(); const h = a.getAttribute("href");
  pdfAnsicht(h, decodeURIComponent(h.split("/").pop()), "", [], h + "?download=1");
}, true);
