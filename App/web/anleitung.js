// Anleitung (04.12.2026): kleiner Knopf oben rechts, öffnet ein Fenster mit aufklappbaren Abschnitten.
// Nur Aussagen, die zum Programm passen. Steuerfragen werden an den Steuerberater verwiesen, nichts wird zugesichert.
const ANL_MAC = true;    // Mac-Programm
const ANL_BEREICH = ANL_MAC ? "Anwendung" : "Bereich";

const ANLEITUNG = [
  ["Was dieses Programm macht", `
    <p>Die Flurakio Buchhaltung ordnet Ihre Belege und bereitet die Daten so auf, dass Ihr Steuerberater sie direkt übernehmen kann.
    Sie ist ein <b>Übermittlungsprogramm</b>: Sie erfassen Rechnungen, das Programm legt sie geordnet ab, rechnet Summen und
    erstellt am Ende einen Export im DATEV-Format (das Format, das die meisten Steuerkanzleien einlesen).</p>
    <p>Gedacht ist sie für die Einnahmen-Überschuss-Rechnung, kurz EÜR (die einfache Gewinnermittlung für Selbstständige und kleine
    Firmen: Einnahmen minus Ausgaben). Lohnabrechnung, Bilanz und die Übertragung an das Finanzamt macht das Programm nicht.
    Es ersetzt keine Steuerberatung.</p>`],
  ["Das Menü", `
    <p>Am Computer und am iPad steht das Menü links, am Handy und bei wenig Höhe (Gerät quer) unten.</p><ul>
    <li><b>Rechnung scannen</b> steht ganz oben (am Handy das Plus in der Mitte).</li>
    <li><b>Täglich</b>: Übersicht, Offen (mit der Zahl der offenen Rechnungen), Einnahmen und Ausgaben.</li>
    <li><b>Schreiben</b>: Rechnungen an Ihre Kunden.</li>
    <li><b>Auswerten</b>: Auswertung, Ordner und Export.</li>
    <li>Ganz unten: diese Anleitung.</li></ul>
    <p>Mit dem kleinen Pfeil oben am Menü klappen Sie es ein, dann sehen Sie nur die Symbole. Am Handy steht alles, was unten keinen Platz hat, unter <b>Mehr</b>.</p>`],
  ["Eine Rechnung erfassen", `<ol>
    <li>Oben auf <b>„Rechnung scannen“</b> tippen. ${ANL_MAC ? "Datei wählen oder mit dem iPhone in den Ordner Eingang scannen."
      : "Am Handy öffnet sich die Kamera. Am Computer wählen Sie eine Datei oder fotografieren über einen QR-Code mit dem Handy (siehe „Rechnung mit dem Handy fotografieren“). PDF, Foto und E-Rechnung gehen."}</li>
    <li>Das Programm liest Datum, Rechnungsnummer, Lieferant und Beträge vor. <b>Das ist nur ein Vorschlag.</b> Bitte jedes Feld mit
      der Rechnung vergleichen. Steht beim Datum „nicht erkannt“, tragen Sie es von der Rechnung ab (auf englischen Rechnungen oft
      „Date of issue“).</li>
    <li>Kategorie wählen, zum Beispiel „Software und Abos“, und angeben, ob die Rechnung schon <b>bezahlt</b> oder noch <b>offen</b> ist.</li>
    <li>„Prüfen und ablegen“. Der Beleg bekommt eine fortlaufende Nummer (A-2026-0001 für Ausgaben, E-2026-0001 für Einnahmen).</li></ol>
    <p>Dieselbe Datei nimmt das Programm nur einmal an. So kann nichts doppelt gebucht werden.</p>
    <p>Falsch gescannt oder doppelt hochgeladen? Solange eine Datei noch im <b>Eingang</b> liegt, also noch nicht abgelegt ist, können Sie sie
    mit <b>„Löschen“</b> herausnehmen. Das geht in der Liste „Im Eingang“, im Prüf-Fenster und unter „Ordner“. Abgelegte Belege werden
    nicht gelöscht, sondern storniert (siehe „Einen Fehler korrigieren: Storno“).</p>`],
  ...(ANL_MAC ? [] : [["Rechnung mit dem Handy fotografieren", `
    <p><b>Am Handy oder Tablet</b> öffnet „Rechnung scannen“ direkt die Kamera. Legen Sie die Rechnung auf einen ruhigen, hellen Untergrund
    und fotografieren Sie gerade von oben, alle vier Ecken im Bild.</p>
    <p><b>Am Computer</b> fotografieren Sie mit dem Handy. So geht es:</p><ol>
    <li>Am Computer „Rechnung scannen“ oder „Einnahme hinzufügen“ öffnen und auf <b>„Foto mit dem Handy“</b> klicken. Es erscheint ein QR-Code.</li>
    <li>Den QR-Code mit der Kamera des Handys scannen und den Link öffnen.</li>
    <li>Am Handy mit Ihrem Zugang anmelden, genauso wie am Computer.</li>
    <li><b>„Rechnung fotografieren“</b> antippen und die Rechnung fotografieren. Mehrere Rechnungen nacheinander gehen auch.</li>
    <li>Am Computer steht dann <b>„Verbunden“</b> mit dem Namen des Geräts, zum Beispiel iPhone. Das Foto erscheint im Eingang und öffnet sich
      zum Prüfen. Geprüft und abgelegt wird am Computer.</li>
    <li>Zum Schluss am Handy <b>„Fertig und abmelden“</b> antippen. Danach ist das Handy getrennt. Beim nächsten Mal wieder den QR-Code scannen
      und anmelden.</li></ol>
    <p>Landet das Handy nach der Anmeldung im ganzen Programm statt bei „Rechnung fotografieren“, tippen Sie dort auf „Rechnung scannen“ oder
    „Einnahme hinzufügen“. Die Kamera öffnet sich, und das Foto kommt am Computer genauso im Eingang an.</p>
    <p>Hält das Programm Ihr Gerät für das falsche, schalten Sie unter den beiden Karten um: <b>„Ich bin am Computer“</b> oder
    <b>„Ich bin an einem Gerät mit Kamera“</b>.</p>
    <p>Fotos liest das Programm mit einer Texterkennung. Bei einem schiefen, dunklen oder unscharfen Foto klappt das schlechter als bei einer PDF.
    Prüfen Sie bei Fotos die Beträge deshalb besonders genau.</p>`]]),
  ["Offen und bezahlt", `
    <p><b>Offen</b> heißt: Die Rechnung ist da, aber noch nicht bezahlt. Sie steht unter „Offen“, mit Fälligkeit, wenn Sie eine
    eingetragen haben. Überfälliges ist farbig markiert.</p>
    <p>Sobald Sie bezahlt haben, tippen Sie dort auf <b>„Bezahlt“</b> und tragen den Tag der Zahlung ein (so wie er auf dem Kontoauszug
    steht). Die Datei wandert dann von selbst in den Ordner Ausgaben.</p>`],
  ["Einnahmen, also Rechnungen an Ihre Kunden", `
    <p>Unter <b>„Einnahme hinzufügen“</b> legen Sie Rechnungen ab, die Sie selbst geschrieben haben. Sie ordnen jede einem ${ANL_BEREICH}
    zu, zum Beispiel einer Sparte oder einem Produkt. So sehen Sie später, womit Sie wie viel eingenommen haben. Auch hier gilt
    offen oder bezahlt: Erst wenn das Geld da ist, auf „Bezahlt“ tippen.</p>`],
  ["Einen Fehler korrigieren: Storno", `
    <p>Gebuchte Belege kann man nicht ändern oder löschen. Das ist Absicht und gehört zu den GoBD (den Regeln der Finanzverwaltung für
    digitale Buchführung): Jede Buchung muss nachvollziehbar bleiben.</p>
    <p><b>So korrigieren Sie einen Fehler:</b></p><ol>
    <li>Den falschen Beleg in der Liste suchen (Ausgaben, Einnahmen oder Offen) und auf <b>„Storno“</b> tippen.</li>
    <li>Einen kurzen Grund eintragen, zum Beispiel „Rechnungsdatum falsch“ oder „Betrag falsch gelesen“.</li>
    <li>Dieselbe Datei noch einmal hochladen und richtig ablegen. Nach einem Storno nimmt das Programm sie wieder an.</li></ol>
    <p>Der stornierte Beleg wird nicht gelöscht. Er liegt danach im Ordner <b>Storniert</b>, ist durchgestrichen markiert und zählt in keiner
    Summe und in keinem Export mehr mit. Im Protokoll steht, wann und warum storniert wurde.</p>`],
  ["Die Ordner verstehen", `<ul>
    <li><b>Ausgaben / Jahr / Jahr_Monat</b>: bezahlte Eingangsrechnungen.</li>
    <li><b>Offen / Jahr / offen_Jahr_Monat</b>: Rechnungen, die Sie noch bezahlen müssen.</li>
    <li><b>Einnahmen / ${ANL_BEREICH} / Jahr</b>: Ihre Rechnungen an Kunden, offene mit „offen“ im Ordnernamen.</li>
    <li><b>Storniert / Jahr</b>: stornierte Belege, aufbewahrt, aber nicht mehr gültig.</li>
    <li><b>Eingang</b>: hochgeladen, aber noch nicht abgelegt. Hier sollte am Ende nichts liegen bleiben. Falsches können Sie hier mit „Löschen“ herausnehmen.</li>
    <li><b>Export_Steuerberater</b>: Ihre Exporte für den Steuerberater.</li></ul>
    <p><b>Welcher Monat?</b> Ein Beleg liegt immer im Monat seines <b>Rechnungsdatums</b>. Eine Rechnung vom 15. November liegt in Jahr_11,
    auch wenn Sie sie erst im Dezember erfassen oder bezahlen.</p>
    <p>Der Dateiname enthält Datum, Belegnummer, Geschäftspartner und Betrag, zum Beispiel
    <code>2026-11-15_A-2026-0007_Muster_GmbH_119,00EUR.pdf</code>. So finden Sie jeden Beleg auch ohne das Programm.</p>`],
  ["Rechnungsdatum oder Zahlungsdatum?", `
    <p>Beide Daten sind wichtig, aber für verschiedene Dinge:</p><ul>
    <li><b>Rechnungsdatum</b> (steht auf der Rechnung): bestimmt den Ordner und die Belegnummer.</li>
    <li><b>Zahlungsdatum</b> (Tag, an dem das Geld geflossen ist): In der EÜR zählt eine Einnahme oder Ausgabe in der Regel dann, wenn
      sie bezahlt wird. Deshalb bucht der DATEV-Export am Zahlungstag, und die Auswertung rechnet standardmäßig „nach Zahlungsdatum“.</li></ul>
    <p>Wann genau die Umsatzsteuer und die Vorsteuer (die Steuer auf Ihren Einkäufen, die Sie zurückbekommen) angemeldet werden, hängt von
    Ihrer Situation ab. Das klären Sie bitte mit Ihrem Steuerberater (siehe unten).</p>`],
  ["Netto, Umsatzsteuer, Brutto", `<ul>
    <li><b>Netto</b>: der Betrag ohne Steuer.</li>
    <li><b>USt</b> (Umsatzsteuer, auch Mehrwertsteuer): meist 19 %, bei manchen Waren 7 %.</li>
    <li><b>Brutto</b>: Netto plus Umsatzsteuer, also das, was tatsächlich gezahlt wird.</li>
    <li><b>0 %</b> wählen Sie, wenn auf der Rechnung keine deutsche Umsatzsteuer steht, zum Beispiel bei manchen Anbietern aus dem Ausland
      oder wenn Sie Kleinunternehmer sind. Ob und wie das gebucht wird, sagt Ihnen Ihr Steuerberater.</li></ul>
    <p>Ergibt Netto plus USt nicht genau den Bruttobetrag, fragt das Programm vor dem Speichern nach.</p>`],
  ["SKR 03, SKR 04 und die Export-Einstellungen", `
    <p>Ein <b>Kontenrahmen</b> ist eine feste Liste von Kontonummern, nach der Buchhaltungen geordnet werden. In Deutschland sind
    <b>SKR 03</b> und <b>SKR 04</b> am weitesten verbreitet (SKR heißt Standardkontenrahmen). Beide sind richtig, sie nummerieren nur
    anders. Wichtig ist, dass Sie <b>denselben</b> nehmen wie Ihr Steuerberater.</p>
    <p>Das Programm ordnet jeder Kategorie ein passendes Konto zu, zum Beispiel „Telefon“ einem Telefonkonto. Unter Export, „Konten je
    Kategorie“, können Sie die Nummern sehen und ändern, wenn Ihr Steuerberater andere Konten möchte.</p>
    <p><b>Eigene Kategorien:</b> Fehlt eine Kategorie, legen Sie sie dort unter „Eigene Kategorien“ mit Namen und Konto an. Das Konto
    nennt Ihnen Ihr Steuerberater. Danach steht die Kategorie beim Erfassen zur Auswahl. Entfernen geht nur, solange kein Beleg sie nutzt,
    damit alte Buchungen ihre Bedeutung behalten. Das Konto lässt sich jederzeit ändern.</p><ul>
    <li><b>Geldkonto</b>: das Konto für Ihre Bank, über das die Zahlungen laufen.</li>
    <li><b>Berater- und Mandantennummer</b>: bekommen Sie von Ihrem Steuerberater. Damit ordnet seine Software den Export Ihnen zu.</li>
    <li><b>Steuerschlüssel</b>: eine kleine Zahl an jeder Buchung, die der Software sagt, welche Steuer gilt (zum Beispiel 9 für 19 %
      Vorsteuer). Einstellig ist üblich. Fragen Sie, wie Ihr Steuerberater es möchte.</li></ul>`],
  ["Daten an den Steuerberater übermitteln", `<ol>
    <li>Unter <b>Export</b> das Jahr wählen und „DATEV 2026 erstellen“ tippen (die Jahreszahl ist das gewählte Jahr). Es entstehen eine Datei je Monat, eine fürs ganze Jahr und
      ein ZIP mit allen Belegen. Zusätzlich erstellen Sie unter Export die Belegliste und die Zusammenfassung als CSV (für Excel und
      die Software des Steuerberaters) und als PDF (zum Lesen und Ablegen).</li>
    <li>Die Dateien herunterladen und Ihrem Steuerberater auf dem Weg schicken, den er Ihnen vorgibt (viele Kanzleien haben ein sicheres
      Upload-Portal).</li>
    <li>Beim ersten Mal den Steuerberater bitten, einen <b>Probe-Import</b> zu machen. Dann wissen beide Seiten, dass alles passt.</li></ol>
    <p>Wie oft Sie exportieren (monatlich, vierteljährlich, jährlich), sprechen Sie mit Ihrem Steuerberater ab.</p>
    ${ANL_MAC ? "" : "<p>In der Testversion sind Export und Sicherung gesperrt. Nach dem Kauf der Lizenz ist beides frei.</p>"}`],
  ["Das Änderungsjournal", `
    <p>Unter <b>Export</b> steht das <b>Änderungsjournal</b>. Darin steht alles, was passiert ist, mit Datum und Uhrzeit: jeder erfasste
    Beleg, jede Zahlung, jede Stornierung, verschobene Dateien und jede Änderung an Kategorien und DATEV-Konten.</p>
    <p>Das Journal lässt sich nicht bearbeiten oder löschen. Jede Zeile trägt eine <b>Prüfsumme</b> (ein digitaler Fingerabdruck) der Zeile
    davor. Würde jemand später etwas ändern, passt die Kette nicht mehr und „Alles prüfen“ meldet das. So lässt sich zeigen, dass nichts
    heimlich geändert wurde. Das Journal können Sie als CSV und als PDF herunterladen, zum Beispiel für Ihren Steuerberater.</p>`],
  ["Was Sie Ihren Steuerberater fragen sollten", `
    <p>Am besten einmal zu Beginn, mit dieser Liste:</p><ul class="anl-liste">
    <li>Arbeiten Sie mit <b>SKR 03 oder SKR 04</b>?</li>
    <li>Wie lauten meine <b>Berater- und Mandantennummer</b>?</li>
    <li>Welche Nummer soll mein <b>Geldkonto</b> (Bank) haben?</li>
    <li>Steuerschlüssel <b>einstellig oder vierstellig</b>?</li>
    <li>Passen die <b>Konten je Kategorie</b> so, oder möchten Sie andere?</li>
    <li>Bin ich <b>Kleinunternehmer</b>, und wie gehe ich mit Rechnungen ohne Umsatzsteuer um?</li>
    <li>Versteuere ich nach <b>vereinnahmten oder vereinbarten Entgelten</b> (Ist- oder Soll-Versteuerung)?</li>
    <li>Wie behandeln wir <b>Rechnungen aus dem Ausland</b>?</li>
    <li>Was mache ich bei <b>teuren Anschaffungen</b>, zum Beispiel einem Laptop (Abschreibung über mehrere Jahre)?</li>
    <li>Wie oft und auf welchem Weg soll ich Ihnen den <b>Export schicken</b>?</li>
    <li>Wie lange muss ich meine Belege <b>aufbewahren</b>?</li></ul>`],
  ["Wenn Sie etwas nicht wissen", `<ul>
    <li><b>Nicht raten.</b> Lieber eine Rechnung einen Tag offen lassen als falsch ablegen.</li>
    <li>Schreiben Sie Ihre Frage in das Feld <b>Notiz</b> des Belegs. Die Notiz steht mit in der Belegliste (CSV), die Sie unter Export erstellen.</li>
    <li>Bei der Kategorie unsicher? <b>„Sonstiges“</b> wählen und den Steuerberater fragen. Er kann das Konto bei sich anpassen.</li>
    <li>Etwas falsch abgelegt? Kein Problem: <b>Storno</b> und neu erfassen (siehe oben).</li>
    <li>Fragen und Fehler zum Programm bitte auf GitHub unter „Issues“ melden. Steuerliche Fragen beantwortet Ihr Steuerberater.</li></ul>`],
  ["Sicherheit und Aufbewahrung", `<ul>
    <li><b>Nichts wird gelöscht.</b> Jede Änderung ist eine neue Zeile im Protokoll.</li>
    <li>Das Protokoll ist mit <b>Prüfsummen</b> verkettet (eine Art digitaler Fingerabdruck). Unter Export, „Alles prüfen“, sehen Sie, ob alle
      Belege und Buchungen unverändert sind.</li>
    <li>Unter Export, „Sicherung erstellen“, laden Sie Ihre ganze Ablage als ZIP herunter. Ihre Daten gehören Ihnen.</li>
    <li>Im Ordner liegt eine <b>Verfahrensdokumentation</b> als Vorlage. Sie beschreibt, wie Sie Belege erfassen und ablegen. Die GoBD verlangen
      so eine Beschreibung. Passen Sie sie an Ihren Betrieb an.</li></ul>`],
];

function anleitung() {
  const teile = ANLEITUNG.map(([t, h], i) => `<details class="anl"${i === 0 ? " open" : ""}><summary>${t}</summary><div>${h}</div></details>`).join("");
  dialog("Anleitung", `<div class="anleitung">${teile}</div>`, `<button class="knopf" data-zu>Schließen</button>`);
}
