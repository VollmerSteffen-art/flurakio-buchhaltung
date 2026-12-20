"""Welche Art Beleg ist diese Datei? (06.12.2026, Aufgabe ER05)

Erkennt E-Rechnungen in allen gängigen Formen, damit jeder Beleg ein Kennzeichen bekommt und nichts verwechselt wird:
- XRechnung als XML (Syntax UBL oder CII), andere E-Rechnungen als XML (EN 16931, UBL/CII)
- ZUGFeRD / Factur-X: PDF mit eingebetteter XML (factur-x.xml, zugferd-invoice.xml, xrechnung.xml, ZUGFeRD-invoice.xml), auch ZUGFeRD 1.0
- PDF ohne E-Rechnung, Foto/Bild, sonstige XML
Liest nur, ändert die Datei nie. Profile MINIMUM und BASIC WL von ZUGFeRD werden extra gekennzeichnet: laut BMF-Schreiben zur E-Rechnung gelten sie
nicht als E-Rechnung (so in Suchergebnissen am 06.12.2026 gefunden, Originaltext des BMF noch nicht gelesen).
"""
import re, zlib
import xml.etree.ElementTree as ET
from pathlib import Path

WURZELN = (b"CrossIndustryInvoice", b"CrossIndustryDocument", b"<Invoice", b":Invoice", b"<CreditNote", b":CreditNote")
TEXT = {"zugferd": "ZUGFeRD (PDF + XML)", "xrechnung": "XRechnung (XML)", "e_xml": "E-Rechnung (XML)", "pdf": "PDF", "bild": "Foto / Bild",
        "xml": "XML, keine Rechnung erkannt", "kaputt": "Datei nicht lesbar"}


def _rechnungs_wurzel(xml):
    """Nur echte Rechnungs-XML zählt (nicht z. B. die XMP-Metadaten, in denen das Wort CrossIndustryDocument als Schema-Name vorkommt)."""
    try: return ET.fromstring(xml).tag.split("}")[-1] in ("CrossIndustryInvoice", "CrossIndustryDocument", "Invoice", "CreditNote")
    except ET.ParseError: return False


def xml_aus_pdf(roh):
    """Sucht in allen Datenströmen eines PDF nach einer Rechnungs-XML. Liest die Länge aus /Length (sicher bei Binärdaten wie Schriften),
    fällt bei fehlender oder indirekter Länge auf die Suche nach „endstream“ zurück. None, wenn keine da ist."""
    for m in re.finditer(rb"stream\r?\n", roh):
        if roh[max(0, m.start() - 3):m.start()] == b"end": continue
        kopf = roh[max(roh.rfind(b" obj", 0, m.start()), 0):m.start()]; start = m.end()
        ln = re.search(rb"/Length\s+(\d+)(?!\s+\d+\s+R)", kopf)
        if ln: teil = roh[start:start + int(ln.group(1))]
        else:
            ende = roh.find(b"endstream", start)
            if ende < 0: continue
            teil = roh[start:ende].rstrip(b"\r\n")
        for versuch in ((lambda x: zlib.decompress(x)) if b"FlateDecode" in kopf else (lambda x: x), lambda x: x):
            try: inhalt = versuch(teil)
            except zlib.error: continue
            kopfteil = inhalt[:4000]
            if kopfteil.lstrip().startswith((b"<?xml", b"<")) and any(w in kopfteil for w in WURZELN) and _rechnungs_wurzel(inhalt):
                return inhalt
    return None


def xml_art(xml):
    """(art, syntax, profil) einer Rechnungs-XML. art: xrechnung / e_xml / minimum / xml."""
    try: w = ET.fromstring(xml)
    except ET.ParseError: return "xml", "", ""
    name = w.tag.split("}")[-1]
    text = lambda n: next(((e.text or "").strip() for e in w.iter() if e.tag.split("}")[-1] == n and (e.text or "").strip()), "")
    if name in ("Invoice", "CreditNote"):
        profil = text("CustomizationID"); syntax = "UBL"
    elif name == "CrossIndustryInvoice":
        kontext = next((e for e in w.iter() if e.tag.split("}")[-1] == "GuidelineSpecifiedDocumentContextParameter"), None)
        profil = next(((e.text or "").strip() for e in (kontext.iter() if kontext is not None else []) if e.tag.split("}")[-1] == "ID"), ""); syntax = "CII"
    elif name == "CrossIndustryDocument":
        profil = next(((e.text or "").strip() for e in w.iter() if e.tag.split("}")[-1] == "ID" and "zugferd" in (e.text or "").lower()), "ZUGFeRD 1.0"); syntax = "CII (ZUGFeRD 1.0)"
    else:
        return "xml", "", ""
    p = profil.lower()
    if "xrechnung" in p: return "xrechnung", syntax, profil
    if "minimum" in p or "basicwl" in p or "basic-wl" in p: return "minimum", syntax, profil
    return "e_xml", syntax, profil


def erkennen(pfad=None, roh=None, name=""):
    """{art, text, syntax, profil, hinweis, e_rechnung(bool)} für eine Datei. art siehe TEXT."""
    endung = Path(name or str(pfad)).suffix.lower()
    try: roh = roh if roh is not None else Path(pfad).read_bytes()
    except OSError: return {"art": "kaputt", "text": TEXT["kaputt"], "syntax": "", "profil": "", "hinweis": "", "e_rechnung": False}
    if endung in (".jpg", ".jpeg", ".png", ".heic"):
        return {"art": "bild", "text": TEXT["bild"], "syntax": "", "profil": "", "hinweis": "Keine E-Rechnung.", "e_rechnung": False}
    if endung == ".pdf":
        x = xml_aus_pdf(roh)
        if not x: return {"art": "pdf", "text": TEXT["pdf"], "syntax": "", "profil": "", "hinweis": "PDF ohne eingebettete E-Rechnung.", "e_rechnung": False}
        a, syn, prof = xml_art(x)
        if a == "minimum":
            return {"art": "zugferd", "text": "ZUGFeRD MINIMUM/BASIC WL", "syntax": syn, "profil": prof, "e_rechnung": False,
                    "hinweis": "Laut BMF-Schreiben zur E-Rechnung sind die ZUGFeRD-Profile MINIMUM und BASIC-WL keine E-Rechnung. Bitte beim Lieferanten eine richtige E-Rechnung anfordern und mit dem Steuerberater klären."}
        return {"art": "zugferd", "text": TEXT["zugferd"] + (" · XRechnung-Profil" if a == "xrechnung" else ""), "syntax": syn, "profil": prof,
                "hinweis": "Die E-Rechnung steckt als XML im PDF. Datei unverändert aufbewahren.", "e_rechnung": a in ("e_xml", "xrechnung")}
    if endung == ".xml":
        a, syn, prof = xml_art(roh)
        if a == "xml": return {"art": "xml", "text": TEXT["xml"], "syntax": "", "profil": "", "hinweis": "", "e_rechnung": False}
        if a == "minimum":
            return {"art": "e_xml", "text": "E-Rechnung MINIMUM/BASIC WL", "syntax": syn, "profil": prof, "e_rechnung": False,
                    "hinweis": "Laut BMF-Schreiben zur E-Rechnung sind die Profile MINIMUM und BASIC-WL keine E-Rechnung. Bitte beim Lieferanten eine richtige E-Rechnung anfordern."}
        return {"art": a, "text": TEXT[a] + f" · {syn}", "syntax": syn, "profil": prof, "e_rechnung": True,
                "hinweis": "Die XML-Datei ist die Rechnung. Ein PDF dazu ist nur eine Lesefassung."}
    return {"art": "kaputt", "text": "unbekannter Dateityp", "syntax": "", "profil": "", "hinweis": "", "e_rechnung": False}
