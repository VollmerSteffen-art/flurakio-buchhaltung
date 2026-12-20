"""Ablage: Ordner, Journal (nur anhängen, verkettet), Belegnummern, Prüfsummen.

Nichts wird gelöscht oder überschrieben. Änderungen sind neue Zeilen im Journal.
"""
import datetime, hashlib, json, re, shutil
from pathlib import Path
import ordnung
import dateiart

FIRMA = ""   # freie Fassung: Bereiche ohne Firmen-Vorsilbe
ORDNER = ["Ausgaben", "Offen", "Einnahmen", "Eingang", "Storniert", "Export_Steuerberater", "_System"]
ENDUNGEN = {".pdf", ".xml", ".jpg", ".jpeg", ".png", ".heic"}
_ART = {}   # Dateiart je Prüfsumme (Belege von vor dem 06.12.2026)


def sha256(pfad):
    h = hashlib.sha256()
    with open(pfad, "rb") as f:
        for teil in iter(lambda: f.read(1 << 20), b""):
            h.update(teil)
    return h.hexdigest()


def sauber(text, laenge=40):
    text = re.sub(r"[^\w\-]+", "_", str(text or "").strip(), flags=re.UNICODE)
    return re.sub(r"_+", "_", text).strip("_")[:laenge] or "unbekannt"


def euro(ct):
    return f"{ct / 100:.2f}".replace(".", ",")


class Ablage:
    def __init__(self, wurzel):
        self.w = Path(wurzel).expanduser()
        for d in ORDNER:
            (self.w / d).mkdir(parents=True, exist_ok=True)
        self.journal = self.w / "_System" / "journal.jsonl"
        self.einst_datei = self.w / "_System" / "einstellungen.json"
        if not self.einst_datei.exists():
            self._einst_schreiben({"anwendungen": ["Allgemein"]})
        ordnung.aufraeumen(self)

    # ---------- Einstellungen
    def einstellungen(self):
        return json.loads(self.einst_datei.read_text("utf-8"))

    def _einst_schreiben(self, daten):
        self.einst_datei.write_text(json.dumps(daten, ensure_ascii=False, indent=2), "utf-8")

    def anwendung_neu(self, name):
        name = sauber(name, 80)
        e = self.einstellungen()
        if name not in e["anwendungen"]:
            e["anwendungen"].append(name)
            self._einst_schreiben(e)
            (self.w / "Einnahmen" / name).mkdir(parents=True, exist_ok=True)
        return name

    # ---------- Journal
    def zeilen(self):
        if not self.journal.exists():
            return []
        return [json.loads(z) for z in self.journal.read_text("utf-8").splitlines() if z.strip()]

    def _anhaengen(self, typ, daten):
        alle = self.zeilen()
        zeile = {"lfd": len(alle) + 1, "zeit": datetime.datetime.now().isoformat(timespec="seconds"),
                 "typ": typ, "daten": daten, "vorher": alle[-1]["hash"] if alle else ""}
        zeile["hash"] = hashlib.sha256(json.dumps(zeile, sort_keys=True, ensure_ascii=False).encode()).hexdigest()
        with open(self.journal, "a", encoding="utf-8") as f:
            f.write(json.dumps(zeile, ensure_ascii=False) + "\n")

    def belege(self):
        """Aktueller Stand aller Belege, aus dem Journal nachgespielt."""
        stand = {}
        for z in self.zeilen():
            d = z["daten"]
            if z["typ"] == "erfasst":
                stand[d["nr"]] = dict(d, storniert=False, storno_grund="")
            elif z["typ"] == "bezahlt":
                stand[d["nr"]].update(status="bezahlt", zahldatum=d["zahldatum"], datei=d["datei"])
            elif z["typ"] == "storno":
                stand[d["nr"]].update(storniert=True, storno_grund=d["grund"], datei=d.get("datei") or stand[d["nr"]]["datei"])
            elif z["typ"] == "verschoben":
                stand[d["nr"]]["datei"] = d["datei"]
            elif z["typ"] == "rechnung":
                stand[d["nr"]].update(eigene_rechnung=d["rechnungsnr"], format=d["format"], lesefassung=d.get("lesefassung", ""))
        for b in stand.values():
            if "dateiart" not in b:   # Belege von vor dem 06.12.2026: Art aus der Datei lesen (Ergebnis je Prüfsumme gemerkt, Datei bleibt unverändert)
                if b["sha256"] not in _ART:
                    p = self.w / b["datei"]
                    _ART[b["sha256"]] = dateiart.erkennen(p) if p.is_file() else {"art": "kaputt", "text": "Datei fehlt", "e_rechnung": False}
                a = _ART[b["sha256"]]; b.update(dateiart=a["art"], dateiart_text=a["text"], e_rechnung=a["e_rechnung"])
        return list(stand.values())

    # ---------- Ordner und Namen
    def zielordner(self, b):
        j, m = b["rechnungsdatum"][:4], b["rechnungsdatum"][5:7]
        offen = b["status"] != "bezahlt"
        if b["art"] == "ausgabe":
            return Path("Offen", j, f"offen_{j}_{m}") if offen else Path("Ausgaben", j, f"{j}_{m}")
        a = b["anwendung"]
        return Path("Einnahmen", a, j, f"{a}_Einnahmen_{'offen_' if offen else ''}{j}_{m}")

    def _naechste_nr(self, art, jahr):
        kz = "A" if art == "ausgabe" else "E"
        vorhanden = [b for b in self.belege() if b["nr"].startswith(f"{kz}-{jahr}-")]
        return f"{kz}-{jahr}-{len(vorhanden) + 1:04d}"

    # ---------- Vorgänge
    def erfassen(self, f):
        quelle = self._eingang_datei(f["eingang"])
        pruef = sha256(quelle)
        doppelt = [b["nr"] for b in self.belege() if b["sha256"] == pruef and not b["storniert"]]
        if doppelt:
            raise ValueError(f"Diese Datei ist schon erfasst als {doppelt[0]}")
        if f["art"] not in ("ausgabe", "einnahme") or f["status"] not in ("offen", "bezahlt"):
            raise ValueError("Art oder Status ungültig")
        datetime.date.fromisoformat(f["rechnungsdatum"])
        if f["status"] == "bezahlt":
            datetime.date.fromisoformat(f.get("zahldatum") or "")
        if f["art"] == "einnahme" and f.get("anwendung") not in self.einstellungen()["anwendungen"]:
            raise ValueError("Bitte eine Anwendung wählen")
        b = {k: f.get(k, "") for k in ("art", "status", "rechnungsdatum", "faellig", "zahldatum", "partner",
                                        "rechnungsnr", "anwendung", "kategorie", "notiz")}
        if b["status"] == "offen":
            b["zahldatum"] = ""
        for k in ("netto_ct", "ust_ct", "brutto_ct"):
            b[k] = int(f[k])
        b["ust_satz"] = float(f.get("ust_satz") or 0)
        b["nr"] = self._naechste_nr(b["art"], b["rechnungsdatum"][:4])
        name = f"{b['rechnungsdatum']}_{b['nr']}_{sauber(b['partner'])}_{euro(b['brutto_ct'])}EUR{quelle.suffix.lower()}"
        ziel = self.zielordner(b) / name
        (self.w / ziel.parent).mkdir(parents=True, exist_ok=True)
        if (self.w / ziel).exists():
            raise ValueError("Datei gibt es dort schon")
        art = dateiart.erkennen(quelle)
        b.update(datei=str(ziel), sha256=pruef, quelle=quelle.name, dateiart=art["art"], dateiart_text=art["text"], e_rechnung=art["e_rechnung"])
        shutil.move(str(quelle), str(self.w / ziel))
        self._anhaengen("erfasst", b)
        return b

    def bezahlt(self, nr, zahldatum):
        datetime.date.fromisoformat(zahldatum)
        b = self._beleg(nr)
        if b["status"] == "bezahlt" or b["storniert"]:
            raise ValueError("Beleg ist schon bezahlt oder storniert")
        b2 = dict(b, status="bezahlt")
        ziel = self.zielordner(b2) / Path(b["datei"]).name
        (self.w / ziel.parent).mkdir(parents=True, exist_ok=True)
        shutil.move(str(self.w / b["datei"]), str(self.w / ziel))
        self._anhaengen("bezahlt", {"nr": nr, "zahldatum": zahldatum, "datei": str(ziel)})

    def storno(self, nr, grund):
        b = self._beleg(nr)
        if b["storniert"] or not grund.strip():
            raise ValueError("Schon storniert oder kein Grund angegeben")
        self._anhaengen("storno", {"nr": nr, "grund": grund.strip(), "datei": ordnung.nach_storniert(self, b) or b["datei"]})

    def _beleg(self, nr):
        for b in self.belege():
            if b["nr"] == nr:
                return b
        raise ValueError("Beleg nicht gefunden")

    # ---------- Eingang
    def eingang(self):
        d = self.w / "Eingang"
        return sorted((p.name for p in d.iterdir() if p.suffix.lower() in ENDUNGEN), reverse=True)

    def _eingang_datei(self, name):
        p = self.w / "Eingang" / Path(name).name
        if not p.is_file():
            raise ValueError("Datei nicht mehr im Eingang")
        return p

    def eingang_loeschen(self, name):
        """Falsch gescannte oder doppelte Datei aus dem Eingang nehmen (TF04).
        Nur für Dateien, die noch NICHT erfasst sind (die liegen im Eingang). Erfasste Belege werden weiter nur storniert.
        Die Datei wird nicht gelöscht, sondern nach _System/Eingang_geloescht verschoben, mit einer Zeile im Protokoll (nicht im Buchungsjournal)."""
        p = self._eingang_datei(name)
        ziel_ordner = self.w / "_System" / "Eingang_geloescht"
        ziel_ordner.mkdir(parents=True, exist_ok=True)
        stempel = datetime.datetime.now().strftime("%Y-%m-%d_%H%M%S")
        ziel = ziel_ordner / f"{stempel}_{p.name}"
        pruef = hashlib.sha256(p.read_bytes()).hexdigest()
        p.replace(ziel)
        with open(ziel_ordner / "protokoll.txt", "a", encoding="utf-8") as f:
            f.write(f"{stempel}\taus dem Eingang genommen\t{p.name}\tsha256={pruef}\n")
        return p.name

    def hochladen(self, name, inhalt):
        name = Path(name).name
        stamm, endung = Path(name).stem, Path(name).suffix.lower()
        if endung not in ENDUNGEN:
            raise ValueError("Nur PDF, XML oder Bilder")
        ordnung.schon_da(self, inhalt)
        ziel, i = self.w / "Eingang" / (sauber(stamm, 60) + endung), 2
        while ziel.exists():
            ziel, i = self.w / "Eingang" / f"{sauber(stamm, 60)}_{i}{endung}", i + 1
        ziel.write_bytes(inhalt)
        return ziel.name

    # ---------- Prüfung
    def pruefen(self):
        fehler, vorher = [], ""
        for z in self.zeilen():
            h = z.pop("hash")
            if z["vorher"] != vorher or hashlib.sha256(json.dumps(z, sort_keys=True, ensure_ascii=False).encode()).hexdigest() != h:
                fehler.append(f"Journal-Zeile {z['lfd']} wurde verändert")
            vorher = h
        for b in self.belege():
            p = self.w / b["datei"]
            if not p.is_file():
                fehler.append(f"{b['nr']}: Datei fehlt ({b['datei']})")
            elif sha256(p) != b["sha256"]:
                fehler.append(f"{b['nr']}: Datei wurde verändert")
        return fehler
