# Anleitung: Jahresplan für ein neues Schuljahr

Ablauf, mit dem Claude die Datei `jahresplan-<JJJJ>-<JJ>.json` für Lehrraum erzeugt (SPEC-jahresplanung, Etappe J4).
Die Datei gehört **nicht** ins Repository (öffentlich); sie geht nur an die Lehrkraft.

## Was die Lehrkraft liefert
1. Schuleigene Curricula der Fächer als PDF (enthalten Namen von Kolleginnen und Kollegen – nicht einchecken).
2. Lerngruppen mit Bezeichnung wie in „Meine Klassen“ (z. B. `7g2`, `13 gA`); bei epochalem Unterricht das Halbjahr.
3. Für Gruppen, die schon laufen: das aktuelle Thema (sonst ab heute mit Annahme planen und das sagen).
4. Bewegliche Ferientage oder freie Tage der Schule (2026/27: keine).
5. In der Oberstufe: welche Inhaltsbereiche (QP1–QP4) dran sind und bis wann Unterricht ist.

## Was Claude tut
1. **Kalender:** Ferien Niedersachsen aus der Übersicht des Kultusministeriums (mk.niedersachsen.de, „Ferienregelung“);
   gesetzliche Feiertage an Schultagen als `frei` (Himmelfahrt, Pfingstmontag; 3.10., 31.10., 1.5. nur werktags);
   `von` = erster Schultag nach den Sommerferien, `bis` = letzter Schultag vor den nächsten. Quelle in der Antwort nennen,
   Unsicheres kennzeichnen.
2. **Reihen** aus dem Curriculum je Jahrgang: Titel, `kc` mit den Kennungen des Curriculums (Sek I z. B. `FW SE 4.2`,
   Sek II z. B. `QP 3.1`), je Termin ein Stichwort. In gA nur die nicht fett gedruckten Inhalte. Stundenkonto in
   **Terminen** (ein Termin = ein Platz im Notenbuch-Stundenplan, meist eine Doppelstunde) schätzen und 10–20 % Reserve
   für Klausuren und Ausfall lassen.
3. **Mitten im Schuljahr:** erledigte Reihen weglassen und `beginn` auf den ersten geplanten Tag setzen; Unterrichtsende
   vor dem Abitur als `ende`.
4. Datei mit dem Skript aus der Sitzung erzeugen und mit `pruefeJahresplanDatei` sowie einem angenommenen Stundenplan
   durchrechnen (alle Pläne zugeordnet, nichts „passt nicht“).
5. Übergabe: Datei an die Lehrkraft; in Lehrraum „Meine Klassen“ → „Jahresplanung“ → „Datei einspielen“. Stundenkonten,
   Reihenfolge und Titel korrigiert die Lehrkraft danach direkt auf der Seite.

## Format (Kurzfassung)
```json
{ "schema": "lehrraum/jahresplan-datei", "version": 1,
  "kalender": { "schema": "lehrraum/kalender", "version": 1, "schuljahr": "2026/27", "von": "2026-08-13", "bis": "2027-07-07",
                "ferien": [{ "titel": "Herbstferien", "von": "2026-10-12", "bis": "2026-10-24" }],
                "frei": [{ "datum": "2027-05-06", "titel": "Christi Himmelfahrt" }] },
  "plaene": [{ "schema": "lehrraum/jahresplan", "version": 1, "id": "jp2627-13-bio-ga", "schuljahr": "2026/27",
               "klasse": "13 gA", "fach": "Biologie", "jahrgang": "13", "niveau": "gA",
               "beginn": "2026-12-16", "ende": "2027-03-19",
               "reihen": [{ "id": "r-neuro", "titel": "QP4 Reiz und Reizübertragung", "stunden": 7, "farbe": "#ff8a14",
                            "kc": ["QP 4.1"], "stichworte": ["Aufbau der Nervenzelle"], "quelle": "arbeitsplan" }],
               "sondertermine": [], "protokoll": {}, "geaendertAm": "2026-12-15T00:00:00.000Z" }] }
```
Zugeordnet wird beim Einspielen über `klasse` (Bezeichnung, bei mehreren gleichen über `fach`); ein Plan derselben
Klasse und desselben Schuljahrs wird ersetzt, Ausfälle und Notizen bleiben.

## Eine Reihe übernehmen (Etappe J5)
Kleine Änderungen direkt auf der Seite: „Reihen“ aufklappen → „Stunden“ → je Stunde Stichwort und wahlweise eine Stunde
aus der Bibliothek. Eine ausgearbeitete Reihenplanung erzeugt Claude als Datei `reihe-<klasse>-<titel>.json`:
```json
{ "schema": "lehrraum/reihe-datei", "version": 1, "schuljahr": "2026/27", "klasse": "7g2", "fach": "Biologie",
  "reihe": { "id": "r-ernaehrung", "titel": "Ernährung und Verdauung", "stunden": 4, "kc": ["FW SE 4.2"],
             "stichworte": ["Nährstoffe", "Nachweisreaktionen", "Verdauungsorgane", "Enzyme"], "quelle": "arbeitsplan" } }
```
`farbe` darf fehlen (dann bleibt die bisherige). Einspielen über „Datei einspielen“: gleiche `id` oder gleicher Titel
ersetzt die Reihe an ihrer Stelle, sonst kommt sie ans Ende. Die Klasse braucht dafür schon einen Jahresplan.
Verweise auf die Bibliothek setzt die Lehrkraft auf der Seite (Claude kennt die Kennungen nicht).
