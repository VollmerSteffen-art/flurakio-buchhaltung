"""Kategorien (feste und eigene) und das Änderungsjournal zum Ansehen und Herunterladen (04.12.2026).

Eigene Kategorien bekommen beim Anlegen ein Konto für den DATEV-Export. Entfernen geht nur, solange kein Beleg sie nutzt,
damit alte Buchungen ihre Bedeutung behalten. Jede Änderung steht als Zeile im Journal (Typ "einstellung").
Das Journal wird nur gelesen und angehängt, nie geändert (Hash-Kette, siehe Ablage._anhaengen und Ablage.pruefen).
"""
import csv
import datetime
import re
from pathlib import Path

import pdf_liste
from ablage import euro

STANDARD = ["Software und Abos", "Server und Hosting", "Hardware", "Büromaterial", "Telefon", "Internet",
            "Fahrtkosten", "Werbung", "Fortbildung", "Versicherungen", "Gebühren und Beiträge", "Beratung", "Sonstiges"]
TYPEN = {"erfasst": "Beleg erfasst", "bezahlt": "Als bezahlt markiert", "storno": "Storniert",
         "verschoben": "Datei verschoben", "einstellung": "Einstellung geändert"}


def eigene(A):
    return list(A.einstellungen().get("kategorien_eigen") or [])


def alle(A):
    """Für die Auswahl beim Erfassen: feste Kategorien, eigene, zuletzt Sonstiges."""
    return STANDARD[:-1] + eigene(A) + ["Sonstiges"]


def neu(A, name, konto):
    name, konto = " ".join(str(name or "").split())[:40], str(konto or "").strip()
    if not name:
        raise ValueError("Bitte einen Namen für die Kategorie eingeben")
    if name.lower() in [k.lower() for k in alle(A)]:
        raise ValueError(f"Die Kategorie „{name}“ gibt es schon")
    if not re.fullmatch(r"\d{4,8}", konto):
        raise ValueError("Bitte eine Kontonummer mit 4 bis 8 Ziffern eingeben (fragen Sie Ihren Steuerberater)")
    e = A.einstellungen()
    e.setdefault("kategorien_eigen", []).append(name)
    e.setdefault("datev", {}).setdefault("konten", {})[name] = konto
    A._einst_schreiben(e)
    A._anhaengen("einstellung", {"text": f"Kategorie „{name}“ angelegt, Konto {konto}"})
    return alle(A)


def entfernen(A, name):
    if name not in eigene(A):
        raise ValueError("Nur eigene Kategorien lassen sich entfernen")
    n = sum(1 for b in A.belege() if b.get("kategorie") == name)
    if n:
        raise ValueError(f"„{name}“ wird von {n} Beleg(en) verwendet und bleibt deshalb bestehen. Das Konto können Sie ändern.")
    e = A.einstellungen()
    e["kategorien_eigen"] = [k for k in e.get("kategorien_eigen", []) if k != name]
    (e.get("datev") or {}).get("konten", {}).pop(name, None)
    A._einst_schreiben(e)
    A._anhaengen("einstellung", {"text": f"Kategorie „{name}“ entfernt (war nie verwendet)"})
    return alle(A)


def beschreibung(z):
    d = z.get("daten") or {}
    t = z.get("typ")
    if t == "erfasst":
        art = "Ausgabe" if d.get("art") == "ausgabe" else "Einnahme"
        return (f"{d.get('nr')}: {art} {d.get('partner', '')}, {euro(d.get('brutto_ct', 0))} EUR, Rechnung vom "
                f"{_de(d.get('rechnungsdatum'))}, {d.get('kategorie') or d.get('anwendung') or ''}, Status {d.get('status')}")
    if t == "bezahlt":
        return f"{d.get('nr')}: bezahlt am {_de(d.get('zahldatum'))}"
    if t == "storno":
        return f"{d.get('nr')}: storniert, Grund: {d.get('grund', '')}"
    if t == "verschoben":
        return f"{d.get('nr')}: Datei nach {d.get('datei', '')}"
    return d.get("text") or t


def _de(iso):
    return f"{iso[8:10]}.{iso[5:7]}.{iso[:4]}" if iso else ""


def liste(A):
    return [{"lfd": z["lfd"], "zeit": z["zeit"], "art": TYPEN.get(z["typ"], z["typ"]), "text": beschreibung(z),
             "hash": z["hash"]} for z in A.zeilen()]


def export(A):
    """Ganzes Journal als CSV (mit vollständiger Prüfsumme und Verkettung) und als PDF zum Lesen."""
    ziel = A.w / "Export_Steuerberater" / "Aenderungsjournal"
    ziel.mkdir(parents=True, exist_ok=True)
    tag = datetime.date.today().isoformat()
    zeilen = A.zeilen()
    with open(ziel / f"Aenderungsjournal_{tag}.csv", "w", encoding="utf-8-sig", newline="") as f:
        w = csv.writer(f, delimiter=";")
        w.writerow(["Lfd. Nr.", "Zeitpunkt", "Vorgang", "Beschreibung", "Prüfsumme (SHA-256)", "Prüfsumme der Zeile davor"])
        for z in zeilen:
            w.writerow([z["lfd"], z["zeit"].replace("T", " "), TYPEN.get(z["typ"], z["typ"]), beschreibung(z), z["hash"], z["vorher"]])
    fehler = A.pruefen()
    firma = A.einstellungen().get("firma", "")
    p = pdf_liste.Liste("Änderungsjournal", f"{firma + ' · ' if firma else ''}{len(zeilen)} Einträge · "
                        + ("Prüfung: Journal unverändert, alle Dateien stimmen" if not fehler else "Prüfung: " + "; ".join(fehler)))
    p.tabelle(["Nr.", "Zeitpunkt", "Vorgang", "Beschreibung", "Prüfsumme (Anfang)"], [5, 13, 13, 55, 14],
              [[z["lfd"], z["zeit"].replace("T", " "), TYPEN.get(z["typ"], z["typ"]), beschreibung(z), z["hash"][:16]] for z in zeilen])
    p.absatz("Jede Zeile enthält die Prüfsumme der Zeile davor. Wird eine Zeile nachträglich geändert, passt die Kette nicht mehr "
             "und „Alles prüfen“ meldet das. Die vollständigen Prüfsummen stehen in der CSV-Datei.", 8)
    p.speichern(ziel / f"Aenderungsjournal_{tag}.pdf")
    return [str(Path("Export_Steuerberater", "Aenderungsjournal", f"Aenderungsjournal_{tag}.{e}")) for e in ("csv", "pdf")]
