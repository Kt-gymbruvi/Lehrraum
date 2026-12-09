# SPEC – Whiteboard-Bausteine in der Tafel (Entwurf)

Stand: 09.12.2026 · **freigegeben** (Lehrkraft, 09.12.2026) · Etappe W1 gebaut (nicht veröffentlicht)

## Wunsch der Lehrkraft (09.12.2026)
- Auf den Tafeln einen „Whiteboard-Bereich“ mit den Funktionen der Whiteboard-Artefakte von Claude.

Entscheidungen der Lehrkraft (09.12.2026):
1. **Einsatz: alles soll möglich sein** – Concept-Maps und Fließschemata (z. B. Stoffwechsel, Nahrungsnetz), Ideen der Klasse sammeln und sortieren, Tafelbild-Strukturen.
2. **Schüler: „Zettel einschicken“ reicht** – keine Live-Zusammenarbeit mit Cursorn.
3. **Kein eigener Bereich:** neue Elemente in der vorhandenen Tafel. Auf der unendlichen Tafel ist das das Whiteboard, auf A4 bleibt es ein Arbeitsblatt.

## Abgleich mit dem Claude-Whiteboard

| Funktion dort | hier |
|---|---|
| Stift, Marker, Radierer, Text, Tabelle, Bilder, Seiten, Gruppen, Rückgängig, Timer, Laser | gibt es schon |
| Blöcke (Form mit Text), viele Formarten, Klebezettel, Verbinder, Abschnitte | **Etappen W1–W2** |
| Zellfarben und Wärmebild in Tabellen, Suchen, Sperren, Ausrichten/Aufräumen | **Etappe W3** |
| Zettel einschicken (statt gemeinsamer Fläche), Abstimmen mit Punkten | **Etappen W4–W5** |
| Live-Cursor, Folgen, Kommentare, Teilen-Link | **nicht vorgesehen** – braucht Echtzeit-Abgleich, der zur Ende-zu-Ende-Verschlüsselung und zu „neuerer Stand gilt“ nicht passt (Entscheidung 2) |
| Eingebettete HTML-Seiten | **nicht vorgesehen** – widerspricht „importierte Dateien werden nie ausgeführt“ |
| @claude, KI-Zeichnungen | **nicht vorgesehen** – widerspricht „keine KI-Aufrufe“ |
| Export als PNG | **nicht vorgesehen** – PDF speichern/teilen gibt es; ein Bildschirmfoto reicht für ein Bild |
| Handschrift durchsuchen | **nicht möglich** ohne Schrifterkennung; Suchen findet nur getippten Text |

## Etappe W1 – Blöcke und Klebezettel (Datenmodell Version 13)
- **Neue Formarten** in der Familie „Formen“: Raute, Sechseck, Pille (abgerundet), Parallelogramm, Zylinder (Speicher/Organ), Wolke, Dokument. Alle wie Rechteck: aufziehen, drehen, füllen, Linienart.
- **Text in geschlossenen Formen** (Rechteck, Ellipse, Dreieck und alle neuen): Doppeltippen auf die Form oder Tippen mit dem Textwerkzeug schreibt in sie hinein; Text mittig, bricht an der Breite der Form um, Schriftgröße wie beim Textwerkzeug. Wächst der Text über die Form, wächst die Form nach unten mit.
- **Helle Füllung** zusätzlich zu „ausgefüllt“ (deckend in Randfarbe): `hell` ist ein heller Ton der Farbe (Gelb, Orange, Rosa, Grün, Blau, Violett, Grau), damit dunkle Schrift darauf lesbar bleibt. Beim Antippen in der Kapsel: „Fläche: keine | hell | kräftig“.
- **Klebezettel** als eigene Elementart `zettel`: quadratisch (Start 180 × 180), heller Ton, Text darin, leichter Schatten; Text passt sich durch kleinere Schrift an, bevor er abgeschnitten wird. Werkzeug: neue Familie **„Zettel“** in der linken Leiste (Varianten Zettel | Abschnitt ab W2). Antippen legt einen Zettel an und öffnet sofort das Eingabefeld; Farbe in der Kapsel.
- Zettel und Blöcke lassen sich wie alles andere auswählen, verschieben, kopieren, löschen, rückgängig machen; Stift schreibt auf ihnen (Strich bleibt eigenes Element).
- Datenmodell: `Form` erhält `text?`, `textGroesse?`, `hell?`; neue `Formart`-Werte; neue Elementart `Zettel { x, y, b, h, text, groesse, farbe, drehung? }`. Version 12 wird ohne Änderung übernommen.
- Umgesetzt (09.12.2026): Die Blockformen stehen hinter „Weitere Formen“ in der Kapsel; lange Wörter verkleinern die Schrift statt zu trennen; ein neuer Zettel ohne Text wird verworfen; neue Zettel werden nicht ausgewählt.
- PDF-Export zeichnet beides mit (über `zeichnen.ts`).

## Etappe W2 – Verbinder und Abschnitte (Datenmodell Version 14)
- **Verbinder:** Eine Linie oder ein Pfeil, deren Anfang **und** Ende auf einem Block, Zettel, Text, Bild oder einer Tabelle beginnen, wird zum Verbinder (`art: 'verbinder'`, `von`, `nach` = Kennungen, dazu Spitzen, Linienart, Farbe, Stärke). Beim Verschieben, Drehen und Strecken der Enden läuft er mit. Endet nur eine Seite auf einem Element, bleibt es ein normaler Pfeil.
- Verlauf: **gerade** (Start) oder **eckig** (rechtwinklig, an der Auswahl umschaltbar); gerade Verbinder lassen sich biegen wie heute Linien.
- **Beschriftung:** Doppeltippen auf den Verbinder öffnet ein Eingabefeld; die Beschriftung steht mittig auf einer weißen Unterlage (z. B. „Glucose“, „wird gefressen von“).
- Wird ein Element gelöscht, verschwinden seine Verbinder im selben Schritt (ein Rückgängig holt beides zurück).
- Zusätzlich an einem ausgewählten Block: vier **Plus-Griffe** (44 px Trefferfläche); Ziehen aus einem Griff zieht einen Verbinder, Loslassen auf leerer Fläche legt dort einen **gleichen Block** an und verbindet ihn (schnelles Weiterbauen einer Concept-Map).
- **Abschnitte** (`art: 'abschnitt'`, Rahmen mit Titel, heller Ton): liegen immer hinter allem anderen. Verschieben nimmt mit, was beim Anfassen zur Mitte darin liegt (Zugehörigkeit wird nicht gespeichert, nur aus der Lage bestimmt). Größe ändern verschiebt nichts.

- Umgesetzt (09.12.2026): Plus-Griffe nur an Zettel und Whiteboard-Blöcken (nicht an leeren Umrissen); neue Blöcke mit 160 Lücke, gleich zum Schreiben offen; Abschnitte werden nur an Rand und Titelleiste getroffen und nicht gedreht; Beschriftung auch per Doppeltipp auf den Biegegriff.

## Etappe W3 – Tabelle, Suchen, Sperren, Ausrichten
- **Tabelle:** Farbe je Zelle (helle Töne) und **Wärmebild** je Spalte oder Zeile (Zahlen werden nach Größe eingefärbt). Datenmodell Version 15.
- **Suchen** (Lupe in der Kopfzeile, Strg + F): findet getippten Text in Text, Blöcken, Zetteln, Verbinder-Beschriftungen, Tabellen und Abschnittstiteln auf allen Seiten; Pfeile springen von Fund zu Fund (Seite wechseln, Ansicht hinführen, Fund kurz hervorheben).
- **Sperren** an der Auswahl: gesperrte Elemente lassen sich nicht auswählen, verschieben oder radieren (Schloss-Symbol beim Antippen; Entsperren über langes Drücken / Rechtsklick). Für Vorlagen und Arbeitsblätter, auf denen geschrieben wird. Feld `gesperrt?` – passt noch in Version 15.
- **Ausrichten und Aufräumen** an der Auswahl (ab zwei Elementen): links/mittig/rechts, oben/mittig/unten, gleich verteilen, „Als Raster ordnen“ (Zettel in Reihen mit gleichem Abstand).
- Umgesetzt (09.12.2026): Zellfarbe über das Füllwerkzeug; Wärmebild per Knopf (Spalten → Zeilen → aus); Gesperrtes verhält sich wie freie Fläche (Zug = Auswahlrahmen, Tipp = Schloss) und bleibt bei „Seite leeren“; Ausrichten als Unterreihe der Befehlsleiste; Suchen hebt mit einem Ring hervor statt auszuwählen; Suchen und Entsperren nicht im Schülermodus und nicht auf der Bühne.

## Etappe W4 – Zettel einschicken (baut auf Mitmachen auf)
- Im Freigabefenster „Mitmachen“ eine zweite Art: **„Zettel sammeln“** (statt „Seite bearbeiten“), mit Frage (z. B. „Was braucht eine Pflanze zum Wachsen?“) und Höchstzahl je Schüler (Start 3).
- Schülerseite: Frage, Textfeld, Farbe, „Senden“; eigene Zettel bis zum Ende ändern oder zurückziehen. Kein Zeichnen.
- Lehrkraft: Die Zettel erscheinen im Fenster laufend (Abruf wie bisher); **„Auf die Tafel“** legt sie als Raster in einem neuen Abschnitt mit der Frage als Titel in die sichtbare Mitte (rücknehmbar). Danach sortiert die Lehrkraft sie von Hand in Abschnitte.
- **Namen einstellbar:** Beim Start wählt die Lehrkraft „mit Namen“ oder „ohne Namen“. Ohne Namen stehen keine Namen auf den Zetteln an der Tafel (im Fenster sieht die Lehrkraft weiter, von wem ein Zettel ist); mit Namen trägt jeder Zettel unten klein den Vornamen.
- Technik: dieselbe Sitzung, derselbe Sitzungsschlüssel, dieselbe Abgabe (`lr_abgaben`, verschlüsselt); die Abgabe ist eine Seite, die nur Zettel enthält. Voraussichtlich **keine neue Migration**.
- **Abhängigkeit:** Mitmachen ist gebaut, aber nicht veröffentlicht; Migrationen 017–019 müssen vorher auf dem Server ausgeführt werden. Datenschutz ist mit der Schulleitung geklärt (09.12.2026).
- Umgesetzt (09.12.2026): Datenmodell Version 16 (`autor?` am Zettel); Höchstzahl 1/3/5/10, Standard „ohne Namen“; fünf feste Zettelfarben; eingehende Zettel bereinigt; „Auf die Tafel“ legt nur neue Zettel; keine Migration (`kern/sammeln.ts`).

## Etappe W5 – Abstimmen (optional)
- Nach dem Sammeln: „Abstimmen“ schickt die Zettel (nur Text, verschlüsselt) an die Schüler; jeder hat N Punkte (Start 3) und verteilt sie. An der Tafel erscheint je Zettel die Zahl der Punkte; „Nach Punkten ordnen“.
- Punkte werden gezählt, nicht namentlich gezeigt.
- Umgesetzt (09.12.2026): eigene Freigabe „Abstimmen“ mit neuem QR-Code über die ausgewählten Zettel/Abschnitte (ohne Auswahl alle der Seite); Punkte je Schüler 1/3/5, häufeln erlaubt; Punkte als Plakette am Zettel gespeichert (Datenmodell Version 17); „Punkte an die Zettel (und ordnen)“, an der Auswahl „Nach Punkten ordnen“ und „Punkte entfernen“ (`kern/abstimmen.ts`).

## Grundsätze für alle Etappen
- Logik nach `src/kern/` (neue Dateien voraussichtlich `bloecke.ts`, `verbinder.ts`, `ausrichten.ts`, `suche.ts`), ohne Browser getestet; jede Änderung als Befehl über `befehle.ts`.
- Jede Formatänderung = neue Version mit Umwandlung in `pruefeTafel`; ältere Geräte lehnen neuere Tafeln beim Abgleich ab, bis sie neu geladen sind.
- Griffe ≥ 44 px Trefferfläche, Bedienelemente ≥ 56 px; Maus, Finger, Stift.
- Zeichenfläche: Verbinder werden nur neu berechnet, wenn sich eines ihrer Enden bewegt; Messung mit `#/pruefen`.
- Am iPad und SMART Board prüfen, vor allem: Text in Formen mit Bildschirmtastatur, Ziehen von Verbindern mit Stift und Finger, Abschnitte verschieben bei vielen Zetteln.

## Entschieden (09.12.2026, Lehrkraft)
1. Reihenfolge W1 → W2 → W3 → W4 → W5.
2. **Eigene Familie „Zettel“** in der linken Leiste (Varianten Zettel | Abschnitt).
3. Namen auf eingeschickten Zetteln **einstellbar** (W4).
4. **Alle Whiteboard-Funktionen auch auf der Bühne (Präsentieren)** – gerade dort, weil mehr Platz ist: Familie „Zettel“ auf der Bühne, Formen mit den neuen Arten, Text in Formen, Verbinder, Abschnitte; Kapsel mit den passenden Einstellungen.
