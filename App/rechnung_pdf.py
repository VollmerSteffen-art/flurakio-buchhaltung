"""Rechnungen als PDF/A-3b. Seit 18.12.2026 auf dem Flurakio-Briefpapier: rechnung_pdf() ruft die Vorlage beleg_bauen.py
(05_Design_und_Marke/Briefpapier, per verteilen.sh hierher kopiert, nicht hier ändern). Die übrigen Funktionen sind der alte Stand (06.12.2026, Aufgabe ER07).

Die Datei wird von Grund auf gebaut (nur Standardbibliothek). Absender sind die Firmendaten, die der Kunde unter „Rechnungen → Meine Firmendaten“
einträgt. Schrift Bitstream Vera (eingebettet), Farbprofil: ein kleines sRGB-Profil, das dieses Modul selbst erzeugt (srgb_icc).
Bei ZUGFeRD steckt die Rechnungs-XML als factur-x.xml im PDF (e_pdfa.anhang_objekte).
Mit veraPDF/Mustang NOCH NICHT geprüft (Aufgabe ER04): ungeprüft.
"""
import hashlib, struct, zlib
import e_pdfa as pdfa

B, H = 595.28, 841.89
MM = 72 / 25.4
SCHWARZ, GRAU, LINIE, AKZENT = (0.10, 0.10, 0.14), (0.38, 0.38, 0.44), (0.82, 0.82, 0.86), (0.07, 0.65, 0.58)
UNTEN = 262 * MM
TITEL = {"rechnung": "Rechnung", "storno": "Stornorechnung"}


def srgb_icc():
    """Kleines ICC-Profil (Version 2.1, Monitor, RGB → XYZ) mit den sRGB-Primärfarben (an D50 angepasst) und Gamma 2,2.
    Reicht als Output Intent für PDF/A. Eigene Erzeugung, damit kein fremdes Profil mit unklarer Lizenz in der Datei steckt."""
    def s15(v): return struct.pack(">i", int(round(v * 65536)))
    def xyz(x, y, z): return b"XYZ " + b"\0" * 4 + s15(x) + s15(y) + s15(z)
    def desc(t):
        a = t.encode("ascii") + b"\0"
        return b"desc" + b"\0" * 4 + struct.pack(">I", len(a)) + a + b"\0" * 8 + b"\0" * 3 + b"\0" * 67
    tags = [(b"desc", desc("sRGB (Flurakio, Gamma 2.2)")), (b"cprt", b"text" + b"\0" * 4 + b"Kein Copyright, frei verwendbar\0"),
            (b"wtpt", xyz(0.9642, 1.0, 0.8249)), (b"rXYZ", xyz(0.4361, 0.2225, 0.0139)), (b"gXYZ", xyz(0.3851, 0.7169, 0.0971)),
            (b"bXYZ", xyz(0.1431, 0.0606, 0.7141))]
    kurve = b"curv" + b"\0" * 4 + struct.pack(">I", 1) + struct.pack(">H", 0x0233) + b"\0\0"   # Gamma 2,2 (u8Fixed8), auf 4 Byte aufgefüllt
    tabelle_laenge = 4 + 12 * (len(tags) + 3)
    off = 128 + tabelle_laenge; eintraege = b""; daten = b""
    for sig, d in tags:
        while len(d) % 4: d += b"\0"
        eintraege += sig + struct.pack(">II", off + len(daten), len(d)); daten += d
    k_off = off + len(daten); daten += kurve
    for sig in (b"rTRC", b"gTRC", b"bTRC"): eintraege += sig + struct.pack(">II", k_off, 14)
    groesse = 128 + tabelle_laenge + len(daten)
    kopf = (struct.pack(">I", groesse) + b"\0" * 4 + bytes([2, 0x10, 0, 0]) + b"mntrRGB XYZ " + struct.pack(">6H", 2026, 12, 6, 0, 0, 0)
            + b"acsp" + b"\0" * 4 + b"\0" * 4 + b"\0" * 4 + b"\0" * 4 + b"\0" * 8 + struct.pack(">I", 0) + s15(0.9642) + s15(1.0) + s15(0.8249)
            + b"\0" * 4 + b"\0" * 16 + b"\0" * 28)
    assert len(kopf) == 128
    return kopf + struct.pack(">I", len(tags) + 3) + eintraege + daten


def _enc(t, fett=False): return pdfa.schrift(fett).kodieren(t)
def breite(t, g, fett=False): return pdfa.schrift(fett).breite(t, g)


def umbrechen(text, g, maxb, fett=False):
    out = []
    for absatz in str(text or "").split("\n"):
        zeile = ""
        for wort in absatz.split(" "):
            neu = (zeile + " " + wort) if zeile else wort
            if breite(neu, g, fett) <= maxb or not zeile: zeile = neu
            else: out.append(zeile); zeile = wort
            while breite(zeile, g, fett) > maxb and len(zeile) > 1:
                i = len(zeile)
                while i > 1 and breite(zeile[:i], g, fett) > maxb: i -= 1
                out.append(zeile[:i]); zeile = zeile[i:]
        out.append(zeile)
    return out


def geld(cent):
    neg = cent < 0; e, c = divmod(abs(int(cent)), 100)
    return ("-" if neg else "") + f"{e:,}".replace(",", ".") + f",{c:02d} €"


def datum(iso): return f"{iso[8:10]}.{iso[5:7]}.{iso[0:4]}" if iso and len(iso) >= 10 else ""


def menge_text(m):
    s = str(m).replace(".", ","); return s[:-2] if s.endswith(",0") else s


class Seite:
    def __init__(self): self.ops = []
    def text(self, x, y, t, g=9.5, fett=False, rgb=SCHWARZ, rechts=False):
        if rechts: x -= breite(t, g, fett)
        roh = _enc(t, fett).replace(b"\\", b"\\\\").replace(b"(", b"\\(").replace(b")", b"\\)")
        self.ops.append("%.3f %.3f %.3f rg BT /%s %.2f Tf %.2f %.2f Td (%s) Tj ET" % (rgb + ("F2" if fett else "F1", g, x, H - y, roh.decode("latin-1"))))
    def linie(self, x1, y1, x2, y2, rgb=LINIE, dicke=0.5):
        self.ops.append("%.3f %.3f %.3f RG %.2f w %.2f %.2f m %.2f %.2f l S" % (rgb + (dicke, x1, H - y1, x2, H - y2)))
    def flaeche(self, x, y, w, h, rgb): self.ops.append("%.3f %.3f %.3f rg %.2f %.2f %.2f %.2f re f" % (rgb + (x, H - y - h, w, h)))
    def bytes(self): return "\n".join(self.ops).encode("latin-1")


def pdf_bauen(seiten, titel, autor, xml=None, jetzt=None):
    """Ganzes PDF/A-3b von Grund auf. xml: CII für ZUGFeRD (wird als factur-x.xml eingebettet)."""
    objs = {}; n = [1]
    def neu(inhalt):
        objs[n[0]] = inhalt; n[0] += 1; return n[0] - 1
    def platz(): return neu(b"")
    def strom(daten, extra=b""):
        z = zlib.compress(daten, 9)
        return b"<< /Length %d /Filter /FlateDecode %s >>\nstream\n" % (len(z), extra) + z + b"\nendstream"
    katalog = platz(); pages = platz()
    f1 = pdfa.schrift(False).objekte(neu, strom); f2 = pdfa.schrift(True).objekte(neu, strom)
    kinder = []
    for s in seiten:
        c = neu(strom(s.bytes()))
        kinder.append(neu((f"<< /Type /Page /Parent {pages} 0 R /MediaBox [0 0 {B} {H}] /Group << /S /Transparency /CS /DeviceRGB >> "
                           f"/Resources << /Font << /F1 {f1} 0 R /F2 {f2} 0 R >> >> /Contents {c} 0 R >>").encode("latin-1")))
    objs[pages] = ("<< /Type /Pages /Count %d /Kids [%s] >>" % (len(kinder), " ".join(f"{k} 0 R" for k in kinder))).encode("latin-1")
    zp, zx = pdfa.zeitpunkt(jetzt); producer = "Flurakio Buchhaltung"
    info = neu(b"<< /Title " + pdfa.pdf_text(titel) + b" /Author " + pdfa.pdf_text(autor) + b" /Producer " + pdfa.pdf_text(producer)
               + b" /CreationDate (" + zp.encode() + b") /ModDate (" + zp.encode() + b") >>")
    meta_x = pdfa.xmp(titel, autor, producer, zx, factur_x=xml is not None)
    meta = neu(b"<< /Type /Metadata /Subtype /XML /Length %d >>\nstream\n" % len(meta_x) + meta_x + b"\nendstream")
    icc_roh = srgb_icc(); icc = neu(strom(icc_roh, b"/N 3"))
    oi = neu(b"<< /Type /OutputIntent /S /GTS_PDFA1 /OutputConditionIdentifier (sRGB) /Info (sRGB) /DestOutputProfile %d 0 R >>" % icc)
    zusatz = b""
    if xml is not None:
        fs = pdfa.anhang_objekte(neu, strom, xml, zp)
        zusatz = b" /AF [%d 0 R] /Names << /EmbeddedFiles << /Names [(%s) %d 0 R] >> >>" % (fs, pdfa.FX_NAME.encode(), fs)
    objs[katalog] = b"<< /Type /Catalog /Pages %d 0 R /Metadata %d 0 R /OutputIntents [%d 0 R]%s >>" % (pages, meta, oi, zusatz)
    out = bytearray(b"%PDF-1.7\n%\xe2\xe3\xcf\xd3\n"); pos = {}
    for nr in sorted(objs):
        pos[nr] = len(out); out += b"%d 0 obj\n" % nr + objs[nr] + b"\nendobj\n"
    xref = len(out); out += b"xref\n0 %d\n0000000000 65535 f \n" % n[0]
    for nr in range(1, n[0]): out += b"%010d 00000 n \n" % pos[nr]
    ident = hashlib.md5(bytes(out)).hexdigest()
    out += (f"trailer\n<< /Size {n[0]} /Root {katalog} 0 R /Info {info} 0 R /ID [<{ident}> <{ident}>] >>\n").encode("latin-1")
    out += b"startxref\n%d\n%%%%EOF\n" % xref
    return bytes(out)


def rechnung_pdf(b, pos, firma, xml=None, jetzt=None, entwurf_format=None):
    """b: Rechnung (art, nr, datum, frist, leistungsdatum, zeitraum_von/bis, netto, ust, brutto, ust_satz, kleinunternehmer, empfaenger, bezug_nr, text);
    pos: Positionen (pos, bezeichnung, beschreibung, menge, einheit, preis_cent, rabatt, summe); firma: Firmendaten (rechnung_firma.json).
    Gezeichnet wird mit dem gemeinsamen Flurakio-Briefpapier (beleg_bauen.beleg_pdf)."""
    import beleg_bauen as BB
    e = b.get("empfaenger") or {}
    f = dict(firma); f["inhaber"] = firma.get("absender_name") or firma.get("inhaber") or ""
    kunde = {"firma": e.get("name", ""), "zusatz": e.get("zusatz", ""), "strasse": e.get("strasse", ""), "plz": e.get("plz", ""), "ort": e.get("ort", ""), "nr": e.get("kundennr", "")}
    bb = dict(b, schluss=b.get("text") or "")
    if entwurf_format: bb["nr"] = "Entwurf"
    if entwurf_format == "zugferd":
        hinweis = "Vorschau ohne Nummer, nicht verschicken: Beim Festschreiben wird die E-Rechnung (ZUGFeRD, Profil EN 16931) als factur-x.xml in dieses PDF eingebettet."
    elif entwurf_format == "xrechnung":
        hinweis = "Vorschau ohne Nummer, nicht verschicken: Beim Festschreiben entsteht die E-Rechnung als XML-Datei (XRechnung). Dieses PDF wird dann die Lesefassung dazu."
    elif xml is not None:
        hinweis = ("E-Rechnung (ZUGFeRD, Profil EN 16931): Die Rechnungsdaten stecken als factur-x.xml in diesem PDF. "
                   "Bitte unverändert weitergeben, nicht über „Drucken als PDF“ neu speichern.")
    else:
        hinweis = "Die E-Rechnung zu diesem Beleg ist die beigefügte XML-Datei (XRechnung). Dieses PDF ist eine Lesefassung."
    return BB.beleg_pdf(b["art"], bb, pos, f, kunde, xml=xml, entwurf=bool(entwurf_format), hinweis=hinweis, jetzt=jetzt)
