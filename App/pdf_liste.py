"""Listen als PDF (nur Standardbibliothek): Belegliste, Zusammenfassung und Änderungsjournal (04.12.2026).

A4 quer, Rand 2,54 cm rundum, Schrift Helvetica (in jedem PDF-Programm eingebaut), Zeichensatz WinAnsi (Umlaute, €).
Lange Texte werden umgebrochen, nie abgeschnitten. Die Kopfzeile der Tabelle steht auf jeder Seite, unten Seite x von n.
Die PDF ist zum Lesen und Ablegen gedacht. Die vollständigen Angaben (Datei, Prüfsumme) stehen in der CSV-Datei.
"""
import datetime
import zlib

from pdf_breiten import HEBO, HELV

B, H, RAND = 841.89, 595.28, 72.0     # A4 quer in Punkt, 2,54 cm = 72 pt
GR, ZEILE = 8.5, 11.0                 # Tabellenschrift und Zeilenabstand
GRAU, LINIE, AKZENT = (0.42, 0.38, 0.34), (0.85, 0.82, 0.78), (0.55, 0.29, 0.17)


def _bytes(t):
    return str(t).replace("‑", "-").replace(" ", " ").replace("\u2192", "->").replace("\u2026", "...").encode("cp1252", "replace")


def breite(t, gr=GR, fett=False):
    w = HEBO if fett else HELV
    return sum(w.get(b, 556) for b in _bytes(t)) * gr / 1000


def umbrechen(t, max_b, gr=GR, fett=False):
    """Text in Zeilen, die in max_b passen. Zu lange Wörter (z. B. Pfade) werden zeichenweise geteilt."""
    zeilen = []
    for absatz in str(t or "").split("\n"):
        akt = ""
        for wort in absatz.split(" "):
            while breite(wort, gr, fett) > max_b:
                n = len(wort)
                while n > 1 and breite(wort[:n], gr, fett) > max_b:
                    n -= 1
                if akt:
                    zeilen.append(akt); akt = ""
                zeilen.append(wort[:n]); wort = wort[n:]
            probe = (akt + " " + wort) if akt else wort
            if breite(probe, gr, fett) <= max_b:
                akt = probe
            else:
                zeilen.append(akt); akt = wort
        zeilen.append(akt)
    return zeilen or [""]


def _esc(t):
    return _bytes(t).replace(b"\\", b"\\\\").replace(b"(", b"\\(").replace(b")", b"\\)")


class Liste:
    def __init__(self, titel, unter):
        self.titel, self.unter, self.seiten, self.ops = titel, unter, [], None
        self.erstellt = datetime.datetime.now().strftime("%d.%m.%Y %H:%M")

    def text(self, x, y, t, gr=GR, fett=False, farbe=(0.16, 0.14, 0.13)):
        self.ops.append(b"BT /%s %.1f Tf %.3f %.3f %.3f rg %.2f %.2f Td (" % (b"F2" if fett else b"F1", gr, *farbe, x, y)
                        + _esc(t) + b") Tj ET")

    def linie(self, y, farbe=LINIE):
        self.ops.append(b"%.3f %.3f %.3f RG 0.5 w %.2f %.2f m %.2f %.2f l S" % (*farbe, RAND, y, B - RAND, y))

    def seite(self):
        self.ops = []; self.seiten.append(self.ops)
        self.text(RAND, H - RAND, self.titel, 14, True, AKZENT)
        self.text(RAND, H - RAND - 15, self.unter, 9, False, GRAU)
        self.y = H - RAND - 34

    def absatz(self, t, gr=9, fett=False):
        if self.ops is None:
            self.seite()
        for z in umbrechen(t, B - 2 * RAND, gr, fett):
            if self.y < RAND + 12:
                self.seite()
            self.text(RAND, self.y, z, gr, fett); self.y -= gr + 4

    def tabelle(self, kopf, anteile, zeilen, rechts=(), fett=()):
        """anteile: relative Spaltenbreiten. rechts: Spalten rechtsbündig (Beträge). fett: Zeilennummern fett (Summen)."""
        if self.ops is None:
            self.seite()
        frei = B - 2 * RAND; br = [frei * a / sum(anteile) for a in anteile]
        xs = [RAND + sum(br[:i]) for i in range(len(br))]

        def zeile(werte, dick):
            teile = [umbrechen(w, br[i] - 6, GR, dick) for i, w in enumerate(werte)]
            hoch = max(len(t) for t in teile) * ZEILE + 4
            if self.y - hoch < RAND + 14:
                self.seite(); zeile(kopf, True)
            for i, t in enumerate(teile):
                for j, z in enumerate(t):
                    x = xs[i] + br[i] - 3 - breite(z, GR, dick) if i in rechts else xs[i] + 3
                    self.text(x, self.y - 9 - j * ZEILE, z, GR, dick)
            self.y -= hoch; self.linie(self.y)
        zeile(kopf, True)
        for n, w in enumerate(zeilen):
            zeile([str(x) for x in w], n in fett)
        self.y -= 10

    def speichern(self, pfad):
        if not self.seiten:
            self.seite()
        n, objekte = len(self.seiten), []
        for i, ops in enumerate(self.seiten, 1):
            fuss = f"Seite {i} von {n} · erstellt am {self.erstellt} mit Flurakio Buchhaltung"
            self.ops = ops; self.text(RAND, RAND - 24, fuss, 7.5, False, GRAU)
            objekte.append(zlib.compress(b"\n".join(ops)))
        out = [b"%PDF-1.4\n%\xe2\xe3\xcf\xd3\n"]; lage = []
        def obj(inhalt):
            lage.append(sum(len(x) for x in out)); out.append(b"%d 0 obj\n" % len(lage) + inhalt + b"\nendobj\n")
        seiten_ids = [5 + 2 * i for i in range(n)]
        obj(b"<< /Type /Catalog /Pages 2 0 R >>")
        obj(b"<< /Type /Pages /Count %d /Kids [%s] >>" % (n, b" ".join(b"%d 0 R" % s for s in seiten_ids)))
        obj(b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>")
        obj(b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>")
        for i, strom in enumerate(objekte):
            obj(b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 %.2f %.2f] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> "
                b"/Contents %d 0 R >>" % (B, H, seiten_ids[i] + 1))
            obj(b"<< /Length %d /Filter /FlateDecode >>\nstream\n" % len(strom) + strom + b"\nendstream")
        xref = sum(len(x) for x in out)
        out.append(b"xref\n0 %d\n0000000000 65535 f \n" % (len(lage) + 1) + b"".join(b"%010d 00000 n \n" % p for p in lage))
        out.append(b"trailer\n<< /Size %d /Root 1 0 R >>\nstartxref\n%d\n%%%%EOF\n" % (len(lage) + 1, xref))
        with open(pfad, "wb") as f:
            f.write(b"".join(out))
