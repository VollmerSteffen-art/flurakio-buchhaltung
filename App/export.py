"""Jahres-Export für den Steuerberater (CSV, deutsches Excel-Format) und Sicherung als ZIP."""
import csv
import datetime
import zipfile
from pathlib import Path

from ablage import euro

SPALTEN = ["Belegnummer", "Art", "Status", "Rechnungsdatum", "Fälligkeit", "Zahlungsdatum", "EÜR-Jahr",
           "Lieferant / Kunde", "Rechnungsnummer", "Anwendung", "Kategorie", "Netto EUR", "USt-Satz %",
           "USt EUR", "Brutto EUR", "Storniert", "Storno-Grund", "Notiz", "Datei", "SHA-256",
           "Dateiart", "E-Rechnung", "Format eigene Rechnung"]   # letzte drei seit 06.12.2026, hinten angehängt, damit alte Auswertungen weiter passen
MONATE = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober",
          "November", "Dezember"]


def _de(iso):
    return f"{iso[8:10]}.{iso[5:7]}.{iso[:4]}" if iso else ""


def _schreiben(pfad, zeilen):
    with open(pfad, "w", encoding="utf-8-sig", newline="") as f:
        csv.writer(f, delimiter=";", quoting=csv.QUOTE_MINIMAL).writerows(zeilen)


def jahr_export(ablage, jahr):
    jahr = str(int(jahr))
    belege = [b for b in ablage.belege()
              if b["rechnungsdatum"][:4] == jahr or (b.get("zahldatum") or "")[:4] == jahr]
    belege.sort(key=lambda b: (b["art"], b["nr"]))
    ziel = ablage.w / "Export_Steuerberater" / jahr
    ziel.mkdir(parents=True, exist_ok=True)
    zeilen = [SPALTEN]
    for b in belege:
        zeilen.append([b["nr"], "Ausgabe" if b["art"] == "ausgabe" else "Einnahme", b["status"],
                       _de(b["rechnungsdatum"]), _de(b.get("faellig")), _de(b.get("zahldatum")),
                       (b.get("zahldatum") or "")[:4], b["partner"], b["rechnungsnr"], b.get("anwendung", ""),
                       b.get("kategorie", ""), euro(b["netto_ct"]), str(b["ust_satz"]).replace(".", ","),
                       euro(b["ust_ct"]), euro(b["brutto_ct"]), "ja" if b["storniert"] else "nein",
                       b["storno_grund"], b.get("notiz", ""), b["datei"], b["sha256"],
                       b.get("dateiart_text", ""), "ja" if b.get("e_rechnung") else "nein", b.get("format", "")])
    _schreiben(ziel / f"Belegliste_{jahr}.csv", zeilen)

    # Zusammenfassung nach Zahlungsdatum (EÜR: Zufluss/Abfluss), nur bezahlte, nicht stornierte
    summe = {m: [0, 0, 0, 0] for m in range(1, 13)}  # Einnahmen netto, USt, Ausgaben netto, Vorsteuer
    for b in belege:
        if b["storniert"] or b["status"] != "bezahlt" or b["zahldatum"][:4] != jahr:
            continue
        s, i = summe[int(b["zahldatum"][5:7])], (0 if b["art"] == "einnahme" else 2)
        s[i] += b["netto_ct"]
        s[i + 1] += b["ust_ct"]
    zz = [["Zusammenfassung " + jahr + " nach Zahlungsdatum (nur bezahlte, nicht stornierte Belege)"],
          ["Monat", "Einnahmen netto", "USt eingenommen", "Ausgaben netto", "Vorsteuer", "Überschuss netto",
           "USt-Zahllast"]]
    ges = [0, 0, 0, 0]
    for m in range(1, 13):
        s = summe[m]
        ges = [a + b for a, b in zip(ges, s)]
        zz.append([MONATE[m - 1]] + [euro(x) for x in s] + [euro(s[0] - s[2]), euro(s[1] - s[3])])
    zz.append(["Gesamt"] + [euro(x) for x in ges] + [euro(ges[0] - ges[2]), euro(ges[1] - ges[3])])
    zz.append([])
    zz.append(["Erstellt am " + datetime.datetime.now().strftime("%d.%m.%Y %H:%M") +
               " mit Flurakio Buchhaltung (kostenlos, flurakio.de). Ungeprüft, bitte vom Steuerberater prüfen lassen."])
    _schreiben(ziel / f"Zusammenfassung_{jahr}.csv", zz)
    _pdf(ablage, ziel, jahr, belege, zz)
    return [str(Path("Export_Steuerberater", jahr, n)) for n in (f"Belegliste_{jahr}.csv", f"Zusammenfassung_{jahr}.csv",
                                                                 f"Belegliste_{jahr}.pdf", f"Zusammenfassung_{jahr}.pdf")]


def _pdf(ablage, ziel, jahr, belege, zz):
    """Dieselben Listen als PDF zum Lesen und Ablegen (04.12.2026). Maßgeblich bleibt die CSV mit Datei und Prüfsumme."""
    import pdf_liste
    firma = ablage.einstellungen().get("firma", "")
    p = pdf_liste.Liste(f"Belegliste {jahr}", f"{firma + ' · ' if firma else ''}{len(belege)} Belege (Rechnungs- oder Zahlungsdatum {jahr})")
    p.tabelle(["Nr.", "Art", "Status", "Rechnung", "Bezahlt", "Lieferant / Kunde", "Rechnungsnr.", "Kategorie / Bereich",
               "Netto", "USt %", "USt", "Brutto", "Storno"], [58, 44, 40, 52, 52, 95, 52, 70, 50, 30, 45, 52, 58],
              [[b["nr"], "Ausgabe" if b["art"] == "ausgabe" else "Einnahme", b["status"], _de(b["rechnungsdatum"]),
                _de(b.get("zahldatum")), b["partner"], b["rechnungsnr"], b.get("kategorie") or b.get("anwendung", ""),
                euro(b["netto_ct"]), str(b["ust_satz"]).replace(".", ",").replace(",0", ""), euro(b["ust_ct"]),
                euro(b["brutto_ct"]), ("ja: " + b["storno_grund"]) if b["storniert"] else ""] for b in belege],
              rechts={8, 9, 10, 11})
    p.absatz("Beträge in Euro. Vollständige Angaben mit Fälligkeit, Notiz, Dateipfad und Prüfsumme stehen in "
             f"Belegliste_{jahr}.csv.", 8)
    p.speichern(ziel / f"Belegliste_{jahr}.pdf")
    q = pdf_liste.Liste(f"Zusammenfassung {jahr}", "Nach Zahlungsdatum, nur bezahlte und nicht stornierte Belege (Einnahmen-Überschuss-Rechnung)")
    q.tabelle(zz[1], [16, 14, 14, 14, 14, 14, 14], zz[2:15], rechts={1, 2, 3, 4, 5, 6}, fett={12})
    q.absatz("Ungeprüft. Bitte vom Steuerberater prüfen lassen.", 8)
    q.speichern(ziel / f"Zusammenfassung_{jahr}.pdf")


def sicherung(ablage):
    ordner = ablage.w.parent / (ablage.w.name + "_Sicherungen")
    ordner.mkdir(exist_ok=True)
    ziel = ordner / ("Sicherung_" + datetime.datetime.now().strftime("%Y-%m-%d_%H%M%S") + ".zip")
    with zipfile.ZipFile(ziel, "w", zipfile.ZIP_DEFLATED) as z:
        for p in sorted(ablage.w.rglob("*")):
            if p.is_file() and not p.name.startswith("."):
                z.write(p, Path(ablage.w.name) / p.relative_to(ablage.w))
    with zipfile.ZipFile(ziel) as z:   # Kontrolle: ZIP lesbar, jeder Beleg Byte für Byte wie im Journal
        if z.testzip() is not None: raise ValueError("Sicherung ist beschädigt")
        import hashlib
        for b in ablage.belege():
            if hashlib.sha256(z.read(str(Path(ablage.w.name) / b["datei"]))).hexdigest() != b["sha256"]:
                raise ValueError(f"{b['nr']}: Datei in der Sicherung weicht ab")
    return str(ziel)
