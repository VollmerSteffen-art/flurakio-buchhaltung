"""DATEV-Export (Buchungsstapel im DATEV-Format, Datei EXTF_....csv) für den Steuerberater.

Grundlage: öffentliche Formatbeschreibung von DATEV, gelesen am 04.12.2026
(developer.datev.de > DATEV-Format > Einstieg, Zeichensatz, Header, Buchungsstapel) und die Liste der
Steuerschlüssel (DATEV-Wissensplattform Dok.-Nr. 1008613, Stand 11.05.2026).
- Zeile 1 Header, Zeile 2 Spaltenüberschriften, ab Zeile 3 Buchungen. Trenner Semikolon, Zeilenende CR/LF,
  Texte in Anführungszeichen (innen verdoppelt), Dezimalkomma, Zeichensatz Windows-1252 (Standard bei DATEV).
- Einnahmen-Überschuss-Rechnung: nur bezahlte, nicht stornierte Belege, gebucht am Zahlungstag gegen das Geldkonto.
  Ausgabe: Konto = Geldkonto (Haben), Gegenkonto = Aufwandskonto mit Vorsteuer-Schlüssel 9 (19 %) bzw. 8 (7 %).
  Einnahme: Konto = Geldkonto (Soll), Gegenkonto = Erlöskonto; Automatikkonten bekommen keinen Schlüssel.
Die Kontennummern stehen in konten_skr.json und sind in den Einstellungen änderbar.
"""
import datetime
import json
import re
import zipfile
from pathlib import Path

HIER = Path(__file__).resolve().parent
VORLAGE = json.loads((HIER / "konten_skr.json").read_text("utf-8"))

# Spaltenüberschriften wörtlich aus der Musterdatei von DATEV (Seite „Einstieg“), 125 Spalten
SPALTEN = ("Umsatz (ohne Soll/Haben-Kz);Soll/Haben-Kennzeichen;WKZ Umsatz;Kurs;Basis-Umsatz;WKZ Basis-Umsatz;Konto;"
           "Gegenkonto (ohne BU-Schlüssel);BU-Schlüssel;Belegdatum;Belegfeld 1;Belegfeld 2;Skonto;Buchungstext;"
           "Postensperre;Diverse Adressnummer;Geschäftspartnerbank;Sachverhalt;Zinssperre;Beleglink;"
           + "".join(f"Beleginfo - Art {i};Beleginfo - Inhalt {i};" for i in range(1, 9))
           + "KOST1 - Kostenstelle;KOST2 - Kostenstelle;Kost-Menge;EU-Land u. UStID (Bestimmung);"
           "EU-Steuersatz (Bestimmung);Abw. Versteuerungsart;Sachverhalt L+L;Funktionsergänzung L+L;"
           "BU 49 Hauptfunktionstyp;BU 49 Hauptfunktionsnummer;BU 49 Funktionsergänzung;"
           + "".join(f"Zusatzinformation - Art {i};Zusatzinformation- Inhalt {i};" for i in range(1, 21))
           + "Stück;Gewicht;Zahlweise;Forderungsart;Veranlagungsjahr;Zugeordnete Fälligkeit;Skontotyp;Auftragsnummer;"
           "Buchungstyp;USt-Schlüssel (Anzahlungen);EU-Land (Anzahlungen);Sachverhalt L+L (Anzahlungen);"
           "EU-Steuersatz (Anzahlungen);Erlöskonto (Anzahlungen);Herkunft-Kz;Buchungs GUID;KOST-Datum;"
           "SEPA-Mandatsreferenz;Skontosperre;Gesellschaftername;Beteiligtennummer;Identifikationsnummer;"
           "Zeichnernummer;Postensperre bis;Bezeichnung SoBil-Sachverhalt;Kennzeichen SoBil-Buchung;Festschreibung;"
           "Leistungsdatum;Datum Zuord. Steuerperiode;Fälligkeit;Generalumkehr (GU);Steuersatz;Land;"
           "Abrechnungsreferenz;BVV-Position;EU-Land u. UStID (Ursprung);EU-Steuersatz (Ursprung);Abw. Skontokonto"
           ).split(";")
assert len(SPALTEN) == 125

# Textspalten, die DATEV in der Musterdatei auch leer in Anführungszeichen schreibt (Spaltenindex ab 0)
TEXTSPALTEN = {1, 2, 5, 8, 10, 11, 13, 15, 19, *range(20, 38), 39, 41, *range(47, 87), 90, 94, 95, 97, 101, 102,
               104, 106, 108, 109, 111, 117, 119, 120, 122}

VORSTEUER = {19: "9", 7: "8"}      # Dok.-Nr. 1008613: 9 = Vorsteuer 19 %, 8 = Vorsteuer 7 %
UMSATZSTEUER = {19: "3", 7: "2"}   # 3 = Umsatzsteuer 19 %, 2 = Umsatzsteuer 7 %


def einstellungen(gespeichert, eigene=()):
    """Gespeicherte DATEV-Einstellungen mit der Vorlage des gewählten Kontenrahmens ergänzen. eigene: eigene Kategorien (Konto ohne Vorlage)."""
    d = dict(gespeichert or {})
    skr = d.get("skr") if d.get("skr") in ("03", "04") else "03"
    v = VORLAGE["skr" + skr]
    d["skr"] = skr
    d.setdefault("berater", "")
    d.setdefault("mandant", "")
    d["bu_format"] = d.get("bu_format") if d.get("bu_format") in ("kurz", "vierstellig") else "kurz"
    d["geldkonto"] = str(d.get("geldkonto") or v["geldkonto"])
    erlaubt = {**v["aufwand"], **{n: "" for n in eigene}}
    d["konten"] = {**erlaubt, **{k: str(x) for k, x in (d.get("konten") or {}).items() if k in erlaubt}}
    d["erloese"] = {**v["erloese"], **{k: str(x) for k, x in (d.get("erloese") or {}).items() if k in v["erloese"]}}
    d["automatik"] = v["automatik"]
    d["geprueft"] = VORLAGE.get("geprueft", False)
    return d


def _text(t, n):
    t = re.sub(r"[\x00-\x1f\x7f]", " ", str(t or "")).strip()[:n]
    return '"' + t.replace('"', '""') + '"'


def _beleg_nr(t):
    return '"' + re.sub(r"[^\w$&%*+\-/]", "", str(t), flags=re.ASCII)[:36] + '"'


def _betrag(ct):
    return f"{ct // 100},{ct % 100:02d}"


def _konto(k):
    k = str(k).strip()
    if not re.fullmatch(r"\d{1,9}", k) or set(k) == {"0"}:   # DATEV: 1-9 Ziffern, nicht nur Nullen
        raise ValueError(f"Kontonummer ungültig: {k!r}")
    return k


def _header(e, jahr, von, bis, monat):
    berater = e["berater"] or "1001"   # ohne Angabe: kleinste erlaubte Nummer, der Steuerberater nennt die echte
    mandant = e["mandant"] or "1"
    bez = f"Flurakio Buchhaltung {monat or jahr}"
    jetzt = datetime.datetime.now().strftime("%Y%m%d%H%M%S%f")[:17]
    return ['"EXTF"', "700", "21", '"Buchungsstapel"', "13", jetzt, "", '""', '""', '""', berater, mandant,
            f"{jahr}0101", "4", von, bis, _text(bez, 30), '""', "1", "0", "0", '"EUR"', "", '""', "", "",
            f'"{e["skr"]}"', "", "", '""', '""']


def buchungen(belege, e, jahr, monat=None):
    zeilen = []
    for b in sorted(belege, key=lambda x: (x.get("zahldatum") or "", x["nr"])):
        z = b.get("zahldatum") or ""
        if b["storniert"] or b["status"] != "bezahlt" or z[:4] != jahr or (monat and z[5:7] != monat):
            continue
        if b["brutto_ct"] == 0:
            continue
        minus = b["brutto_ct"] < 0   # Stornorechnung/Gutschrift (06.12.2026): Betrag positiv, Soll und Haben getauscht, sonst fehlte sie im Export
        satz = int(round(float(b.get("ust_satz") or 0)))
        if b["art"] == "ausgabe":
            kat = "Telefon" if b.get("kategorie") == "Telefon und Internet" else (b.get("kategorie") or "")  # alte Kategorie
            sh, gegen = "H", e["konten"].get(kat) or e["konten"]["Sonstiges"]
            bu = VORSTEUER.get(satz, "")
        else:
            sh, gegen = "S", e["erloese"].get(str(satz), e["erloese"]["0"])
            bu = "" if gegen in e["automatik"] else UMSATZSTEUER.get(satz, "")
        r = ['""' if i in TEXTSPALTEN else "" for i in range(125)]
        if minus: sh = "S" if sh == "H" else "H"
        r[0], r[1], r[2] = _betrag(abs(b["brutto_ct"])), f'"{sh}"', '""'
        if bu and e["bu_format"] == "vierstellig":
            bu = bu.zfill(4)   # Formatbeschreibung zeigt vier Ziffern; welche Form der Steuerberater braucht, zeigt der Probe-Import
        r[6], r[7], r[8] = _konto(e["geldkonto"]), _konto(gegen), f'"{bu}"'
        r[9], r[10] = z[8:10] + z[5:7], _beleg_nr(b["nr"])
        r[11] = _beleg_nr(b.get("rechnungsnr") or "")
        r[13] = _text(f"{b['partner']} {b.get('rechnungsnr') or ''}", 60)
        r[113] = "0"   # keine Festschreibung, der Steuerberater kann noch korrigieren
        zeilen.append(r)
    return zeilen


def _schreiben(pfad, kopf, zeilen):
    text = "\r\n".join([";".join(kopf), ";".join(SPALTEN)] + [";".join(r) for r in zeilen]) + "\r\n"
    pfad.write_bytes(text.encode("cp1252", "replace"))


def export(ablage, gespeichert, jahr):
    """Schreibt EXTF-Dateien je Monat und fürs ganze Jahr plus ein ZIP mit den Belegdateien."""
    jahr = str(int(jahr))
    e = einstellungen(gespeichert, ablage.einstellungen().get("kategorien_eigen") or ())
    belege = ablage.belege()
    ziel = ablage.w / "Export_Steuerberater" / jahr / "DATEV"
    ziel.mkdir(parents=True, exist_ok=True)
    dateien, anzahl = [], 0
    for m in [None] + [f"{i:02d}" for i in range(1, 13)]:
        zeilen = buchungen(belege, e, jahr, m)
        if m and not zeilen:
            continue
        von, bis = (f"{jahr}{m}01", f"{jahr}{m}{_letzter(int(jahr), int(m)):02d}") if m else (f"{jahr}0101", f"{jahr}1231")
        name = f"EXTF_Buchungsstapel_{jahr}" + (f"_{m}" if m else "_Gesamtjahr") + ".csv"
        _schreiben(ziel / name, _header(e, jahr, von, bis, f"{m}/{jahr}" if m else ""), zeilen)
        dateien.append(str((ziel / name).relative_to(ablage.w)))
        anzahl = anzahl if m else len(zeilen)
    zp = ziel / f"Belege_{jahr}.zip"
    im_zip = [b for b in belege if not b["storniert"] and b["status"] == "bezahlt" and (b.get("zahldatum") or "")[:4] == jahr]
    belege_zip(ablage, zp, im_zip)
    dateien.append(str(zp.relative_to(ablage.w)))
    return {"dateien": dateien, "buchungen": anzahl, "geprueft": e["geprueft"],
            "ohne_berater": not (e["berater"] and e["mandant"])}


def belege_zip(ablage, zp, liste):
    """ZIP mit den Originaldateien, Byte für Byte (ZIP komprimiert verlustfrei). Dazu Pruefsummen.csv und bei XRechnung die PDF-Lesefassung.
    Nach dem Schreiben wird jede Datei wieder ausgepackt und mit der Prüfsumme aus dem Journal verglichen. Weicht etwas ab, gibt es kein ZIP."""
    import hashlib
    zeilen = ["Datei;SHA-256;Belegnummer;Rechnungsnummer;Dateiart;E-Rechnung"]
    tmp = zp.with_suffix(".tmp")
    with zipfile.ZipFile(tmp, "w", zipfile.ZIP_DEFLATED) as z:
        for b in liste:
            name = Path(b["datei"]).name
            z.write(ablage.w / b["datei"], name)
            zeilen.append(f'{name};{b["sha256"]};{b["nr"]};{b.get("rechnungsnr", "")};{b.get("dateiart_text", "")};{"ja" if b.get("e_rechnung") else "nein"}')
            if b.get("lesefassung") and (ablage.w / b["lesefassung"]).is_file():
                z.write(ablage.w / b["lesefassung"], Path(name).stem + "_Lesefassung.pdf")
        z.writestr("Pruefsummen.csv", ("\r\n".join(zeilen) + "\r\n").encode("utf-8-sig"))
    with zipfile.ZipFile(tmp) as z:
        if z.testzip() is not None:
            tmp.unlink(); raise ValueError("ZIP ist beschädigt, nichts exportiert")
        for b in liste:
            if hashlib.sha256(z.read(Path(b["datei"]).name)).hexdigest() != b["sha256"]:
                tmp.unlink(); raise ValueError(f"{b['nr']}: Datei im ZIP weicht vom Original ab, nichts exportiert")
    tmp.replace(zp)


def _letzter(j, m):
    return (datetime.date(j + m // 12, m % 12 + 1, 1) - datetime.timedelta(days=1)).day


def speichern(A, d):
    """DATEV-Einstellungen prüfen und speichern (Kontenrahmen, Berater-/Mandantennummer, Konten)."""
    neu = {"skr": d.get("skr") if d.get("skr") in ("03", "04") else "03",
           "bu_format": d.get("bu_format") if d.get("bu_format") in ("kurz", "vierstellig") else "kurz"}
    for feld, muster in (("berater", r"\d{4,7}"), ("mandant", r"\d{1,5}")):
        w = str(d.get(feld) or "").strip()
        if w and (not re.fullmatch(muster, w) or (feld == "berater" and int(w) < 1001) or int(w) < 1):
            raise ValueError("Beraternummer 1001 bis 9999999, Mandantennummer 1 bis 99999")
        neu[feld] = w
    alt = einstellungen(A.einstellungen().get("datev"), A.einstellungen().get("kategorien_eigen") or ())
    for feld in ("konten", "erloese"):
        neu[feld] = {k: str(v).strip() for k, v in (d.get(feld) or {}).items() if k in alt[feld]}
        for k, v in neu[feld].items():
            if not re.fullmatch(r"\d{4,8}", v):
                raise ValueError(f"Kontonummer für „{k}“ ungültig: {v or 'leer'}")
    g = str(d.get("geldkonto") or "").strip()
    if g and not re.fullmatch(r"\d{4,8}", g):
        raise ValueError("Geldkonto ungültig")
    neu["geldkonto"] = g
    if d.get("skr") != alt["skr"]:   # anderer Kontenrahmen: Konten aus der Vorlage neu nehmen
        neu["konten"], neu["erloese"], neu["geldkonto"] = {}, {}, ""
    e = A.einstellungen()
    e["datev"] = neu
    A._einst_schreiben(e)
    jetzt = einstellungen(neu, e.get("kategorien_eigen") or ())
    teile = [f"{n}: {alt[f].get(k, '')} → {w}" for f, n0 in (("konten", ""), ("erloese", "Erlöse ")) for k, w in jetzt[f].items()
             for n in [n0 + k + (" % USt" if n0 else "")] if alt[f].get(k) != w]
    teile += [f"{n}: {alt[k] or 'leer'} → {jetzt[k] or 'leer'}" for k, n in (("skr", "Kontenrahmen"), ("geldkonto", "Geldkonto"),
              ("berater", "Beraternummer"), ("mandant", "Mandantennummer"), ("bu_format", "Steuerschlüssel")) if alt[k] != jetzt[k]]
    if teile:   # Änderungen am Verfahren nachvollziehbar im Journal (GoBD), nur wenn sich wirklich etwas geändert hat
        A._anhaengen("einstellung", {"text": "DATEV-Einstellungen geändert: " + "; ".join(teile)})
    return jetzt
