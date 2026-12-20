// DATEV-Export: Einstellungen (Kontenrahmen, Berater-/Mandantennummer, Konten) und Erstellen der EXTF-Dateien.
async function datevKarte(el, offen) {
  const e = await api("/api/datev");
  const zeile = (gruppe, name, wert, titel) =>
    `<label>${esc(titel || name)}<input data-g="${gruppe}" data-k="${esc(name)}" inputmode="numeric" value="${esc(wert)}"></label>`;
  el.innerHTML = `<div class="glas flaeche abstand"><h2>DATEV-Export für den Steuerberater</h2>
    <p class="quelle">Buchungsstapel im DATEV-Format (EXTF-Datei), den das Programm des Steuerberaters einlesen kann. Gebucht werden
    alle bezahlten, nicht stornierten Belege ${S.jahr} am Zahlungstag gegen das Geldkonto, je Monat eine Datei, dazu das ganze Jahr
    und ein ZIP mit den Belegdateien. Ablage in Export_Steuerberater/${S.jahr}/DATEV.</p>
    ${e.geprueft ? `<div class="hinweis abstand">Kontennummern geprüft gegen die DATEV-Kontenrahmen 2026 (SKR 03 Art.-Nr. 11174,
      SKR 04 Art.-Nr. 11175). Hardware geht auf Geringwertige Wirtschaftsgüter, teurere Geräte klärt der Steuerberater (Abschreibung).
      Vor der ersten Abgabe einmal Probe-Import beim Steuerberater. Beraternummer und Mandantennummer bekommst du von ihm.</div>`
    : `<div class="hinweis abstand" style="border-color:var(--orange)"><b class="warn">Noch ungeprüft:</b>
      Die Kontennummern sind noch nicht mit dem DATEV-Kontenplan abgeglichen.</div>`}
    <div class="felder abstand">
      <label>Kontenrahmen<select id="dSkr"><option value="03">SKR 03</option><option value="04">SKR 04</option></select></label>
      ${zeile("geldkonto", "geldkonto", e.geldkonto, "Geldkonto (Bank)")}
      <label>Beraternummer<input id="dBerater" inputmode="numeric" placeholder="vom Steuerberater" value="${esc(e.berater)}"></label>
      <label>Mandantennummer<input id="dMandant" inputmode="numeric" placeholder="vom Steuerberater" value="${esc(e.mandant)}"></label>
      <label class="ganz">Steuerschlüssel schreiben als<select id="dBu"><option value="kurz">einstellig, z. B. 9 (üblich)</option>
        <option value="vierstellig">vierstellig, z. B. 0009 (wie in der DATEV-Formatbeschreibung)</option></select></label>
    </div>
    <details class="abstand"${offen ? " open" : ""}><summary style="cursor:pointer;color:var(--buero)">Konten je Kategorie anzeigen und ändern</summary>
      <div class="felder abstand">
        ${Object.entries(e.konten).map(([k, v]) => zeile("konten", k, v)).join("")}
        ${Object.entries(e.erloese).map(([k, v]) => zeile("erloese", k, v, `Erlöse ${k} % USt`)).join("")}
      </div>
      <h3 class="abstand">Eigene Kategorien</h3>
      <p class="quelle">Fehlt Ihnen eine Kategorie, legen Sie sie hier mit dem Konto an, das Ihr Steuerberater nennt. Das Konto ändern Sie danach
      oben in der Liste und speichern. Entfernen geht nur, solange kein Beleg die Kategorie nutzt. Jede Änderung steht im Änderungsjournal.</p>
      ${(S.kategorien_eigen || []).map(k => `<div class="abstand">${esc(k)} <button class="knopf" data-weg="${esc(k)}">Entfernen</button></div>`).join("")
        || `<p class="quelle">Noch keine eigenen Kategorien.</p>`}
      <div class="felder abstand"><label>Name der Kategorie<input id="kName" maxlength="40"></label>
        <label>Konto<input id="kKonto" inputmode="numeric" placeholder="vom Steuerberater"></label></div>
      <button class="knopf abstand" id="kNeu">Kategorie hinzufügen</button></details>
    <div class="abstand"><button class="knopf" id="dSpeichern">Einstellungen speichern</button>
      <button class="knopf haupt" id="dExport"><i class="ic ic-export"></i>DATEV ${S.jahr} erstellen</button></div>
    <div id="dErg" class="abstand"></div></div>`;
  $("#dSkr").value = e.skr;
  $("#dBu").value = e.bu_format;
  const lesen = () => {
    const d = { skr: $("#dSkr").value, bu_format: $("#dBu").value, berater: $("#dBerater").value.trim(), mandant: $("#dMandant").value.trim(), konten: {}, erloese: {} };
    el.querySelectorAll("input[data-g]").forEach(i => {
      if (i.dataset.g === "geldkonto") d.geldkonto = i.value.trim(); else d[i.dataset.g][i.dataset.k] = i.value.trim();
    });
    return d;
  };
  const speichern = async () => { await api("/api/datev", lesen()); };
  $("#dSpeichern").onclick = async () => {
    try { const skrAlt = e.skr; await speichern(); meldung("DATEV-Einstellungen gespeichert.");
      if ($("#journalKarte")) journalKarte($("#journalKarte"), S.export_gesperrt).catch(() => {});
      if ($("#dSkr").value !== skrAlt) datevKarte(el); }
    catch (x) { meldung(x.message, true); }
  };
  $("#dSkr").onchange = () => $("#dSpeichern").click();
  const kat = async daten => {   // eigene Kategorie anlegen oder entfernen, dann Liste und Journal neu zeigen
    try { await api("/api/kategorie", daten); Object.assign(S, await api("/api/stand")); await datevKarte(el, true);
      if ($("#journalKarte")) journalKarte($("#journalKarte"), S.export_gesperrt).catch(() => {});
      meldung(daten.aktion === "neu" ? `Kategorie „${daten.name}“ angelegt.` : `Kategorie „${daten.name}“ entfernt.`); }
    catch (x) { meldung(x.message, true); }
  };
  $("#kNeu").onclick = () => kat({ aktion: "neu", name: $("#kName").value, konto: $("#kKonto").value });
  el.querySelectorAll("[data-weg]").forEach(b => b.onclick = () => {
    if (confirm(`Kategorie „${b.dataset.weg}“ entfernen?`)) kat({ aktion: "entfernen", name: b.dataset.weg }); });
  $("#dExport").onclick = async () => {
    try {
      await speichern();
      const r = await api("/api/datev_export", { jahr: S.jahr });
      const link = d => `<div><a href="/datei/${d.split("/").map(encodeURIComponent).join("/")}" download style="color:var(--buero)">${esc(d)}</a></div>`;
      $("#dErg").innerHTML = `<div class="hinweis">${r.buchungen} Buchungen im Jahr ${S.jahr}.
        ${r.ohne_berater ? "<br><b class='warn'>Ohne Berater- und Mandantennummer</b> (Platzhalter 1001 und 1 eingesetzt)." : ""}</div>`
        + r.dateien.map(link).join("");
      meldung("DATEV-Export erstellt.");
    } catch (x) { meldung(x.message, true); }
  };
}
