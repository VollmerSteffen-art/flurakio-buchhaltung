// Rechnung erfassen: 1. Quelle wählen (iPhone-Scan oder Datei), 2. lesen, 3. prüfen, bezahlt/offen, speichern.
let warteUhr = null;

function erfassen(art) {
  const kunde = art === "einnahme";
  const d = dialog(kunde ? "Einnahme hinzufügen" : "Rechnung scannen", `
    <div class="wahl">
      <div class="karte" id="qScan"><i class="ic ic-tel" style="width:26px;height:26px;color:var(--buero)"></i>
        <b>Mit dem iPhone scannen</b><p>Öffnet den Ordner „Eingang“ im Finder. Dort Rechtsklick → „Vom iPhone importieren“ →
        „Dokumente scannen“. Der Scan erscheint dann unten in der Liste.</p></div>
      <label class="karte" id="qDatei"><i class="ic ic-ordner" style="width:26px;height:26px;color:var(--lila)"></i>
        <b>Datei hinzufügen</b><p>PDF, E-Rechnung (XML) oder Foto aus einem beliebigen Ordner wählen oder hierher ziehen.</p>
        <input type="file" id="datei" accept=".pdf,.xml,.jpg,.jpeg,.png,.heic" hidden></label>
    </div>
    <div class="liste-eingang"><h2>Im Eingang<small>noch nicht erfasst</small></h2><div id="eing"></div></div>`,
    `<button class="knopf" data-zu>Schließen</button>`);
  const liste = () => {
    $("#eing").innerHTML = S.eingang.length ? S.eingang.map(n => `<div style="display:flex;gap:8px;align-items:stretch"><button data-n="${esc(n)}" style="flex:1"><span class="mappe" style="--f:var(--buero);width:14px;height:11px"></span>${esc(n)}
      <span style="margin-left:auto;color:var(--buero)">Erfassen →</span></button><button class="knopf klein" data-weg="${esc(n)}" title="Aus dem Eingang löschen" style="flex:none">Löschen</button></div>`).join("") : `<div class="quelle">Leer.</div>`;
    $$("#eing button[data-n]").forEach(b => b.onclick = () => pruefFenster(art, b.dataset.n));
    $$("#eing button[data-weg]").forEach(b => b.onclick = async () => { if (await eingangLoeschen(b.dataset.weg)) liste(); });
  };
  liste();
  clearInterval(warteUhr);
  warteUhr = setInterval(async () => {
    if (!$("#eing")) return clearInterval(warteUhr);
    const st = await api("/api/stand");
    if (st.eingang.join() !== S.eingang.join()) { S.eingang = st.eingang; liste(); }
  }, 2000);
  d.addEventListener("close", () => clearInterval(warteUhr), { once: true });
  $("#qScan").onclick = () => { api("/api/finder", { pfad: "Eingang" }); meldung("Finder ist offen: Rechtsklick → Vom iPhone importieren → Dokumente scannen."); };
  const hoch = async datei => {
    try { const r = await api("/api/hochladen?name=" + encodeURIComponent(datei.name), undefined, datei); S.eingang.unshift(r.name); pruefFenster(art, r.name); }
    catch (e) { meldung(e.message, true); }
  };
  $("#datei").onchange = e => e.target.files[0] && hoch(e.target.files[0]);
  const k = $("#qDatei");
  k.ondragover = e => { e.preventDefault(); k.classList.add("ueber"); };
  k.ondragleave = () => k.classList.remove("ueber");
  k.ondrop = e => { e.preventDefault(); k.classList.remove("ueber"); e.dataTransfer.files[0] && hoch(e.dataTransfer.files[0]); };
}

async function pruefFenster(art, name) {
  clearInterval(warteUhr);
  const kunde = art === "einnahme";
  const d = dialog("Erkannte Angaben prüfen", `<div class="leer">Rechnung wird gelesen …</div>`);
  let r = {};
  try { r = await api("/api/lesen?name=" + encodeURIComponent(name)); } catch (e) { meldung(e.message, true); }
  let partner = kunde ? (r.partner_kaeufer || "") : (r.partner_verkaeufer || r.partner || "");
  const sel = (id, werte, wert) => `<select id="${id}">${werte.map(([w, t]) => `<option value="${esc(w)}" ${w === wert ? "selected" : ""}>${esc(t)}</option>`).join("")}</select>`;
  d.querySelector(".dlg-rumpf").innerHTML = `<div class="pruef">
    <div>${vorschauHtml("Eingang/" + name)}<p class="quelle">Gelesen über: <b>${esc(r.quelle || "–")}</b>. Bitte jedes Feld prüfen.</p></div>
    <div class="felder">
      <label class="ganz">${kunde ? "Kunde" : "Lieferant"}<input id="fPartner" value="${esc(partner)}"></label>
      <label>Rechnungsnummer<input id="fNr" value="${esc(r.rechnungsnr || "")}"></label>
      <label>Rechnungsdatum${r.rechnungsdatum ? "" : ' <span class="nicht-erkannt">nicht erkannt, bitte eintragen</span>'}<input type="date" id="fDatum" value="${esc(r.rechnungsdatum || "")}"></label>
      <label>${kunde ? "Anwendung" : "Kategorie"}${kunde ? sel("fZu", S.anwendungen.map(a => [a, anwKurz(a)]), S.anwendungen[0])
        : sel("fZu", S.kategorien.map(k => [k, k]), "Sonstiges")}</label>
      <label>Fällig am (optional)<input type="date" id="fFaellig" value="${esc(r.faellig || "")}"></label>
      <label>Netto €<input id="fNetto" inputmode="decimal" value="${ctText(r.netto_ct)}"></label>
      <label>USt-Satz${sel("fSatz", [["19", "19 %"], ["7", "7 %"], ["0", "0 % (steuerfrei / Ausland)"]], r.satz || "19")}</label>
      <label>USt €<input id="fUst" inputmode="decimal" value="${ctText(r.ust_ct)}"></label>
      <label>Brutto €<input id="fBrutto" inputmode="decimal" value="${ctText(r.brutto_ct)}"></label>
      <div class="ganz" style="display:flex;gap:10px;align-items:center"><button class="knopf klein" id="ausBrutto">Netto und USt aus Brutto rechnen</button><span id="pruefSumme" class="quelle"></span></div>
      <div class="ganz"><div class="quelle" style="margin-bottom:6px;font-weight:600">Bezahlt oder offen?</div>
        <div class="seg offen-bez" id="fStatus"><button data-w="offen" class="an">Offen</button><button data-w="bezahlt">Bezahlt</button></div></div>
      <label id="zdBox" style="display:none">Bezahlt am<input type="date" id="fZahl" value="${heute()}"></label>
      <label class="ganz">Notiz (optional)<input id="fNotiz"></label>
      <div class="ganz quelle" id="zielInfo"></div>
    </div></div>`;
  d.querySelector(".dlg-fuss")?.remove();
  d.querySelector("#dlgInhalt").insertAdjacentHTML("beforeend", `<div class="dlg-fuss"><button class="knopf" id="zurueck">Zurück</button><button class="knopf" id="ausEingang">Aus dem Eingang löschen</button>
    <button class="knopf haupt" id="speichern">Prüfen und ablegen</button></div>`);
  let status = "offen";
  const v = id => $("#" + id).value;
  const info = () => {
    const ct = ["fNetto", "fUst", "fBrutto"].map(i => ctAus(v(i)));
    const ok = ct.every(x => x != null) && ct[0] + ct[1] === ct[2];
    $("#pruefSumme").innerHTML = ct.every(x => x != null) ? (ok ? `<span class="plus">Netto + USt = Brutto ✓</span>` : `<span class="minus">Netto + USt ergibt nicht Brutto</span>`) : "";
    const dt = v("fDatum"), ym = dt ? dt.slice(0, 4) + "_" + dt.slice(5, 7) : "JJJJ_MM", j = dt.slice(0, 4) || "JJJJ";
    const a = v("fZu"), off = status === "offen";
    $("#zielInfo").textContent = "Ablage: " + (kunde ? `Einnahmen/${a}/${j}/${a}_Einnahmen_${off ? "offen_" : ""}${ym}`
      : off ? `Offen/${j}/offen_${ym}` : `Ausgaben/${j}/${ym}`);
  };
  $$("#fStatus button").forEach(b => b.onclick = () => {
    status = b.dataset.w; $$("#fStatus button").forEach(x => x.classList.toggle("an", x === b));
    $("#zdBox").style.display = status === "bezahlt" ? "" : "none"; info();
  });
  $("#ausBrutto").onclick = () => {
    const br = ctAus(v("fBrutto")), s = Number(v("fSatz"));
    if (br == null) return meldung("Bitte zuerst den Bruttobetrag eintragen.", true);
    const n = Math.round(br / (1 + s / 100));
    $("#fNetto").value = ctText(n); $("#fUst").value = ctText(br - n); info();
  };
  $$("#dlg input, #dlg select").forEach(x => x.addEventListener("input", info));
  info();
  $("#zurueck").onclick = () => erfassen(art);
  $("#ausEingang").onclick = async () => { if (await eingangLoeschen(name)) { d.close(); laden(); } };
  $("#speichern").onclick = async () => {
    const ct = ["fNetto", "fUst", "fBrutto"].map(i => ctAus(v(i)));
    if (!v("fPartner").trim() || !v("fDatum") || ct.some(x => x == null)) return meldung("Bitte Name, Rechnungsdatum und alle drei Beträge eintragen.", true);
    if (ct[0] + ct[1] !== ct[2] && !confirm("Netto + USt ergibt nicht Brutto. Trotzdem so ablegen?")) return;
    if (status === "bezahlt" && v("fZahl") && v("fZahl") < v("fDatum") && !confirm("Bezahlt am liegt vor dem Rechnungsdatum. Bitte das Rechnungsdatum auf der Rechnung prüfen (z. B. „Date of issue“). Trotzdem so ablegen?")) return;
    const daten = { eingang: name, art, status, partner: v("fPartner").trim(), rechnungsnr: v("fNr").trim(), rechnungsdatum: v("fDatum"),
      faellig: v("fFaellig"), zahldatum: status === "bezahlt" ? v("fZahl") : "", netto_ct: ct[0], ust_ct: ct[1], brutto_ct: ct[2],
      ust_satz: v("fSatz"), notiz: v("fNotiz"), [kunde ? "anwendung" : "kategorie"]: v("fZu") };
    try {
      const b = await api("/api/erfassen", daten);
      d.close(); meldung(`Abgelegt als ${b.nr} in ${b.datei.split("/").slice(0, -1).join("/")}`); laden();
    } catch (e) { meldung(e.message, true); }
  };
}
