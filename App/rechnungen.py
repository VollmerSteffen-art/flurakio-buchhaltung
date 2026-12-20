"""Rechnungen schreiben in der Buchhaltung (06.12.2026, Aufgabe ER07).

Ablauf: Firmendaten einmal eintragen → Kunden anlegen → Rechnung als Entwurf → festschreiben → herunterladen und selbst verschicken.
Verschickt wird nichts über den Server (06.12.2026): keine Mails, nur Download.

Formate (je Kunde voreingestellt, je Rechnung umstellbar, Vorgabe ZUGFeRD):
- zugferd:   ein PDF/A-3 mit eingebetteter factur-x.xml. Diese eine Datei ist der Beleg.
- xrechnung: XML-Datei (XRechnung 3.0, UBL) ist der Beleg, dazu ein PDF als Lesefassung (liegt in _System/Lesefassungen, Prüfsumme im Journal).
Beim Festschreiben bekommt die Rechnung die nächste Nummer (R-JJJJ-0001, lückenlos, nur festgeschriebene zählen) und wird sofort als Einnahme
„offen“ abgelegt (Ablage.erfassen: Prüfsumme, Journal, Monatsordner). Danach ändert sich die Datei nie mehr. Fehler korrigiert nur eine Stornorechnung.
Entwürfe, Kunden und Firmendaten sind veränderbar und liegen in _System als JSON. Was festgeschrieben ist, steht vollständig im Journal.
Amtlich geprüft (KoSIT, Mustang, veraPDF) ist das NOCH NICHT (Aufgabe ER04): ungeprüft.
"""
import datetime as dt, hashlib, json, re, secrets
from decimal import Decimal, ROUND_HALF_UP
from pathlib import Path

import e_erechnung as ER
import e_pdfa as PDFA
import e_zugferd as ZF
import rechnung_pdf as RP

FORMATE = {"zugferd": "ZUGFeRD", "xrechnung": "XRechnung + PDF"}
FIRMA_FELDER = ("firma", "absender_name", "strasse", "plz", "ort", "telefon", "email", "steuernr", "ustid", "bank_inhaber", "bank_iban", "bank_bic",
                "bank_name", "kleinunternehmer", "kleinunternehmer_text", "ust_satz", "zahlungsziel", "format")
KUNDE_FELDER = ("name", "zusatz", "strasse", "plz", "ort", "email", "leitweg_id", "format")


def _rein(t, n=200): return re.sub(r"[\x00-\x08\x0b-\x1f\x7f]", "", str(t if t is not None else "")).strip()[:n]


def _datum(t, pflicht=False):
    t = _rein(t, 10)
    if not t and not pflicht: return ""
    dt.date.fromisoformat(t); return t


def _zahl(t, name):
    try: return Decimal(str(t if t not in (None, "") else "0").replace(" ", "").replace(",", "."))
    except Exception: raise ValueError(f"{name}: keine gültige Zahl")


def _cent(d): return int((d * 100).quantize(Decimal("1"), ROUND_HALF_UP))


class Rechnungen:
    def __init__(self, ablage):
        self.A = ablage; self.sys = ablage.w / "_System"
        self.lese = self.sys / "Lesefassungen"; self.lese.mkdir(parents=True, exist_ok=True)

    # ---------- Dateien in _System
    def _lies(self, name, leer):
        p = self.sys / name
        return json.loads(p.read_text("utf-8")) if p.exists() else leer

    def _schreib(self, name, daten):
        p = self.sys / name; tmp = p.with_suffix(".tmp")
        tmp.write_text(json.dumps(daten, ensure_ascii=False, indent=2), "utf-8"); tmp.replace(p)

    # ---------- Firmendaten
    def firma(self):
        f = {k: "" for k in FIRMA_FELDER}; f.update(ust_satz="19", zahlungsziel="14", format="zugferd", kleinunternehmer=False)
        f.update(self._lies("rechnung_firma.json", {})); return f

    def firma_speichern(self, d):
        f = self.firma()
        for k in FIRMA_FELDER:
            if k in d: f[k] = bool(d[k]) if k == "kleinunternehmer" else _rein(d[k], 500 if k == "kleinunternehmer_text" else 140)
        if f["format"] not in FORMATE: f["format"] = "zugferd"
        if f["plz"] and not re.fullmatch(r"\d{5}", f["plz"]): raise ValueError("Postleitzahl: fünf Ziffern")
        _zahl(f["ust_satz"], "Umsatzsteuersatz"); int(f["zahlungsziel"] or 14)
        self._schreib("rechnung_firma.json", f); return f

    def firma_fehlt(self, f=None, fmt="zugferd"):
        f = f or self.firma(); g = []
        for k, n in (("firma", "Name der Firma"), ("strasse", "Straße"), ("plz", "Postleitzahl"), ("ort", "Ort"), ("bank_iban", "IBAN")):
            if not f.get(k): g.append(f"Meine Firmendaten: {n} fehlt")
        if not (f.get("steuernr") or f.get("ustid")): g.append("Meine Firmendaten: Steuernummer oder USt-IdNr. fehlt")
        if fmt == "xrechnung":
            for k, n in (("email", "E-Mail"), ("telefon", "Telefon"), ("absender_name", "Ansprechpartner")):
                if not f.get(k): g.append(f"Meine Firmendaten: {n} fehlt (XRechnung braucht sie)")
        return g

    def warnungen(self, f=None):
        """Hinweise, die nicht sperren, aber vor ungültigen E-Rechnungen warnen (06.12.2026, amtlich geprüft mit KoSIT und Mustang)."""
        f = f or self.firma()
        return [] if (f.get("ustid") or "").strip() else [
            "Keine USt-IdNr. eingetragen. E-Rechnungen ohne USt-IdNr. lehnen die amtlichen Prüfprogramme ab (KoSIT und Mustang, Regel BR-CO-26). "
            "Ihre Kunden können solche Rechnungen zurückweisen. Bitte USt-IdNr. unter „Meine Firmendaten“ eintragen oder mit Ihrem Steuerberater klären."]

    # ---------- Kunden
    def kunden(self): return self._lies("rechnung_kunden.json", [])

    def kunde_speichern(self, d):
        ks = self.kunden(); kid = d.get("id")
        k = next((x for x in ks if x["id"] == kid), None) if kid else None
        if not k:
            nr = max([int(x["kundennr"][2:]) for x in ks] + [0]) + 1
            k = {"id": secrets.token_hex(6), "kundennr": f"K-{nr:04d}"}; ks.append(k)
        for f in KUNDE_FELDER:
            if f in d: k[f] = _rein(d[f], 140)
        if not k.get("name"): raise ValueError("Name des Kunden fehlt")
        if k.get("format") not in FORMATE: k["format"] = self.firma()["format"]
        if k.get("plz") and not re.fullmatch(r"\d{5}", k["plz"]): raise ValueError("Postleitzahl: fünf Ziffern")
        if k.get("email") and not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", k["email"]): raise ValueError("E-Mail stimmt nicht")
        self._schreib("rechnung_kunden.json", ks); return k

    def _kunde(self, kid):
        k = next((x for x in self.kunden() if x["id"] == kid), None)
        if not k: raise ValueError("Kunde nicht gefunden")
        return k

    # ---------- Entwürfe
    def entwuerfe(self): return self._lies("rechnung_entwuerfe.json", {})

    def entwurf_speichern(self, d):
        alle = self.entwuerfe(); eid = d.get("id") or secrets.token_hex(6)
        k = self._kunde(d.get("kunde_id"))
        fmt = d.get("format") if d.get("format") in FORMATE else (alle.get(eid, {}).get("format") or k.get("format") or self.firma()["format"])
        pos = []
        for p in d.get("positionen") or []:
            if not _rein(p.get("bezeichnung")) and not p.get("preis"): continue
            pos.append({"bezeichnung": _rein(p.get("bezeichnung"), 200), "beschreibung": _rein(p.get("beschreibung"), 500), "einheit": _rein(p.get("einheit"), 30) or "Stück",
                        "menge": str(_zahl(p.get("menge") or "1", "Menge")), "preis": str(_zahl(p.get("preis"), "Preis")), "rabatt": str(_zahl(p.get("rabatt"), "Rabatt"))})
        e = {"id": eid, "kunde_id": k["id"], "datum": _datum(d.get("datum")) or dt.date.today().isoformat(), "leistungsdatum": _datum(d.get("leistungsdatum")),
             "zeitraum_von": _datum(d.get("zeitraum_von")), "zeitraum_bis": _datum(d.get("zeitraum_bis")), "frist": _datum(d.get("frist")),
             "format": fmt, "bereich": _rein(d.get("bereich"), 80), "text": _rein(d.get("text"), 2000), "positionen": pos,
             "art": "storno" if alle.get(eid, {}).get("art") == "storno" else "rechnung", "bezug": alle.get(eid, {}).get("bezug", "")}
        alle[eid] = e; self._schreib("rechnung_entwuerfe.json", alle); return e

    def entwurf_loeschen(self, eid):
        alle = self.entwuerfe(); alle.pop(eid, None); self._schreib("rechnung_entwuerfe.json", alle)

    # ---------- Rechnen
    @staticmethod
    def summen(pos, ust_satz, klein, storno=False):
        """Positionssummen in Cent (kaufmännisch gerundet je Position), dann netto, Umsatzsteuer, brutto. Ein Steuersatz je Rechnung."""
        aus = []
        for i, p in enumerate(pos, 1):
            m, pr, r = Decimal(p["menge"]), Decimal(p["preis"]), Decimal(p.get("rabatt") or "0")
            s = _cent(m * pr * (100 - r) / 100)
            aus.append({"pos": i, "bezeichnung": p["bezeichnung"], "beschreibung": p.get("beschreibung", ""), "menge": p["menge"], "einheit": p["einheit"],
                        "preis_cent": _cent(pr), "rabatt": p.get("rabatt") if r else "", "summe": -s if storno else s})
        netto = sum(p["summe"] for p in aus)
        satz = Decimal("0") if klein else _zahl(ust_satz, "Umsatzsteuersatz")
        ust = _cent(Decimal(netto) / 100 * satz / 100)
        return aus, netto, ust, netto + ust

    def pflicht_fehlt(self, e):
        """Pflichtangaben vor dem Festschreiben (§ 14 Abs. 4 UStG und EN 16931, so weit ein Programm sie prüfen kann). Leere Liste = vollständig.
        Ob die Bezeichnung „handelsüblich“ ist, kann kein Programm prüfen."""
        g = self.firma_fehlt(fmt=e["format"])
        try: k = self._kunde(e["kunde_id"])
        except ValueError: return g + ["Kunde fehlt"]
        for f, n in (("name", "Name"), ("strasse", "Straße und Hausnummer"), ("plz", "Postleitzahl"), ("ort", "Ort")):
            if not k.get(f): g.append(f"Kunde: {n} fehlt")
        if not e["leistungsdatum"] and not (e["zeitraum_von"] and e["zeitraum_bis"]): g.append("Leistungsdatum oder Leistungszeitraum fehlt")
        if e["zeitraum_von"] and e["zeitraum_bis"] and e["zeitraum_von"] > e["zeitraum_bis"]: g.append("Leistungszeitraum: Beginn liegt nach dem Ende")
        if not e["positionen"]: g.append("Keine Position")
        for i, p in enumerate(e["positionen"], 1):
            if not p["bezeichnung"]: g.append(f"Position {i}: Bezeichnung fehlt")
            if Decimal(p["menge"]) == 0: g.append(f"Position {i}: Menge ist 0")
        if e["format"] == "xrechnung" and not k.get("email"): g.append("XRechnung braucht die E-Mail-Adresse des Kunden")
        if not e.get("bereich") or e["bereich"] not in self.A.einstellungen()["anwendungen"]: g.append("Bitte einen Bereich für die Einnahme wählen")
        return g

    def _naechste_nr(self, art, jahr):
        kz = "SR" if art == "storno" else "R"
        n = sum(1 for z in self.A.zeilen() if z["typ"] == "rechnung" and z["daten"]["rechnungsnr"].startswith(f"{kz}-{jahr}-"))
        return f"{kz}-{jahr}-{n + 1:04d}"

    # ---------- Festschreiben
    def festschreiben(self, eid, jetzt=None):
        alle = self.entwuerfe(); e = alle.get(eid)
        if not e: raise ValueError("Entwurf nicht gefunden")
        g = self.pflicht_fehlt(e)
        if g: raise ValueError("Noch nicht vollständig: " + "; ".join(g) + ".")
        f = self.firma(); k = self._kunde(e["kunde_id"]); storno = e["art"] == "storno"
        klein = bool(f.get("kleinunternehmer"))
        pos, netto, ust, brutto = self.summen(e["positionen"], f["ust_satz"], klein, storno)
        frist = e["frist"] or (dt.date.fromisoformat(e["datum"]) + dt.timedelta(days=int(f["zahlungsziel"] or 14))).isoformat()
        nr = self._naechste_nr(e["art"], e["datum"][:4])
        empf = {x: k.get(x, "") for x in ("name", "zusatz", "strasse", "plz", "ort", "kundennr")}
        b = {"art": e["art"], "nr": nr, "datum": e["datum"], "frist": "" if storno else frist, "leistungsdatum": e["leistungsdatum"],
             "zeitraum_von": e["zeitraum_von"], "zeitraum_bis": e["zeitraum_bis"], "summe_pos": netto, "rabatt": 0, "netto": netto, "ust": ust, "brutto": brutto,
             "ust_satz": "0" if klein else str(_zahl(f["ust_satz"], "")), "kleinunternehmer": klein, "empfaenger": empf, "an_email": k.get("email", ""),
             "bezug_nr": e.get("bezug", ""), "text": e["text"]}
        einst = {"firma": f["firma"], "absender_name": f["absender_name"] or f["firma"], "absender_strasse": f["strasse"], "absender_ort": f"{f['plz']} {f['ort']}",
                 "absender_telefon": f["telefon"], "absender_email": f["email"], "steuernr": f["steuernr"], "ustid": f["ustid"], "bank_inhaber": f["bank_inhaber"] or f["firma"],
                 "bank_iban": f["bank_iban"], "bank_bic": f["bank_bic"], "kleinunternehmer_text": f["kleinunternehmer_text"]}
        leitweg = k.get("leitweg_id", "")
        if e["format"] == "zugferd":
            x = ZF.cii(b, pos, einst, k.get("email", ""), leitweg)
            beleg, endung, lesefassung = RP.rechnung_pdf(b, pos, f, xml=x, jetzt=jetzt), ".pdf", None
            if PDFA.eingebettet(beleg) != x: raise ValueError("Kontrolle fehlgeschlagen: XML im PDF stimmt nicht. Nichts festgeschrieben.")
        else:
            beleg, endung = ER.xrechnung(b, pos, einst, k.get("email", ""), leitweg), ".xml"
            lesefassung = RP.rechnung_pdf(b, pos, f, jetzt=jetzt)
        # als Einnahme „offen“ ablegen: Prüfsumme, Journal, Monatsordner (dieselben Regeln wie jeder andere Beleg)
        name = self.A.hochladen(f"{nr}_{k['name']}{endung}", beleg)
        eintrag = self.A.erfassen({"eingang": name, "art": "einnahme", "status": "offen", "rechnungsdatum": e["datum"], "faellig": b["frist"],
                                   "partner": k["name"], "rechnungsnr": nr, "anwendung": e["bereich"], "kategorie": "", "notiz": f"Eigene Rechnung, {FORMATE[e['format']]}",
                                   "netto_ct": netto, "ust_ct": ust, "brutto_ct": brutto, "ust_satz": float(b["ust_satz"])})
        lf, lf_sha = "", ""
        if lesefassung:
            p = self.lese / f"{nr}_Lesefassung.pdf"
            if p.exists(): raise ValueError("Lesefassung gibt es schon")
            p.write_bytes(lesefassung); lf = str(p.relative_to(self.A.w)); lf_sha = hashlib.sha256(lesefassung).hexdigest()
        self.A._anhaengen("rechnung", {"nr": eintrag["nr"], "rechnungsnr": nr, "art": e["art"], "format": e["format"], "kunde": dict(empf, email=k.get("email", ""), leitweg_id=leitweg),
                                       "positionen": pos, "netto_ct": netto, "ust_ct": ust, "brutto_ct": brutto, "frist": b["frist"], "bezug": e.get("bezug", ""), "datum": e["datum"],
                                       "leistungsdatum": e["leistungsdatum"], "zeitraum_von": e["zeitraum_von"], "zeitraum_bis": e["zeitraum_bis"],
                                       "lesefassung": lf, "lesefassung_sha256": lf_sha})
        alle.pop(eid, None); self._schreib("rechnung_entwuerfe.json", alle)
        return dict(eintrag, format=e["format"], rechnungsnr=nr, lesefassung=lf)

    def vorschau(self, eid):
        """PDF-Vorschau eines Entwurfs: ohne Nummer, ohne eingebettete XML, deutlich als Entwurf beschriftet. Wird nirgends abgelegt."""
        e = self.entwuerfe().get(eid)
        if not e: raise ValueError("Entwurf nicht gefunden")
        f = self.firma(); k = self._kunde(e["kunde_id"]); klein = bool(f.get("kleinunternehmer"))
        pos, netto, ust, brutto = self.summen(e["positionen"], f["ust_satz"], klein, e["art"] == "storno")
        frist = "" if e["art"] == "storno" else (e["frist"] or (dt.date.fromisoformat(e["datum"]) + dt.timedelta(days=int(f["zahlungsziel"] or 14))).isoformat())
        b = {"art": e["art"], "nr": "ENTWURF (ohne Nummer, nicht gültig)", "datum": e["datum"], "frist": frist, "leistungsdatum": e["leistungsdatum"],
             "zeitraum_von": e["zeitraum_von"], "zeitraum_bis": e["zeitraum_bis"], "netto": netto, "ust": ust, "brutto": brutto,
             "ust_satz": "0" if klein else f["ust_satz"], "kleinunternehmer": klein, "empfaenger": {x: k.get(x, "") for x in ("name", "zusatz", "strasse", "plz", "ort", "kundennr")},
             "bezug_nr": e.get("bezug", ""), "text": e["text"]}
        return RP.rechnung_pdf(b, pos, f, entwurf_format=e["format"])

    # ---------- Geschriebene Rechnungen
    def liste(self):
        belege = {b["nr"]: b for b in self.A.belege()}; out = []
        for z in self.A.zeilen():
            if z["typ"] != "rechnung": continue
            d = z["daten"]; b = belege.get(d["nr"], {})
            out.append(dict(d, datei=b.get("datei", ""), status=b.get("status", ""), storniert=b.get("storniert", False),
                            storno_von=next((x["daten"]["rechnungsnr"] for x in self.A.zeilen() if x["typ"] == "rechnung" and x["daten"].get("bezug") == d["rechnungsnr"]), "")))
        return out

    def stornorechnung(self, rechnungsnr):
        """Legt zur festgeschriebenen Rechnung eine Stornorechnung als Entwurf an (gleiche Positionen, Beträge negativ beim Festschreiben)."""
        r = next((x for x in self.liste() if x["rechnungsnr"] == rechnungsnr and x["art"] == "rechnung"), None)
        if not r: raise ValueError("Rechnung nicht gefunden")
        if r["storno_von"] or any(e.get("bezug") == rechnungsnr for e in self.entwuerfe().values()): raise ValueError("Zu dieser Rechnung gibt es schon eine Stornorechnung")
        k = next((x for x in self.kunden() if x["kundennr"] == r["kunde"]["kundennr"]), None)
        if not k: raise ValueError("Kunde zu dieser Rechnung nicht mehr in der Kundenliste")
        beleg = self.A._beleg(r["nr"])
        d = self.entwurf_speichern({"kunde_id": k["id"], "datum": dt.date.today().isoformat(), "format": r["format"], "bereich": beleg.get("anwendung", ""),
                                    "leistungsdatum": r.get("leistungsdatum", ""), "zeitraum_von": r.get("zeitraum_von", ""), "zeitraum_bis": r.get("zeitraum_bis", ""),
                                    "positionen": [{"bezeichnung": p["bezeichnung"], "beschreibung": p.get("beschreibung", ""), "einheit": p["einheit"], "menge": p["menge"],
                                                    "preis": str(Decimal(p["preis_cent"]) / 100), "rabatt": p.get("rabatt") or ""} for p in r["positionen"]],
                                    "text": f"Storno der Rechnung {rechnungsnr}."})
        alle = self.entwuerfe(); alle[d["id"]].update(art="storno", bezug=rechnungsnr); self._schreib("rechnung_entwuerfe.json", alle)
        return alle[d["id"]]

    def lesefassung(self, rechnungsnr):
        r = next((x for x in self.liste() if x["rechnungsnr"] == rechnungsnr), None)
        if not r or not r.get("lesefassung"): raise ValueError("Keine Lesefassung zu dieser Rechnung")
        return (self.A.w / r["lesefassung"]).read_bytes(), Path(r["lesefassung"]).name

    def pruefen(self):
        """Lesefassungen unverändert? (Die Belege selbst prüft Ablage.pruefen.)"""
        fehler = []
        for r in self.liste():
            if r.get("lesefassung"):
                p = self.A.w / r["lesefassung"]
                if not p.is_file(): fehler.append(f"{r['rechnungsnr']}: Lesefassung fehlt")
                elif hashlib.sha256(p.read_bytes()).hexdigest() != r["lesefassung_sha256"]: fehler.append(f"{r['rechnungsnr']}: Lesefassung wurde verändert")
        return fehler
