# SPEC – Unterricht von der Tafel aus steuern

Stand: 12.12.2026 · freigegeben von der Lehrkraft (11.12.2026, Schnellstart S7 am 12.12.2026) · Etappen M1–M3, S1–S6 veröffentlicht, S7 gebaut (nicht veröffentlicht)

## Wunsch der Lehrkraft (11.12.2026)
- Den Unterricht **von einer Stelle aus** gestalten und lenken: aus der Tafel einer Klasse heraus z. B. schnell einen
  Klassenfunk zur Wissensaktivierung öffnen, Arbeitsblätter über Mitmachen verteilen und **während** die Schüler an
  einem PDF arbeiten, ihnen schnell **Lernangebote** zugänglich machen.

## Entscheidungen der Lehrkraft (11.12.2026)
1. **Reihenfolge:** erst Etappe M (Material freigeben), dann Etappe S (Startrampe „Unterricht“ mit Klassenfunk).
   Ein vorbereiteter Stundenablauf (Roadmap Phase 7) folgt später und baut auf beiden auf.
2. **Klassenfunk:** startet aus der Tafel in einem **neuen Tab** (Beamer); die Schüler brauchen **keinen zweiten
   QR-Code** – ihre Mitmachen-Seite zeigt „Klassenfunk beitreten“. Keine Einbettung als Fenster in der Tafel
   (Entscheidung vom 18.11.2026 bleibt).
3. **Empfänger von Material:** standardmäßig **alle** in der Freigabe; bei „Seiten verteilen“ wahlweise **nur eine Gruppe**.
4. **Leiste „‹ Lernangebote“ im Blatt ausblenden** (Adresszusatz `?blatt`, Änderung in `lernen/werkzeug/leiste.mjs` der Startseite, Etappe M3).

## Leitidee: ein QR-Code pro Stunde
Die Schüler scannen zu Beginn einmal den Mitmachen-Code. Alles Weitere schiebt die Lehrkraft von der Klassentafel aus
nach. Transportweg ist der kleine Stand, den die Schülergeräte ohnehin alle 5 s abrufen (`lr_mitmachen_stand`,
Migration 022 – **muss vorher ausgeführt und veröffentlicht sein**).

## Etappe M – Material freigeben
### Lehrkraft (Freigabefenster „Mitmachen“, solange die Zeit läuft, bei allen Arten)
- Knopf **„Material“** öffnet eine Auswahl der Lernangebote: Filter Fach und Jahrgang (Vorbelegung aus dem Jahrgang
  der Klasse, falls erkennbar), Suche im Titel. Antippen → „Freigeben“ (bei „Seiten verteilen“ zusätzlich: „Alle“
  oder eine Gruppe).
- Darunter die Liste des freigegebenen Materials mit „Zurücknehmen“. Höchstens 10 Einträge je Freigabe.
- Quelle der Liste: `lernen/angebote.js` der Startseite (gleiche Adresse, als Skript geladen – wie Entscheidung
  vom 11.11.2026), dazu die Ordnung aus der Tabelle `lernangebote` (nur lesend; ausgeblendete fallen weg).

### Schüler (Mitmachen-Seite)
- In der Kopfzeile Knopf **„Material“** (56 px), nur wenn etwas freigegeben ist; neuer Eintrag → kleiner Punkt und
  einmal kurz hervorgehoben (mit „Bewegung reduzieren“ ohne Bewegung).
- Antippen öffnet eine Liste (ein Eintrag → sofort das Angebot). Das Angebot erscheint **als Blatt über der
  Arbeitsseite** (iframe derselben Adresse, `/lernen/<ordner>/`), oben „‹ Zurück zum Blatt“. Die Arbeitsseite bleibt
  darunter unverändert; was geschrieben ist, wird weiter gespeichert.
- Hochkant auf dem Handy füllt das Blatt den Bildschirm; „Zurück“ wechselt.
- Während „Alle Augen nach vorn“ ist auch das Material verdeckt.

### Daten und Server
- **Migration 023** (Quizzo-Repo): Spalte `material jsonb` an `lr_sitzungen`, Funktion `lr_sitzung_material(code,
  material)` nur für die Lehrkraft der Sitzung; `lr_mitmachen_stand` liefert `material` mit.
- Format: `[{ ordner: string, gruppe?: string }]`, höchstens 10. Der Server prüft `ordner` gegen `^[a-z0-9-]{1,60}$`
  und `gruppe` gegen das Muster der Gruppenkennungen. Unverschlüsselt, weil Lernangebote öffentlich sind; die
  Gruppenkennung ist zufällig und verrät keine Namen. **Keine Namen, keine Schülerdaten.**
- Der Schüler sieht Einträge ohne `gruppe` und die seiner Gruppe. Die Schülerseite baut die Adresse selbst aus
  `ordner` (`/lernen/<ordner>/`) – nie eine Adresse vom Server übernehmen.
- Logik (Prüfung, Filter nach Gruppe, Liste der Angebote filtern) in neu `kern/material.ts`, ohne Browser getestet;
  Server nur über `speicher/server.ts`.

### Offene Punkte
- Lernwelten speichern Fortschritt im `localStorage` des Schülergeräts – im iframe derselben Adresse unverändert.

## Etappe S – Startrampe „Unterricht“ (nach M)
- In der Klassentafel ein Knopf **„Unterricht“**: Mitmachen (wie bisher), **Klassenfunk starten**, **Quizzo starten**,
  **Lernangebot am Beamer** (neuer Tab, dazu optional „auch auf die Schülergeräte“ = Etappe M).
- Klassenfunk: Liste der eigenen Präsentationen, Start im neuen Tab. Läuft eine Mitmachen-Freigabe, bekommt sie die
  PIN (Migration, Feld wie `material`), die Schülerseite zeigt „Klassenfunk beitreten“ und öffnet ihn mit der PIN.
- **Geklärt (11.12.2026, Klassenfunk-Repo gelesen):** Start über `kf_sitzung_starten` (liefert Kennung und PIN),
  Beamer-Ansicht `/Klassenfunk/#/leiten/sitzung/<id>`, Beitritt `/Klassenfunk/#/mitmachen?pin=<PIN>` (PIN eingetragen,
  „Beitreten“ tippen). **Keine Änderung am Klassenfunk nötig.** Die PIN steht in Migration 023 (Spalte `klassenfunk`).
- **S1 gebaut:** Klassenfunk-Start im Fenster „Mitmachen“ (dort ist die Freigabe, an die die PIN gehört); Schüler sehen
  unten „Zum Klassenfunk“, danach unter „Material“.
- **S2 gebaut:** Knopf „Unterricht“ in der Kopfzeile (ab 56 rem Breite). „Lernangebot am Beamer“ öffnet nur am Beamer;
  auf die Schülergeräte kommt es über „Mitmachen“ → „Material“ (dort ist die Freigabe).

## Etappe S7 – Schnellstart (Wunsch der Lehrkraft, 12.12.2026)
Wunsch: Quizzo und Klassenfunk aus der Tafel „effizienter und einfacher“ starten – beim Antippen von Quizzo bzw.
Klassenfunk gleich die eigenen Quizze bzw. Präsentationen sehen und nach der Wahl direkt den QR-Code des richtigen Ziels.

Entscheidungen der Lehrkraft (12.12.2026):
1. **QR-Code im neuen Tab:** Antippen startet das Spiel bzw. die Sitzung sofort, der neue Tab öffnet direkt die Lobby
   (`/Quizzo/#/leiten/spiel/<id>` bzw. `/Klassenfunk/#/leiten/sitzung/<id>`), die QR-Code und PIN zeigt. Nichts eingebettet.
2. **Quizzo-Modus:** „Einzeln“ voreingestellt; Pillen „Teams 2–6“ über der Liste.
3. **Mitmachen automatisch:** Der Eintrag „Klassenfunk mit Mitmachen“ entfällt. Läuft in der Klasse eine Freigabe (auf
   diesem Gerät gemerkt, Ende in der Zukunft), bekommt sie die Klassenfunk-PIN von selbst; sonst reicht der QR-Code am Beamer.
   Der Klassenfunk-Bereich im Fenster „Mitmachen“ bleibt (Schüler dazuholen, ausblenden).

Umsetzung: `kern/quizzo.ts` (Quizze prüfen, sortieren wie „Zuletzt benutzt“ in Quizzo, Suche, Modus, Adresse nur aus
geprüfter Kennung), `ladeQuizze`/`starteQuizzo` (`spiel_erstellen`)/`merkeQuizBenutzt` in `speicher/server.ts`,
`klassenfunkAnFreigabe` in `speicher/freigabe.ts`, Ansichten „Quiz starten“ und „Klassenfunk starten“ in
`tafel/Unterrichtwahl.tsx` (Suche, ohne Anmeldung ein Hinweis, darunter „Quizzo öffnen“/„Klassenfunk öffnen“ für alles
Weitere). Der Tab wird schon beim Tippen geöffnet; sperrt der Browser ihn trotzdem, erscheint „Lobby von … öffnen“.
**Keine Migration, keine Änderung an Quizzo oder Klassenfunk.** Quizzo über Mitmachen (PIN an die Freigabe) ist
nicht Teil davon.

## Etappe S8 – Rückweg zur Tafel (12.12.2026)
Aus der Tafel gestartet zeigen Quizzo und Klassenfunk „‹ Tafel“ (Tab schließen, sonst Tafel im selben Tab); „Beenden“
führt direkt zurück. Über die Adresse kommt nur `?tafel=frei|<Klassenkennung>`. Änderung in Quizzo und Klassenfunk
(eigene Etappe dort, entschieden von der Lehrkraft am 12.12.2026).
Seit 12.12.2026 auch für **Lernangebote** (Knopf und Feld „Unterricht“): `?tafel=` an `/lernen/<ordner>/`; die Leiste
der Lernangebote (`lernen/werkzeug/leiste.mjs` im Startseiten-Repo) macht aus „‹ Lernangebote“ dann „‹ Tafel“.

## Etappe S9 – Quizzo über Mitmachen (freigegeben und umgesetzt 12.12.2026)
**Wunsch:** Ein Quiz soll bei laufendem Mitmachen wie der Klassenfunk von selbst auf die Schülergeräte kommen.
**Entscheidungen der Lehrkraft (12.12.2026):**
1. **Immer, wie Klassenfunk:** Gleich wo das Quiz gestartet wird („Unterricht“ → Quizzo, Quizzo-Knopf auf der Tafel,
   neuer Bereich im Fenster „Mitmachen“): Läuft in der Klasse eine Freigabe (auf diesem Gerät gemerkt, Ende in der
   Zukunft), bekommt sie die Spiel-PIN. Sonst bleibt es beim QR-Code am Beamer.
2. **Spitzname selbst eintippen:** Die PIN ist ausgefüllt, Schüler tippen ihren Spitznamen und „Beitreten“. Kein
   Vorname wird automatisch weitergegeben, keine Änderung an Quizzo.
3. **Als Blatt über der Seite:** Hinweis „Das Quiz ist gestartet. Zum Quizzo / Später“, dann Blatt mit
   `/Quizzo/#/mitspielen?pin=<PIN>` (ohne `?tafel=`), danach unter „Material“ erreichbar – wie beim Klassenfunk.

**Befund (Quizzo-Repo gelesen, 12.12.2026):** `spiel_erstellen` gibt `{ id, pin }` zurück (PIN 6 Ziffern);
`#/mitspielen?pin=` füllt die PIN vor (`pages/Mitspielen.tsx`). Die PIN steht ohnehin groß am Beamer – an der Freigabe
liegt nichts Geheimeres als heute.

**Server – Migration 024 (Quizzo-Repo, `supabase/migrations/024_schuelerseiten_quizzo.sql`), nach 023:**
- `alter table lr_sitzungen add column if not exists quizzo text check (quizzo ~ '^\d{6}$');`
- `lr_sitzung_quizzo(p_code, p_pin)`: wie `lr_sitzung_klassenfunk` (nur eigene, laufende Freigabe; `null` blendet aus).
- `lr_mitmachen_stand` liefert zusätzlich `'quizzo', s.quizzo` (sonst wie 023).
- Rechte wie 023 (`authenticated` für das Setzen, `anon` für den Stand). Ändert keine bestehenden Daten.
- Ohne Migration 024: Lehrraum läuft weiter wie bisher; der Quizzo-Bereich im Fenster „Mitmachen“ meldet
  „Auf dem Server fehlt noch Migration 024“, Schülergeräte sehen einfach keinen Hinweis.

**Lehrraum:**
- `kern/quizzo.ts`: `quizzoBeitritt(pin)` (Adresse nur aus geprüfter PIN, `pruefePin` aus `kern/klassenfunk.ts`).
- `speicher/server.ts`: `setzeQuizzo(code, pin)`; `MitmachenStand.quizzo` (ungeprüft, `pruefePin`).
- `speicher/freigabe.ts`: `quizzoAnFreigabe(klasseId, pin)` wie `klassenfunkAnFreigabe`; Aufruf in `tafel/starten.ts`
  nach jedem Quizzo-Start (Schnellstart und Start-Knopf).
- `schueler/Quizzowahl.tsx` im Fenster „Mitmachen“ (wie `Klassenfunkwahl.tsx`): eigenes Quiz wählen und einzeln
  starten (Teams über „Unterricht“), laufende Spiele „dazuholen“, PIN anzeigen, „Am Beamer öffnen“, „Für Schüler ausblenden“.
  Klappt nur die Weitergabe der PIN nicht (z. B. Migration 024 fehlt), bleibt die Lobby offen.
- `schueler/Materialblatt.tsx` und `Mitmachen.tsx`: Eintrag `:quizzo` in der Liste, Hinweis bei neuer PIN.
  Laufen Klassenfunk und Quiz gleichzeitig, stehen beide in der Liste; der Hinweis zeigt das zuletzt Neue.
- Tests: Kern (Adresse, Prüfung), Freigabe (PIN an Freigabe, ohne/abgelaufene Freigabe, fehlende Migration),
  Schülerseite (Hinweis, Später, Blatt mit PIN, neue PIN, ungültige PIN verworfen, beide gleichzeitig).

**Risiken / offen:**
- Quizzo im iframe auf dem Schülergerät ist nicht geprüft (Echtzeitverbindung, Safari). Die Lernangebote und der
  Klassenfunk laufen dort schon so; gleiche Adresse (kt-gymbruvi.github.io), also kein fremder Speicherbereich.
- Ein beendetes Spiel bleibt als PIN stehen, bis die Lehrkraft „ausblenden“ tippt oder ein neues Quiz startet
  (wie beim Klassenfunk). Quizzo meldet dem Schüler dann „Spiel nicht gefunden/beendet“.
- Migration 024 muss im Quizzo-Repo eingecheckt und von der Lehrkraft im Supabase-Dashboard ausgeführt werden.

## Etappen (Vorschlag)
| Etappe | Inhalt | Wo |
|---|---|---|
| M1 | `kern/material.ts`, Migration 023 mit SQL-Tests | Lehrraum, Quizzo |
| M2 | Freigabefenster: Auswahl, Liste, Zurücknehmen | Lehrraum |
| M3 | Schülerseite: Knopf, Liste, Blatt mit iframe | Lehrraum (+ `leiste.mjs` Startseite) |
| S1 | Startrampe, Klassenfunk/Quizzo im neuen Tab | Lehrraum |
| S2 | „Klassenfunk beitreten“ über Mitmachen | Lehrraum, ggf. Klassenfunk |
| S9 | Quizzo über Mitmachen (Migration 024) | Lehrraum, Quizzo (nur Migration) |

## Nicht Teil davon
- Ergebnisse des Klassenfunks auf die Tafel (Roadmap 5b.2), Material nur an einzelne Schüler, Stundenablauf.
