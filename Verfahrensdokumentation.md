# Verfahrensdokumentation Buchhaltung

[Firmenname, Inhaber]
Vorlage aus der kostenlosen Flurakio Buchhaltung. **Ungeprüft:** bitte mit dem Steuerberater durchgehen und an den eigenen Betrieb anpassen. Alles in eckigen Klammern selbst ausfüllen.

## 1. Wofür
Ablage aller Eingangsrechnungen (Ausgaben) und Ausgangsrechnungen (Kundenrechnungen) als Grundlage für die Einnahmen-Überschuss-Rechnung. Umsatzsteuer: [19 % / 7 % / Kleinunternehmer].

## 2. Womit
Programm „Flurakio Buchhaltung“ (kostenlos, offener Code), läuft nur auf dem Mac von [Name] (lokale Seite unter 127.0.0.1, kein Zugriff aus dem Netz). Daten liegen im Ordner `Flurakio Buchhaltung` im Benutzerordner, nicht in einer Cloud.

## 3. Wie ein Beleg ins System kommt
1. Papierrechnung mit dem iPhone scannen (Finder: Rechtsklick → Vom iPhone importieren → Dokumente scannen) in den Ordner `Eingang`, oder digitale Rechnung (PDF, E-Rechnung als XML) aus einem Ordner hinzufügen.
2. Das Programm liest Datum, Rechnungsnummer, Beträge und Steuersatz. Bei E-Rechnungen werden die eingebetteten Daten gelesen, sonst der Text bzw. die Texterkennung.
3. [Name] prüft jedes Feld im Prüf-Fenster, gibt an, ob die Rechnung bezahlt oder offen ist, und speichert.
4. Der Beleg bekommt eine fortlaufende Nummer (`A-Jahr-0001` für Ausgaben, `E-Jahr-0001` für Einnahmen) und wird ohne Änderung des Inhalts in den Monatsordner nach Rechnungsdatum verschoben.

## 4. Ordner
- `Ausgaben/<Jahr>/<Jahr>_<Monat>` bezahlte Eingangsrechnungen
- `Offen/<Jahr>/offen_<Jahr>_<Monat>` offene Eingangsrechnungen
- `Storniert/<Jahr>` stornierte Belege (aufbewahrt, aber nicht mehr gültig)
- `Einnahmen/<Bereich>/<Jahr>/<Bereich>_Einnahmen_<Jahr>_<Monat>` bezahlte, `..._offen_...` offene Kundenrechnungen
- `Export_Steuerberater/<Jahr>` Belegliste und Zusammenfassung als CSV
- `_System` Journal und Einstellungen

## 5. Unveränderbarkeit
- Jeder Vorgang (erfasst, bezahlt, storniert) steht als neue Zeile im Journal `_System/journal.jsonl`. Zeilen werden nie geändert oder gelöscht. Jede Zeile enthält die Prüfsumme der vorherigen, eine nachträgliche Änderung fällt bei der Prüfung auf.
- Für jede Belegdatei ist eine SHA-256-Prüfsumme gespeichert. Die Funktion „Prüfen“ vergleicht sie mit der Datei.
- Falsch erfasste Belege werden storniert (mit Grund) und neu erfasst. Die Datei bleibt erhalten und wandert nach `Storniert/<Jahr>`; die Verschiebung steht im Journal, die Prüfsumme bleibt gleich.
- Eine Datei, die schon als gültiger Beleg erfasst ist, nimmt der Eingang nicht ein zweites Mal an. Doppelt hochgeladene Dateien legt das Programm beim Start nach `_System/Eingang_doppelt` (nichts wird gelöscht).
- Bezahlte offene Rechnungen werden mit Zahlungsdatum markiert. Die Datei wechselt den Ordner, Name und Inhalt bleiben gleich.

## 6. Sicherung und Aufbewahrung
- Sicherung als ZIP über die Seite „Export & Sicherung“ in den Ordner `Flurakio Buchhaltung_Sicherungen`. Zusätzlich Time Machine bzw. Kopie auf ein externes Laufwerk (Rhythmus: [festlegen]).
- Das Programm löscht keine Belege. Aufbewahrungsfristen: mit dem Steuerberater klären.
- Umzug auf einen neuen Mac: Ordner `Flurakio Buchhaltung` kopieren und das Programm neu installieren.
