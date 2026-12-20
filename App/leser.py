"""Rechnung lesen: E-Rechnung (XML, auch in ZUGFeRD-PDF) exakt, sonst Text/OCR mit Mustern.

Ergebnis ist immer ein Vorschlag. Die Prüfung macht der Nutzer im Prüf-Fenster.
"""
import re
import dateiart
import subprocess
import xml.etree.ElementTree as ET
import zlib
from pathlib import Path

HIER = Path(__file__).parent
BIN = HIER / "_bin" / "textleser"
QUELLE = HIER / "textleser.swift"
# Kein Betrag, wenn eine Ziffer oder ein Punkt davor steht oder ".Ziffer" folgt: sonst wird aus "29.11.2026" der Betrag 29,11 (V14, 10.12.2026)
BETRAG = r"(?<![\d.,])(-?\d{1,3}(?:[.\s]\d{3})*,\d{2}|-?\d+,\d{2}|-?\d+\.\d{2})(?!\d)(?![.,]\d)"


def _bin_bereit():
    if BIN.exists() and (not QUELLE.exists() or BIN.stat().st_mtime >= QUELLE.stat().st_mtime):
        return True
    BIN.parent.mkdir(exist_ok=True)
    try:   # auf dem Server (Linux) gibt es swiftc nicht: dann nur E-Rechnungen automatisch, sonst Angaben von Hand
        r = subprocess.run(["swiftc", "-O", str(QUELLE), "-o", str(BIN)], capture_output=True, timeout=300)
    except (OSError, subprocess.SubprocessError):
        return False
    return r.returncode == 0


def _ct(text):
    t = text.replace(" ", "").replace(" ", "")
    if re.fullmatch(r"-?\d+\.\d{2}", t):
        return round(float(t) * 100)
    return round(float(t.replace(".", "").replace(",", ".")) * 100)


# ---------- E-Rechnung
def _xml_aus_pdf(roh):
    """Seit 06.12.2026 über dateiart.xml_aus_pdf (liest die Stromlänge, erkennt auch ZUGFeRD 1.0 und Gutschriften)."""
    return dateiart.xml_aus_pdf(roh)


def _xml_felder(xml):
    wurzel = ET.fromstring(xml)
    alle = [(e.tag.split("}")[-1], e) for e in wurzel.iter()]

    def erst(name, innerhalb=None):
        quelle = alle
        if innerhalb:
            knoten = next((e for n, e in alle if n == innerhalb), None)
            if knoten is None:
                return ""
            quelle = [(e.tag.split("}")[-1], e) for e in knoten.iter()]
        return next(((e.text or "").strip() for n, e in quelle if n == name and (e.text or "").strip()), "")

    def datum(t):
        t = t.strip()
        return f"{t[:4]}-{t[4:6]}-{t[6:8]}" if re.fullmatch(r"\d{8}", t) else t[:10]

    if wurzel.tag.endswith(("CrossIndustryInvoice", "CrossIndustryDocument")):   # CII, auch ZUGFeRD 1.0
        f = {"rechnungsdatum": datum(erst("DateTimeString", "IssueDateTime")),
             "rechnungsnr": erst("ID", "ExchangedDocument") or erst("ID", "HeaderExchangedDocument"),
             "partner_verkaeufer": erst("Name", "SellerTradeParty"), "partner_kaeufer": erst("Name", "BuyerTradeParty"),
             "netto": erst("TaxBasisTotalAmount"), "ust": erst("TaxTotalAmount"), "brutto": erst("GrandTotalAmount"),
             "satz": erst("RateApplicablePercent"), "faellig": datum(erst("DateTimeString", "DueDateDateTime"))}
    else:
        f = {"rechnungsdatum": erst("IssueDate"), "rechnungsnr": erst("ID"),
             "partner_verkaeufer": erst("RegistrationName", "AccountingSupplierParty") or erst("Name", "AccountingSupplierParty"),
             "partner_kaeufer": erst("RegistrationName", "AccountingCustomerParty") or erst("Name", "AccountingCustomerParty"),
             "netto": erst("TaxExclusiveAmount"), "ust": erst("TaxAmount"), "brutto": erst("TaxInclusiveAmount"),
             "satz": erst("Percent"), "faellig": erst("DueDate")}
    return f


# ---------- Text
def _text(pfad):
    if not _bin_bereit():
        return "", "kein Textleser"
    r = subprocess.run([str(BIN), str(pfad)], capture_output=True, text=True, timeout=120)
    zeilen = r.stdout.split("\n", 1)
    quelle = zeilen[0].replace("QUELLE:", "") if zeilen else ""
    return (zeilen[1] if len(zeilen) > 1 else ""), quelle


def _betrag_nach(text, woerter, ohne=None):
    """Erster Betrag HINTER dem Stichwort. woerter: Liste nach Vorrang; die erste Gruppe mit Treffer gewinnt.
    "ohne" gilt nur für das Stück vom vorigen Betrag bis zu diesem. Der Mac-Leser zieht oft mehrere Zeilen zusammen
    ("Zwischensumme Netto 10,08 EUR + Mehrwertsteuer 1,92 EUR Zu zahlender Betrag 12,00 EUR"); früher fiel so eine Zeile
    wegen "Netto" ganz weg und der größte Betrag der Seite wurde genommen (V14, 10.12.2026)."""
    for w in ([woerter] if isinstance(woerter, str) else woerter):
        for z in text.splitlines():
            betraege = list(re.finditer(BETRAG, z))
            for m in re.finditer(w, z, re.I):
                nach = next((b for b in betraege if b.start() >= m.end()), None)
                if not nach:
                    continue
                vorher = max([b.end() for b in betraege if b.end() <= m.start()] or [0])
                if ohne and re.search(ohne, z[vorher:nach.end()], re.I):
                    continue
                return _ct(nach.group(1))
    return None


MONATE = {m: i + 1 for i, ms in enumerate(["januar january jan", "februar february feb", "märz maerz march mar mär",
          "april apr", "mai may", "juni june jun", "juli july jul", "august aug", "september sept sep",
          "oktober october okt oct", "november nov", "dezember december dez dec"]) for m in ms.split()}
_MON = "(" + "|".join(sorted(MONATE, key=len, reverse=True)) + r")\.?"


def _datum(text, wort, nur_mit_wort=False):
    """Datum hinter einem Stichwort, sonst das erste Datum im Text. Kennt 15.11.2026, 2026-11-15,
    15. November 2026, November 15, 2026 und 15 Nov 2026 (deutsch und englisch). Ergebnis JJJJ-MM-TT oder ""."""
    formen = [(r"(\d{1,2})\.(\d{1,2})\.(\d{2,4})", lambda g: (g[2], g[1], g[0])),
              (r"(\d{4})-(\d{2})-(\d{2})", lambda g: (g[0], g[1], g[2])),
              (r"(\d{1,2})\.?\s+" + _MON + r"\s+(\d{4})", lambda g: (g[2], MONATE[g[1].lower()], g[0])),
              (_MON + r"\s+(\d{1,2}),?\s+(\d{4})", lambda g: (g[2], MONATE[g[0].lower()], g[1]))]
    for vorne in ([r"(?:" + wort + r")[^\d\n]{0,25}?"] + ([] if nur_mit_wort else [r"\b"])):
        treffer = []
        for muster, teile in formen:
            m = re.search(vorne + muster, text, re.I)
            if m:
                j, mo, t = teile(m.groups())
                j = str(j) if len(str(j)) == 4 else "20" + str(j)
                treffer.append((m.start(), f"{j}-{int(mo):02d}-{int(t):02d}"))
        for _, wert in sorted(treffer):
            try:
                return __import__("datetime").date.fromisoformat(wert).isoformat()
            except ValueError:
                continue
    return ""


RECHTSFORM = re.compile(r"[A-ZÄÖÜ0-9][\w&.,'’ -]{0,50}?\s(?:GmbH(?:\s?&\s?Co\.?\s?KG)?|gGmbH|SE|AG|UG(?:\s?\(haftungsbeschränkt\))?|KGaA|KG|OHG|GbR|PartG|"
                        r"e\.\s?K\.|e\.\s?Kfm\.|e\.\s?V\.|mbH|Ltd\.?|Limited|Inc\.?|LLC|B\.V\.|S\.A\.|S\.à\s?r\.l\.)(?![\w])")
WEG = re.compile(r"^(invoice|rechnung|receipt|quittung|beleg|date|datum|seite|page|vat|ust|steuer|herr|frau|firma|an|kunden)\b", re.I)


def _stuecke(z):
    """Zeile in Stücke: Spalten (3+ Leerzeichen) und Trenner wie „ · “, „ | “."""
    return [s.strip() for s in re.split(r"\s{3,}|\s[·•|]\s", z) if s.strip()]


def _partner(text):
    """Lieferant: 1. Absenderzeile über dem Adressfeld („IONOS SE · Elgendorfer Str. 57 · 56410 Montabaur“),
    2. ein Name mit Rechtsform (GmbH, SE, AG, UG …) in den ersten Zeilen, 3. erste Zeile ohne Feldbezeichnung wie „Rechnungsnummer:“."""
    zeilen = [z.strip() for z in text.splitlines() if len(z.strip()) > 2][:40]
    for z in zeilen:
        for teil in re.split(r"\s{3,}", z):
            stuecke = [s.strip() for s in re.split(r"\s[·•|]\s|,\s", teil) if s.strip()]
            if len(stuecke) >= 2 and any(re.search(r"(?<!\d)\d{5}(?!\d)\s+\w", s) for s in stuecke[1:]) and re.search(r"[A-Za-zÄÖÜäöü]{2}", stuecke[0]):
                return stuecke[0][:60]
    for z in zeilen[:25]:
        for s in _stuecke(z):
            m = RECHTSFORM.search(s)
            if m and ":" not in m.group(0):
                return m.group(0).strip()[:60]
    for z in zeilen:
        for s in _stuecke(z):
            if WEG.match(s) or s.endswith(":") or re.match(r"^[\w .-]{2,30}:\s", s) or not re.search(r"[A-Za-zÄÖÜäöü]{3}", s):
                continue
            return re.split(r",\s|\s[-–]\s", s)[0].strip()[:60]
    return ""


def _text_felder(text):
    f = {}
    d = _datum(text, r"(?:Rechnungs|Belegs?|Leistungs)?datum|Date of issue|Invoice date|Issue date|Date")
    if d:
        f["rechnungsdatum"] = d
    d = _datum(text, r"F[äa]llig(?:keit)?(?:sdatum)?|Zahlbar bis|Date due|Due date", nur_mit_wort=True)
    if d:
        f["faellig"] = d
    m = re.search(r"(?:Rechnungs[-\s]?(?:nr|nummer)|Rechnung\s+Nr|Invoice\s+(?:No|Number))\.?\s*[:#]?\s*([A-Z0-9][A-Z0-9\-/_.]{2,})", text, re.I)
    if m:
        f["rechnungsnr"] = m.group(1).rstrip(".")
    m = re.search(r"(19|7)[,.]?0*\s?%", text)
    f["satz"] = m.group(1) if m else ""
    brutto = _betrag_nach(text, [r"zu zahlen|zahlbetrag|rechnungsbetrag|gesamtbetrag|endbetrag", r"brutto",
                                 r"gesamt|total|summe"], ohne=r"zwischen|netto|subtotal")
    netto = _betrag_nach(text, r"netto|zwischensumme|subtotal")
    ust = _betrag_nach(text, r"mwst|ust|umsatzsteuer|mehrwertsteuer|vat")
    alle = [_ct(x) for x in re.findall(BETRAG, text)]
    if brutto is None:
        brutto = max(alle) if alle else None
    if netto and ust and brutto != netto + ust and netto + ust in alle:
        brutto = netto + ust  # Netto + USt steht so auf der Rechnung: das ist der Bruttobetrag
    if brutto is not None and f["satz"] and (netto is None or ust is None or netto + ust != brutto):
        netto = round(brutto / (1 + int(f["satz"]) / 100))
        ust = brutto - netto
    f.update(brutto_ct=brutto, netto_ct=netto, ust_ct=ust)
    f["partner"] = _partner(text)
    return f


def lesen(pfad):
    pfad = Path(pfad)
    roh = pfad.read_bytes()
    xml = roh if pfad.suffix.lower() == ".xml" else (_xml_aus_pdf(roh) if pfad.suffix.lower() == ".pdf" else None)
    if xml:
        try:
            x = _xml_felder(xml)
            erg = {k: x[k] for k in ("rechnungsdatum", "rechnungsnr", "faellig")}
            erg.update(quelle=dateiart.erkennen(pfad, roh)["text"], satz=x["satz"], partner_verkaeufer=x["partner_verkaeufer"],
                       partner_kaeufer=x["partner_kaeufer"])
            for k in ("netto", "ust", "brutto"):
                erg[k + "_ct"] = _ct(x[k]) if x[k] else None
            return erg
        except (ET.ParseError, ValueError):
            pass
    text, quelle = _text(pfad)
    erg = _text_felder(text) if text.strip() else {}
    erg["quelle"] = {"pdftext": "Text aus PDF", "ocr": "Texterkennung (Scan)"}.get(quelle, "nicht lesbar")
    erg["auszug"] = text[:1500]
    return erg
