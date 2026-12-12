# SPEC – Start-Knöpfe und gespeicherte Stunden

Stand: 12.12.2026 · Entscheidungen der Lehrkraft vom 12.12.2026 · Etappen K und D veröffentlicht (12.12.2026), Etappe B veröffentlicht (12.12.2026)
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
5. **Menü „Datei ▾“** statt „PDF ▾“: PDF-Befehle plus „Als Stunde speichern …“ und „Stunde einspielen …“.
6. **Seiten von–bis mit Vorschau**, voreingestellt alle Seiten.

## Etappe K – Start-Knöpfe (Datenmodell Version 18)
- Neue Elementart `start`: `{ art: 'start', ziel: 'quizzo' | 'klassenfunk', zielId, titel, teams?: number | null,
  x, y, groesse, gesperrt? }`. `titel` ist eine Kopie zum Anzeigen (der Knopf muss ohne Server beschriftet sein).
  Umwandlung 17 → 18: nichts zu tun, nur Versionsnummer.
- Aussehen (gebaut): das **Logo der Anwendung** auf weißer Kachel (Klassenfunk: `logo-symbol.png`; Quizzo: das Q aus
  `logo.png` ohne Schriftzug, freigestellt auf Weiß – `logo-symbol.png` schneidet Q und Rand ab; je 256 px, in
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

## Etappe L – Lernangebot als Knopf (Datenmodell Version 19; Entscheidungen der Lehrkraft vom 12.12.2026)
Wunsch: auch Lernangebote als Knopf auf die Tafel legen, um ihre Nutzung vorzubereiten.
Entscheidungen: **Tipp öffnet am Beamer und gibt bei laufendem Mitmachen an alle Schülergeräte frei**; Aussehen:
**dunkelgrüne Kachel mit Buch-Symbol**.
- Start-Knopf mit `ziel: 'lernangebot'`, `zielId` = Ordnername des Lernangebots (nur `[a-z0-9-]{1,60}`, wie in
  `kern/material.ts`), dazu `fach?` (höchstens 40 Zeichen) für die Zeile „Lernangebot · Biologie“. Umwandlung
  18 → 19: nichts zu tun; ein altes Gerät lehnt Version 19 ab, statt den Knopf still zu verwerfen.
- Anlegen: „Unterricht“ → „Lernangebot“ → **„Auf die Tafel“** neben jedem Eintrag (bzw. „Knopf verknüpfen“, wenn ein
  Knopf ausgewählt ist – auch zwischen Quizzo, Klassenfunk und Lernangebot).
- Tipp (wie bei den anderen Knöpfen, mit jedem Werkzeug und in „Präsentieren“; Auswahlleiste „Starten“): öffnet
  `/lernen/<ordner>/` sofort im neuen Tab (ohne Anmeldung, kein Warten – Safari sperrt den Tab nicht). In der
  Klassentafel mit laufender Freigabe wird das Lernangebot zusätzlich **für alle** unter „Material“ freigegeben
  (`lernangebotAnFreigabe` in `speicher/freigabe.ts`, zu Bestehendem dazu). Meldung: freigegeben, schon freigegeben,
  voll (höchstens 10 – unter „Mitmachen“ eines zurücknehmen) oder nur am Beamer. Auf Schülergeräten gibt es keine Knöpfe.

## Etappe D – Stunde als Datei (gebaut)
- Kopfzeile: **„Datei ▾“** (früher „PDF ▾“) mit PDF öffnen / Als PDF speichern / Als PDF teilen, Trenner,
  **„Als Stunde speichern …“** und **„Stunde einspielen …“**.
- Speichern: Feld mit Titel (vorbelegt mit dem Titel der Tafel), **Seite von–bis** (Auswahllisten, voreingestellt alle),
  Anzahl Seiten und Bilder, Vorschau der gewählten Seiten (höchstens 12, Rest gezählt), Hinweis „nicht verschlüsselt“.
  In der Klassentafel: Warnung, wenn auf einer gewählten Seite ein Vor- oder Nachname der Klasse als Wort steht
  (ab 3 Buchstaben, Groß- und Kleinschreibung egal) – nur Hinweis, Speichern bleibt möglich.
  Speichern lädt `<Titel>.lehrraum` herunter; „Teilen …“ nur, wenn das Gerät Dateien teilen kann.
- Dateiformat (`kern/stunde.ts`, eigenes einfaches Format statt ZIP – keine neue Abhängigkeit): 16 Byte Kennung
  `LEHRRAUM-STUNDE\n`, 4 Byte Länge des Kopfs, Kopf als JSON (`schema: 'lehrraum/stunde'`, `version: 1`,
  `tafelVersion`, Titel, Format, erstellt, Seiten im Tafelformat, Liste der Dateien mit Kennung, Art und Länge),
  danach die Bytes der Bilder bzw. PDF-Seiten hintereinander. Nur PNG, JPEG, GIF, WebP (an den ersten Bytes
  erkannt); anderes wird weggelassen. Höchstens 150 MB.
- Einspielen: über das Menü (Dateiwahl ohne `accept`, sonst am iPad nicht wählbar; erkannt an Endung oder Kennung),
  durch Hineinziehen oder Einfügen einer `.lehrraum`-Datei. Prüfung der Seiten über `pruefeTafel` (ältere Fassungen
  werden umgewandelt, neuere abgelehnt mit Bitte um Neuladen). Bilder, die auf dem Gerät fehlen, werden abgelegt
  (gleiche Kennung = einmal abgelegt). Neue Kennungen für Seiten und Elemente (Gruppen und Verbinder bleiben
  verbunden), eigene Kennung je eingespieltem PDF. Seiten kommen hinter die aktuelle (eine leere Tafel wird ersetzt),
  als ein Befehl – Rückgängig nimmt alles zurück. Meldung mit Seitenzahl, Hinweis bei anderem Format, Kürzung bei
  mehr als der Höchstzahl an Seiten.
- Datenschutz: Datei **unverschlüsselt**. Vornamen (`autor`) an eingeschickten Zetteln werden beim Speichern
  entfernt. Start-Knöpfe gehen mit, starten aber nur im eigenen Konto. Beim Abgleich über den Server (später
  Bibliothek) gilt die Verschlüsselung wie bei Tafeln.
- Bilder, die auf dem Gerät fehlen, werden vom Server nachgeladen; gelingt das nicht, wird die Datei ohne sie
  gespeichert und die Zahl gemeldet.

## Etappe B – Bibliothek (gebaut; Entscheidungen der Lehrkraft vom 12.12.2026)
Entscheidungen: Feld im Menü „Datei ▾“; Abgleich wie Tafeln ohne Migration; Liste mit Suche und Fach/Jahrgang;
„Als Stunde speichern …“ legt in die Bibliothek, Datei und Teilen bleiben als Zusatz.
- **Eintrag** (`kern/bibliothek.ts`): Kennung, Titel, Fach, Jahrgang (frei, wie bei Klassen), Format, Seiten,
  erstellt, geändert; `benutztAm` nur auf dem Gerät (sortiert „zuletzt benutzt zuerst“), `geloescht` als Grabstein.
  Vornamen an Zetteln fallen beim Speichern weg wie bei der Datei.
- **Auf dem Gerät:** im Lager `einstellungen` unter `stunde:<Kennung>` – keine neue Datenbank-Version (die Startseite
  öffnet dieselbe Datenbank). Bilder liegen wie bei Tafeln im Lager `dateien`; das Aufräumen berücksichtigt die
  Bibliothek.
- **Abgleich:** je Stunde eine Zeile in `lr_tafeln` mit Kennung `k-stunde-<Kennung>` (passt zur vorhandenen Prüfung
  `k-[0-9a-z-]{4,64}`, keine Migration; Klassen-Kennungen sind reine Hex-Zahlen, es gibt keine Überschneidung).
  Verschlüsselt mit dem Tafel-Schlüssel (AES-256-GCM), Hülle `lehrraum/bibliothek`. Bilder über `lr-dateien` wie bei
  Tafeln (gleiche Datei = einmal). Abgleich beim Öffnen des Felds und nach jeder Änderung: neuere Änderung gilt;
  Gelöschtes bleibt als kleiner Grabstein auf dem Server, damit andere Geräte es auch löschen. Das Aufräumen der
  Server-Dateien zählt die Bilder der Bibliothek mit.
- **Feld „Bibliothek“** (Datei ▾ → „Bibliothek …“): Filter Fach und Jahrgang, Suche im Titel, Liste mit Vorschau der
  ersten Seite, Titel, Fach · Jahrgang · Seiten · Datum; je Eintrag „Einfügen“ (Seiten hinter der aktuellen, ein
  Befehl), „Bearbeiten“ (Titel, Fach, Jahrgang) und „Löschen“ (zweiter Tipp bestätigt). Stand des Abgleichs oben.
- **„Als Stunde speichern …“:** zusätzlich Fach und Jahrgang (in der Klassentafel aus der Klasse vorbelegt);
  Hauptknopf „In die Bibliothek“, daneben „Als Datei“ und „Teilen …“.

## Offene Risiken
- Ein Knopf trägt die Kennung eines Quizzes im eigenen Konto: weitergegebene Stunden starten bei Kolleginnen nicht.
- Dateien mit PDFs werden groß (10–50 MB).
- Tipp-Erkennung mit Stift und Handballen nur am echten Gerät beurteilbar.
