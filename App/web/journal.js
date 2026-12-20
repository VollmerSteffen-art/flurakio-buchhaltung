// Änderungsjournal zum Ansehen (nur lesen) und Herunterladen als CSV und PDF (04.12.2026).
// Darin steht jede Erfassung, Zahlung, Stornierung und jede Änderung an Kategorien und DATEV-Konten, mit Zeitpunkt.
async function journalKarte(el, gesperrt) {
  const r = await api("/api/journal");
  const z = r.zeilen.slice().reverse();
  let alle = false;
  const zeit = t => `${deDatum(t.slice(0, 10))} ${t.slice(11, 16)}`;
  const tabelle = () => z.length ? `<table class="tabelle"><thead><tr><th>Nr.</th><th>Zeitpunkt, Vorgang</th><th>Beschreibung</th></tr></thead>
    <tbody>${(alle ? z : z.slice(0, 25)).map(x => `<tr><td style="vertical-align:top">${x.lfd}</td><td style="white-space:nowrap;vertical-align:top">${zeit(x.zeit)}
    <br><small style="color:var(--leise)">${esc(x.art)}</small></td><td style="min-width:220px">${esc(x.text)}</td></tr>`).join("")}</tbody></table>`
    : `<p class="quelle">Noch keine Einträge. Der erste entsteht, sobald Sie einen Beleg erfassen.</p>`;
  el.innerHTML = `<div class="glas flaeche abstand"><h2>Änderungsjournal</h2>
    <p class="quelle">Hier steht alles, was in Ihrer Buchhaltung passiert ist, mit Zeitpunkt: erfasst, bezahlt, storniert, Dateien verschoben,
    Kategorien und DATEV-Konten geändert. Das Journal lässt sich nicht bearbeiten oder löschen. Jede Zeile trägt die Prüfsumme der Zeile davor,
    eine nachträgliche Änderung würde „Alles prüfen“ sofort melden. Das Neueste steht oben.</p>
    ${r.fehler.length ? `<div class="hinweis abstand" style="border-color:var(--rot)">${r.fehler.map(esc).join("<br>")}</div>`
      : `<div class="hinweis abstand"><b class="plus">Geprüft:</b> Journal unverändert, ${z.length} Einträge.</div>`}
    <div id="jTab" class="abstand" style="overflow-x:auto">${tabelle()}</div>
    <div class="abstand">${z.length > 25 ? `<button class="knopf" id="jAlle">Alle ${z.length} Einträge zeigen</button> ` : ""}
      <button class="knopf haupt" id="jExp"><i class="ic ic-export"></i>Als CSV und PDF herunterladen</button></div>
    <div id="jErg" class="abstand"></div></div>`;
  if ($("#jAlle")) $("#jAlle").onclick = () => { alle = true; $("#jTab").innerHTML = tabelle(); $("#jAlle").remove(); };
  if (gesperrt) $("#jExp").disabled = true;
  $("#jExp").onclick = async () => {
    try {
      const x = await api("/api/journal_export", {});
      $("#jErg").innerHTML = x.dateien.map(d => `<div><a href="/datei/${d.split("/").map(encodeURIComponent).join("/")}" download
        style="color:var(--buero)">${esc(d.split("/").pop())}</a></div>`).join("");
      meldung("Änderungsjournal erstellt.");
    } catch (e) { meldung(e.message, true); }
  };
}
