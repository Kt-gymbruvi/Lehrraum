# SPEC – Mitmachen vorbereiten: Knopf „Zettel sammeln“, Quizzo/Klassenfunk-Knöpfe starten Mitmachen mit

Stand: 17.12.2026 · Entscheidungen der Lehrkraft vom 17.12.2026 · Etappe M1 veröffentlicht (17.12.2026), M2 offen
Baut auf SPEC-stunden-und-startknoepfe (Etappen K und L), SPEC-whiteboard (W4 „Zettel sammeln“) und
SPEC-unterricht-steuern (Klassenfunk/Quizzo über Mitmachen, Migrationen 023/024) auf.

## Wunsch der Lehrkraft (17.12.2026)
- „Zettel sammeln“ bei Mitmachen **beim Planen vorbereiten** können.
- Die Knöpfe für **Klassenfunk oder Quizzo** auf der Tafel sollen im Unterricht ohne zweiten Handgriff auch die
  Schülergeräte erreichen.

## Entscheidungen der Lehrkraft (17.12.2026)
1. **Eigener Knopf „Zettel sammeln“ auf der Tafel:** Frage, Zettel je Schüler und „Namen an der Tafel“ werden beim
   Planen am Knopf festgelegt; ein Tipp startet Mitmachen sofort mit dieser Frage.
2. **Quizzo- und Klassenfunk-Knöpfe starten Mitmachen mit:** Läuft in der Klassentafel noch kein Mitmachen, startet
   ein Tipp es mit, und Quiz bzw. Präsentation erreichen die Schülergeräte.
3. **Beides sofort:** Ohne laufendes Mitmachen öffnet ein Tipp auf einen Quizzo-/Klassenfunk-Knopf die Lobby im neuen
   Tab **und** auf der Tafel das Mitmachen-Fenster mit QR-Code. Wer den Mitmachen-Code scannt, sieht gleich
   „Zum Quizzo“ bzw. „Zum Klassenfunk“.
4. **Läuft schon ein Mitmachen, gibt der Zettel-Knopf nur einen Hinweis** – nichts wird beendet oder überschrieben.
5. **In „Präsentieren“ beendet ein Tipp, der Mitmachen startet, die Bühne**, damit QR-Code und Fenster sichtbar sind.
6. **Aussehen:** gelbe Kachel mit gezeichnetem Klebezettel.

## Heutiger Stand (zum Vergleich)
- Start-Knöpfe gibt es für Quizzo, Klassenfunk, Lernangebot und YouTube-Video (`art: 'start'`, `STARTZIELE` in
  `kern/modell.ts`, Datenmodell Version 20). Ein Tipp (bei jedem Werkzeug außer der Auswahl, auch in „Präsentieren“)
  startet; Ablauf in `tafel/starten.ts`.
- Quizzo/Klassenfunk-Knopf: Tab vorab öffnen, Spiel bzw. Präsentation anlegen, Lobby im Tab. **Nur wenn** in der
  Klassentafel schon eine Freigabe läuft, geht die PIN an sie (`quizzoAnFreigabe`, `klassenfunkAnFreigabe`).
- „Zettel sammeln“ wird nur im Freigabefenster eingestellt (Art, Frage, 1/3/5/10 Zettel, Namen ja/nein, Zeit 20 min,
  2 Gast-Plätze) und mit „Starten“ begonnen (`starteFreigabe` in `speicher/freigabe.ts`, `neuesSammeln` in
  `kern/sammeln.ts`).

## Etappe M1 – Knopf „Zettel sammeln“ (Datenmodell Version 21)
### Datenmodell
- Fünfte Art des Start-Knopfs: `ziel: 'zettel'`. Dazu am Knopf:
  - `titel` = die Frage (wie bei „Zettel sammeln“ höchstens so lang wie dort erlaubt; leer ist erlaubt → „Zettel“),
  - `zettel?: 1 | 3 | 5 | 10` (Start 3, `ZETTEL_VORGABE`),
  - `namen?: boolean` (Start: ohne Namen),
  - `zielId` = feste Kennung `'zettel'` (das Feld ist Pflicht; es zeigt auf nichts auf dem Server).
- **Version 21**, weil ein Gerät mit Version 20 den unbekannten Knopf sonst still verwerfen und beim Abgleich die
  Tafel ohne ihn zurückschreiben würde. Umwandlung 20 → 21: nichts zu tun, nur Versionsnummer.
- Verschieben, Größe, Sperren, Rückgängig, Kopieren, Stunde/Bibliothek und „nie auf Schülerseiten“ gelten ohne
  Zusatzcode, weil es ein Start-Knopf ist. Der Knopf enthält keine Schülerdaten.

### Aussehen
- Wie die anderen Knöpfe (180 × 292 Tafel-Einheiten): **gelbe Kachel mit gezeichnetem Klebezettel** (eigenes SVG in
  `ui/Symbol.tsx`, im Canvas nachgezeichnet), darunter die Frage (höchstens zwei Zeilen, sonst „…“) und klein
  „Zettel sammeln · 3 je Schüler“ bzw. „… · mit Namen“.

### Anlegen und Ändern
- Feld „Unterricht“ bekommt einen Eintrag **„Zettel sammeln“**: Frage, Zettel je Schüler (1/3/5/10), Schalter
  „Namen an der Tafel“, Knopf **„Auf die Tafel“** (Knopf erscheint in der Mitte der Ansicht und ist ausgewählt).
  Ist genau ein Zettel-Knopf ausgewählt, heißt der Knopf **„Knopf ändern“** und übernimmt die Einstellungen
  (Lage und Größe bleiben) – ein Befehl, rücknehmbar.
- Ändern: Zettel-Knopf auswählen, dann „Unterricht“ → „Zettel sammeln“ – die Felder zeigen seine Werte, der Knopf heißt
  „Knopf ändern“. (Ein eigenes „T“ an der Auswahl ist nicht gebaut.) Auch in der **freien Tafel** anlegbar (zum Planen).
- **Auch im Fenster „Mitmachen“** (Wunsch der Lehrkraft, 17.12.2026): unter „Zettel sammeln“ der Bereich „Für später
  vorbereiten“ mit „Als Knopf auf die Tafel“ – Frage, Anzahl und Namen werden übernommen, nichts wird gestartet.
- **Klassentafel, kein Mitmachen läuft:** Das Freigabefenster öffnet sich und startet sofort „Zettel sammeln“ mit
  Frage, Höchstzahl und Namen des Knopfs, Zeit 20 min, 2 Gast-Plätze (wie die Vorgaben im Fenster). QR-Code und
  Zettel erscheinen wie gewohnt; „Auf die Tafel (n)“ legt die Zettel wie bisher als Abschnitt mit der Frage als
  Titel in die sichtbare Mitte der gezeigten Seite.
- **Klassentafel, Mitmachen läuft schon:** nichts wird überschrieben. Das Freigabefenster öffnet sich mit der
  laufenden Freigabe und der Meldung „Mitmachen läuft schon. Zum Sammeln erst beenden.“
- **Freie Tafel:** Meldung „Zettel sammeln geht nur in der Tafel einer Klasse.“
- **Nicht angemeldet / kein Server:** dieselbe Meldung wie heute beim Starten von Mitmachen.
- **Präsentieren:** Der Tipp beendet die Bühne, dann wie oben.
- **Schülergeräte:** Knöpfe gibt es dort nicht (werden beim Verteilen weggelassen, wie heute).
- Zweimal schnell getippt startet nur einmal.

### Umsetzung
- `kern/modell.ts`: Ziel `zettel`, Prüfung (`zettel` nur 1/3/5/10, sonst Vorgabe; `namen` nur boolean), Version 21.
- `kern/startknopf.ts`: anlegen/ändern, Beschriftung „Zettel sammeln · …“.
- `schueler/Freigabefenster.tsx`: neue Eigenschaft `auftrag?: { art: 'zettel'; frage; anzahl; namen }` – ist sie
  gesetzt und läuft nichts, werden die Werte übernommen und `los()` einmal ausgelöst.
- `tafel/Tafel.tsx`: Tipp auf Zettel-Knopf → `setFreigabeOffen(true)` mit Auftrag; `Unterrichtwahl.tsx`: Eintrag.
- `tafel/zeichnen.ts`: Kachel zeichnen.
- Tests: Prüfung/Umwandlung 20 → 21, Werte außerhalb des Bereichs, Kopie, Tipp startet das Fenster mit den Werten,
  laufendes Mitmachen wird nicht überschrieben, freie Tafel meldet, Stunde/Bibliothek behält den Knopf.

## Etappe M2 – Quizzo/Klassenfunk-Knöpfe starten Mitmachen mit (keine Formatänderung, keine Migration)
- **Klassentafel, Mitmachen läuft:** wie heute (PIN an die laufende Freigabe).
- **Klassentafel, kein Mitmachen läuft:** Tab vorab öffnen (wie heute), dann Mitmachen-Fenster öffnen und Mitmachen
  starten, danach Spiel bzw. Präsentation anlegen; Lobby im Tab, QR-Code von Mitmachen auf der Tafel. Mitmachen wird mit der Art „Seite
  bearbeiten“ ohne Vorlage gestartet (Zeit 20 min, 2 Gast-Plätze); danach geht die PIN wie heute an die Freigabe.
  Auf den Schülergeräten erscheint das Blatt „Zum Quizzo“ bzw. „Zum Klassenfunk“ (vorhandenes `Materialblatt.tsx`).
- **Freie Tafel:** wie heute, nur die Lobby.
- Der Schnellstart im Feld „Unterricht“ bleibt, wie er ist (dort gibt es die Wahl „mit Mitmachen“ schon im
  Freigabefenster).
- In „Präsentieren“ beendet der Tipp die Bühne nur, wenn dabei Mitmachen gestartet wird.
- Scheitert der Start von Mitmachen (z. B. kein Netz zum Server), startet das Spiel trotzdem am Beamer; Meldung
  „Mitmachen konnte nicht starten – Schüler über den QR-Code der Lobby.“
- Tests: Knopf ohne laufende Freigabe startet eine Freigabe und meldet die PIN an; mit laufender Freigabe keine
  zweite; freie Tafel ohne Freigabe; Fehler beim Start von Mitmachen verhindert nicht das Spiel am Beamer.

## Offene Risiken
- Ein Tipp startet jetzt auch Serverzugriffe für Mitmachen: am Beamer im Unterricht einmal echt durchspielen.
- Tipp-Erkennung mit Stift und Handballen nur am echten Gerät beurteilbar.
