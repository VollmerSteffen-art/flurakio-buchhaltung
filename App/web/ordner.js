// Ordner-Ansicht: Baum wie im Finder, Pastellfarben je Bereich, Vorschau rechts.
const ORDNERFARBE = { Ausgaben: "var(--pfirsich)", Offen: "var(--gelb)", Einnahmen: "var(--lila)", Eingang: "var(--buero)", Export_Steuerberater: "var(--cyan)" };

function zaehlen(k) { return k.dateien.length + k.ordner.reduce((a, o) => a + zaehlen(o), 0); }

function knotenHtml(k, farbe, tiefe) {
  const f = ORDNERFARBE[k.name] || farbe;
  const kinder = k.ordner.map(o => knotenHtml(o, f, tiefe + 1)).join("") +
    k.dateien.map(d => `<div class="datei" data-pfad="${esc(d.pfad)}"><i class="ic ic-aus" style="width:13px;height:13px;color:${f}"></i>${esc(d.name)}</div>`).join("");
  return `<details ${tiefe < 1 ? "open" : ""}><summary><span class="mappe" style="--f:${f}"></span>${esc(k.name)}<span class="anz">${zaehlen(k)}</span></summary>${kinder}</details>`;
}

async function seiteOrdner(el) {
  const b = await api("/api/ordner");
  el.innerHTML = `<div class="ordner-ansicht">
    <div class="glas baum">${b.ordner.map(o => knotenHtml(o, "var(--leise)", 0)).join("")}
      ${b.dateien.map(d => `<div class="datei" data-pfad="${esc(d.pfad)}" style="margin-left:4px">${esc(d.name)}</div>`).join("")}</div>
    <div class="glas flaeche" id="ov"><div class="leer">Datei links anklicken, um sie anzusehen.<br><br>
      Daten liegen in ${esc(S.daten)}</div></div></div>`;
  $$(".baum .datei", el).forEach(d => d.onclick = () => {
    $$(".baum .datei.an").forEach(x => x.classList.remove("an"));
    d.classList.add("an");
    const p = d.dataset.pfad, beleg = S.belege.find(x => x.datei === p);
    const ordner = p.split("/").slice(0, -1).join("/");
    $("#ov").innerHTML = `<h2>${esc(p.split("/").pop())}<small>${esc(ordner)}</small></h2>
      ${/\.(csv|md|xml)$/i.test(p) ? `<iframe class="vorschau" style="background:var(--bg2)" src="/datei/${p.split("/").map(encodeURIComponent).join("/")}"></iframe>` : vorschauHtml(p)}
      <div class="filter abstand">${beleg ? `<span class="chip" style="--f:${FARBE[beleg.status]}">${beleg.nr} · ${beleg.status}</span>
        <b>${eur(beleg.brutto_ct)}</b>` : ""}<button class="knopf klein" id="fz">Im Finder zeigen</button>
        ${p.split("/")[0] === "Eingang" && p.split("/").length === 2 ? `<button class="knopf klein" id="ovWeg">Aus dem Eingang löschen</button>` : ""}</div>`;
    $("#fz").onclick = () => api("/api/finder", { pfad: ordner });
    if ($("#ovWeg")) $("#ovWeg").onclick = async () => { if (await eingangLoeschen(p.split("/")[1])) seiteOrdner(el); };
  });
}
