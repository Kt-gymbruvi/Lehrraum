# SPEC – Start-Knöpfe und gespeicherte Stunden

Stand: 12.12.2026 · Entscheidungen der Lehrkraft vom 12.12.2026 · Etappe K gebaut (nicht veröffentlicht), Etappe D offen
Baut auf SPEC-unterricht-steuern (Schnellstart S7, Rückweg S8) auf; erster Schritt zum „vorbereiteten Stundenablauf“ (Roadmap Phase 7).

## Wunsch der Lehrkraft (12.12.2026)
- Auf die Tafel **Knöpfe im Aussehen des Quizzo- bzw. Klassenfunk-Symbols** legen, die beim Planen mit einem
  bestimmten Quiz bzw. einer bestimmten Präsentation verknüpft werden. Im Unterricht: Abbildungen/PDF zeigen,
  Knopf antippen → genau dieser Klassenfunk bzw. dieses Quizzo startet.
- **Seiten (z. B. 1–7) als fertige Stunde speichern**, später wieder öffnen oder als Datei einspielen.

## Entscheidungen der Lehrkraft (12.12.2026)
1. **Knopf startet sofort:** Modus (Quizzo: Einzeln oder 2–6 Teams) wird beim Planen am Knopf festgelegt; ein Tipp
   öffnet die Lobby mit QR-Code im neuen Tab, ohne Rückfrage (gleicher Ablauf wie der Schnellstart S7, inkl.
   Klassenfunk-PIN an eine laufende Freigabe und Rückweg `?tafel=`).
2. **Tippen startet immer:** Ein kurzer Tipp ohne Bewegung auf den Knopf startet ihn bei jedem Werkzeug, auch in
   „Präsentieren“. Ein Strich über den Knopf bleibt ein Strich. Verschieben, Größe, Verknüpfung ändern nur mit dem
   Auswahlwerkzeug.
3. **Stunden zuerst als Datei**, die Bibliothek in der App (verschlüsselt abgeglichen) folgt in einer späteren Etappe.
4. **Einspielen = Seiten hinter der aktuellen Seite einfügen** (freie Tafel oder Klassentafel), als ein Befehl,
   rückgängig zu machen.

## Etappe K – Start-Knöpfe (Datenmodell Version 18)
- Neue Elementart `start`: `{ art: 'start', ziel: 'quizzo' | 'klassenfunk', zielId, titel, teams?: number | null,
  x, y, groesse, gesperrt? }`. `titel` ist eine Kopie zum Anzeigen (der Knopf muss ohne Server beschriftet sein).
  Umwandlung 17 → 18: nichts zu tun, nur Versionsnummer.
- Aussehen (gebaut): das **Logo der Anwendung** (`logo-symbol.png` aus Quizzo bzw. Klassenfunk, 256 px, in
  `src/assets/` mitgeliefert – nichts wird von fremden Servern geladen) als Kachel mit runden Ecken, darunter Titel
  (höchstens zwei Zeilen, sonst „…“) und klein „Quizzo · 3 Teams“ bzw. „Klassenfunk“. Solange das Logo lädt, eine
  gezeichnete Kachel im Stil der Favicons. Neue Knöpfe 180 × 292 Tafel-Einheiten (bei 62 % rund 110 px breit).
- Anlegen (gebaut): Feld „Unterricht“ → Quizzo bzw. Klassenfunk → **„Auf die Tafel“** neben jedem Eintrag (Quizzo mit
  dem gewählten Modus); Knopf erscheint in der Mitte der Ansicht und ist gleich ausgewählt. Ist genau ein Knopf
  ausgewählt, heißt der Knopf **„Knopf verknüpfen“** und ändert dessen Ziel (Lage und Größe bleiben). Modus ändern =
  neu verknüpfen. Auswahlleiste am Knopf: **„Starten“**.
- Start (gebaut): Setzt ein Zeiger (außer mit der Auswahl) auf einem Knopf auf, wartet die Fläche: abheben nach
  höchstens 10 px und 600 ms → Start; weiter bewegt → das Werkzeug beginnt am Aufsetzpunkt wie sonst (Text, Zettel,
  Füllen, Tabelle tun dann nichts). Langes Drücken auf einem Knopf öffnet kein Menü. Gemeinsamer Ablauf in
  `tafel/starten.ts` (auch für den Schnellstart). Zweimal schnell getippt startet nur ein Spiel. Hat der Browser den
  Tab gesperrt, öffnet der nächste Tipp auf denselben Knopf die schon laufende Lobby.
- Fehlerfälle mit klarer Meldung statt Stille: nicht angemeldet; Quiz/Präsentation gelöscht oder fremd
  („gehört zu einem anderen Konto“); Schülermodus (Mitmachen): Knopf nur sichtbar, startet nicht; Knopf wird beim
  Verteilen an Schüler weggelassen.
- Tests: Prüfung/Umwandlung, Geometrie (Rahmen, Treffer, Verschieben, Strecken), Kopie, Tipp startet / Strich startet
  nicht, Präsentieren, Fehlermeldungen.

## Etappe D – Stunde als Datei
- Seiten wählen in der Seitenübersicht (Mehrfachauswahl oder „von–bis“) → „Als Stunde speichern …“ mit Titel.
- Datei `<Titel>.lehrraum` (ZIP ohne Kompression, über die vorhandene Abhängigkeit oder eigenes einfaches Format):
  `stunde.json` (`schema: 'lehrraum-stunde'`, `version: 1`, Titel, Format, Seiten im Tafelformat) und alle
  verwendeten Bilder/PDF-Seiten als Dateien. Speichern/Teilen wie beim PDF (`navigator.share`, sonst Download).
- Einspielen: Kopfzeile „PDF ▾“ wird zum Datei-Menü bzw. Eintrag „Stunde einspielen …“; auch Ziehen/Einfügen einer
  `.lehrraum`-Datei. Prüfung über `pruefeStunde` (nur Daten, Größe begrenzt), neue Kennungen für Seiten, Elemente und
  Dateien, Seiten hinter der aktuellen einfügen (ein Befehl). Ältere Tafel-Versionen werden über `pruefeTafel` umgewandelt.
- Datenschutz: Die Datei ist **unverschlüsselt** – Hinweis beim Speichern, keine Schülernamen/Zettel mit `autor`
  hineinlegen (Vornamen an Zetteln werden beim Speichern entfernt). Start-Knöpfe gehen mit, funktionieren aber nur im
  eigenen Konto.

## Später – Etappe B: Bibliothek
- Stunden in der App (IndexedDB), verschlüsselt über `lr_…` abgeglichen wie Tafeln; braucht eine Migration.

## Offene Risiken
- Ein Knopf trägt die Kennung eines Quizzes im eigenen Konto: weitergegebene Stunden starten bei Kolleginnen nicht.
- Dateien mit PDFs werden groß (10–50 MB).
- Tipp-Erkennung mit Stift und Handballen nur am echten Gerät beurteilbar.
