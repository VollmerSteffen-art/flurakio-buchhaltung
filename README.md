# Flurakio Buchhaltung

**Belege, Rechnungen und Steuerberater-Export. Kostenlos, offen, nur auf deinem Mac.**

Flurakio Buchhaltung ordnet Eingangs- und Ausgangsrechnungen für die Einnahmen-Überschuss-Rechnung und bereitet alles so auf, dass der Steuerberater es übernehmen kann. Das Programm läuft nur auf deinem Mac: kein Konto, keine Cloud, keine PIN, kein Internet. Deine Belege liegen als normale Dateien im Ordner `Flurakio Buchhaltung` in deinem Benutzerordner.

Ein Projekt von [Flurakio](https://flurakio.de): Programme, mit KI entwickelt, kostenlos für alle, Code offen.

## Herunterladen

Neueste Version unter **Releases** auf dieser Seite: Datei `Flurakio-Buchhaltung.dmg`.

1. Datei öffnen und „Flurakio Buchhaltung“ in den Ordner „Programme“ ziehen.
2. **Erster Start:** Das Programm ist nicht bei Apple beglaubigt (das kostet eine Jahresgebühr, das Programm soll kostenlos bleiben). macOS fragt deshalb beim ersten Öffnen nach:
   - Programm einmal öffnen, die Meldung mit „Fertig“ schließen.
   - Systemeinstellungen → Datenschutz & Sicherheit → ganz unten „Dennoch öffnen“.

Voraussetzung: macOS 13 (Ventura) oder neuer, Apple Silicon oder Intel.

## Was das Programm kann

- **Belege erfassen:** mit dem iPhone scannen (Finder → Rechtsklick → „Vom iPhone importieren“), PDF, E-Rechnung (XML) oder Foto. Das Programm liest Datum, Nummer, Beträge und Steuersatz, du prüfst jedes Feld.
- **Offen / bezahlt**, Storno mit Grund. Gelöscht wird nichts, jeder Schritt steht in einem Journal mit Prüfsummen.
- **Eigene Rechnungen** mit deinen Firmendaten als PDF/A-3 mit eingebetteter E-Rechnung (ZUGFeRD, Profil EN 16931), bei Behörden zusätzlich XRechnung.
- **Für den Steuerberater:** Belegliste und Zusammenfassung als CSV, DATEV-Buchungsstapel mit Belegen, Sicherung als ZIP, „Alles prüfen“.
- **Vorlage Verfahrensdokumentation** im Datenordner, zum Ausfüllen mit dem Steuerberater.

## Ehrlich gesagt: noch nicht geprüft

- **DATEV-Export:** Format nach der öffentlichen DATEV-Formatbeschreibung gebaut, ein Probe-Import bei einem Steuerberater steht noch aus. Offen ist vor allem, ob der Steuerschlüssel ein- oder vierstellig erwartet wird.
- **E-Rechnung:** mit Testdaten im Prüfprogramm Mustang (Version 2.27.0) als gültig geprüft, nicht mit jedem Fall aus der Praxis. Wichtig: Ohne USt-IdNr. in „Meine Firmendaten“ lehnen die Prüfprogramme die E-Rechnung ab (Regel BR-CO-26), das Programm warnt davor.
- **Intel-Macs:** Die App enthält eine Intel-Fassung, getestet wurde bisher nur auf Apple Silicon.
- Das Programm ersetzt keine steuerliche Beratung. Bitte mit dem Steuerberater abstimmen. Nutzung ohne Gewähr (siehe Lizenz).

## Selbst bauen (für Entwickler)

Benötigt: Xcode (kostenlos im Mac App Store).

```bash
./scripts/fetch_python.sh   # lädt Python von python-build-standalone und prüft die Prüfsummen
./scripts/build_app.sh      # baut build/Flurakio Buchhaltung.app
./scripts/build_dmg.sh      # packt build/Flurakio-Buchhaltung.dmg
```

Zum Ausprobieren ohne App reicht das Python des Macs: `cd App && python3 server.py --daten /tmp/test`.
Aufbau des Codes: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Mitmachen

Fehler oder Ideen bitte unter **Issues** melden, Verbesserungen gerne als Pull Request.

## Lizenz

[MIT-Lizenz](LICENSE): kostenlos nutzen, ändern, weitergeben. Mitgelieferte fremde Teile (Python, Schrift Bitstream Vera) siehe [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

---

## English

Free bookkeeping app for German small businesses (receipts, invoices with e-invoice ZUGFeRD/XRechnung, CSV and DATEV export for the tax advisor). Runs only locally on your Mac (Python server on 127.0.0.1 in a WebKit window), no account, no cloud. Download `Flurakio-Buchhaltung.dmg` from **Releases**; the app is ad-hoc signed, not notarized: on first launch use System Settings → Privacy & Security → "Open Anyway". MIT licensed.
